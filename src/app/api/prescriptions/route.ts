import { NextRequest, NextResponse } from 'next/server';
import { getDb, withTransaction } from '@/lib/db';
import { requireRole } from '@/lib/session';
import { dispatchPatientNotification } from '@/lib/notifications';

export async function GET() {
  const auth = await requireRole(['DOCTOR', 'PHARMACY_ADMIN']);
  if ('error' in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const db = getDb();

  // STRICT ISOLATION: Doctors see ONLY prescriptions for patients assigned to them!
  // Pharmacy Admins see all hospital prescriptions for central dispensing.
  const rxRows =
    auth.user.role === 'DOCTOR'
      ? (db
          .prepare(
            `SELECT
               r.*,
               p.full_name AS patient_name,
               p.mrn AS patient_mrn,
               p.allergies AS patient_allergies,
               d.full_name AS doctor_name,
               d.department AS doctor_department,
               ph.full_name AS dispensed_by_name
             FROM prescriptions r
             JOIN patients p ON p.id = r.patient_id
             JOIN users d ON d.id = r.doctor_id
             LEFT JOIN users ph ON ph.id = r.dispensed_by
             WHERE p.primary_doctor_id = ?
             ORDER BY r.id DESC`
          )
          .all(auth.user.id) as Array<Record<string, unknown>>)
      : (db
          .prepare(
            `SELECT
               r.*,
               p.full_name AS patient_name,
               p.mrn AS patient_mrn,
               p.allergies AS patient_allergies,
               d.full_name AS doctor_name,
               d.department AS doctor_department,
               ph.full_name AS dispensed_by_name
             FROM prescriptions r
             JOIN patients p ON p.id = r.patient_id
             JOIN users d ON d.id = r.doctor_id
             LEFT JOIN users ph ON ph.id = r.dispensed_by
             ORDER BY r.id DESC`
          )
          .all() as Array<Record<string, unknown>>);

  const itemRows = db
    .prepare(
      `SELECT
         pi.*,
         m.name AS medicine_name,
         m.sku,
         m.strength,
         m.dosage_form,
         COALESCE((
           SELECT SUM(b.quantity_remaining)
           FROM medicine_batches b
           WHERE b.medicine_id = m.id AND b.expiry_date >= date('now')
         ), 0) AS available_stock
       FROM prescription_items pi
       JOIN medicines m ON m.id = pi.medicine_id
       ORDER BY pi.id ASC`
    )
    .all() as Array<Record<string, unknown>>;

  const itemsByRx = new Map<number, Array<Record<string, unknown>>>();
  for (const item of itemRows) {
    const rxId = Number(item.prescription_id);
    const list = itemsByRx.get(rxId) || [];
    list.push({
      ...item,
      id: Number(item.id),
      prescription_id: rxId,
      medicine_id: Number(item.medicine_id),
      duration_days: Number(item.duration_days),
      quantity_prescribed: Number(item.quantity_prescribed),
      quantity_dispensed: Number(item.quantity_dispensed),
      available_stock: Number(item.available_stock),
    });
    itemsByRx.set(rxId, list);
  }

  const prescriptions = rxRows.map((r) => ({
    ...r,
    id: Number(r.id),
    items: itemsByRx.get(Number(r.id)) || [],
  }));

  return NextResponse.json({ prescriptions });
}

export async function POST(req: NextRequest) {
  const auth = await requireRole(['DOCTOR']);
  if ('error' in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await req.json();
    const patient_id = Number(body.patient_id);
    const consultation_id = body.consultation_id
      ? Number(body.consultation_id)
      : null;
    const diagnosis_summary = String(body.diagnosis_summary || '').trim();
    const notes = String(body.notes || '').trim();
    const items = Array.isArray(body.items) ? body.items : [];

    if (!patient_id || !diagnosis_summary || items.length === 0) {
      return NextResponse.json(
        {
          error:
            'Patient, diagnosis summary, and at least one prescribed medicine are required.',
        },
        { status: 400 }
      );
    }

    const db = getDb();
    // STRICT ISOLATION: Verify patient belongs to this Doctor!
    const ownsPatient = db
      .prepare(
        'SELECT id FROM patients WHERE id = ? AND primary_doctor_id = ?'
      )
      .get(patient_id, auth.user.id);

    if (!ownsPatient) {
      return NextResponse.json(
        {
          error:
            'Access denied: You can only prescribe medications for patients assigned to your panel.',
        },
        { status: 403 }
      );
    }

    const maxRow = db
      .prepare('SELECT COALESCE(MAX(id), 0) AS max_id FROM prescriptions')
      .get() as { max_id: number | bigint };
    const rx_number = `RX-2026-${401 + Number(maxRow.max_id)}`;

    const { rxId, medSummaryLines, outOfStockNames } = withTransaction(db, () => {
      const res = db
        .prepare(
          `INSERT INTO prescriptions
           (rx_number, patient_id, doctor_id, consultation_id, diagnosis_summary, notes, status)
           VALUES (?, ?, ?, ?, ?, ?, 'PENDING')`
        )
        .run(
          rx_number,
          patient_id,
          auth.user.id,
          consultation_id,
          diagnosis_summary,
          notes
        );
      const newRxId = Number(res.lastInsertRowid);

      const insertItem = db.prepare(
        `INSERT INTO prescription_items
         (prescription_id, medicine_id, dosage_instruction, duration_days, quantity_prescribed, quantity_dispensed)
         VALUES (?, ?, ?, ?, ?, 0)`
      );

      const insertWaitSub = db.prepare(
        `INSERT INTO stock_alert_subscriptions
         (patient_id, medicine_id, prescription_id, status)
         VALUES (?, ?, ?, 'WAITING')`
      );

      const summaryLines: string[] = [];
      const oosNames: string[] = [];

      for (const raw of items) {
        const medicine_id = Number(raw.medicine_id);
        const dosage_instruction = String(
          raw.dosage_instruction || 'As directed by physician'
        ).trim();
        const duration_days = Math.max(1, Number(raw.duration_days || 5));
        const quantity_prescribed = Math.max(
          1,
          Number(raw.quantity_prescribed || 1)
        );
        if (!medicine_id) {
          throw new Error('Invalid medicine in prescription items.');
        }

        insertItem.run(
          newRxId,
          medicine_id,
          dosage_instruction,
          duration_days,
          quantity_prescribed
        );

        const medInfo = db
          .prepare(
            `SELECT
               m.name, m.strength,
               COALESCE((
                 SELECT SUM(b.quantity_remaining)
                 FROM medicine_batches b
                 WHERE b.medicine_id = m.id AND b.expiry_date >= date('now')
               ), 0) AS avail
             FROM medicines m WHERE m.id = ?`
          )
          .get(medicine_id) as
          | { name: string; strength: string; avail: number }
          | undefined;

        if (medInfo) {
          summaryLines.push(
            `${medInfo.name} ${medInfo.strength} (${dosage_instruction}, ${duration_days}d)`
          );
          if (Number(medInfo.avail) < quantity_prescribed) {
            oosNames.push(`${medInfo.name} ${medInfo.strength}`);
            insertWaitSub.run(patient_id, medicine_id, newRxId);
          }
        }
      }

      return {
        rxId: newRxId,
        medSummaryLines: summaryLines,
        outOfStockNames: oosNames,
      };
    });

    const restockNote =
      outOfStockNames.length > 0
        ? ` Note: ${outOfStockNames.join(
            ', '
          )} is currently awaiting pharmacy restock — we will automatically notify you via SMS & Email as soon as stock arrives.`
        : ' All prescribed medicines are currently available at the Hospital Pharmacy.';

    await dispatchPatientNotification(db, {
      patientId: patient_id,
      category: 'PRESCRIPTION_ISSUED',
      title: `New E-Prescription ${rx_number} by ${auth.user.full_name}`,
      message: `Medications: ${medSummaryLines.join(' | ')}.${restockNote}`,
      relatedEntityType: 'PRESCRIPTION',
      relatedEntityId: rxId,
    });

    return NextResponse.json({ id: rxId, rx_number }, { status: 201 });
  } catch (err) {
    console.error('Create prescription error:', err);
    return NextResponse.json(
      { error: 'Failed to create e-prescription.' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await requireRole(['PHARMACY_ADMIN', 'DOCTOR']);
  if ('error' in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await req.json();
    const id = Number(body.id);
    const action = String(body.action || 'DISPENSE');
    const pharmacist_notes = String(body.pharmacist_notes || '').trim();

    if (!id) {
      return NextResponse.json(
        { error: 'Prescription ID is required.' },
        { status: 400 }
      );
    }

    const db = getDb();
    const rx = db
      .prepare('SELECT * FROM prescriptions WHERE id = ?')
      .get(id) as
      | { id: number; rx_number: string; patient_id: number; doctor_id: number; status: string }
      | undefined;

    if (!rx) {
      return NextResponse.json(
        { error: 'Prescription not found.' },
        { status: 404 }
      );
    }

    if (action === 'CANCEL') {
      if (auth.user.role === 'DOCTOR' && Number(rx.doctor_id) !== auth.user.id) {
        return NextResponse.json({ error: 'Access denied.' }, { status: 403 });
      }
      if (rx.status === 'DISPENSED') {
        return NextResponse.json(
          { error: 'Cannot cancel an already dispensed prescription.' },
          { status: 400 }
        );
      }
      db.prepare("UPDATE prescriptions SET status = 'CANCELLED' WHERE id = ?").run(
        id
      );
      return NextResponse.json({ ok: true, status: 'CANCELLED' });
    }

    if (auth.user.role !== 'PHARMACY_ADMIN') {
      return NextResponse.json(
        { error: 'Only Pharmacy Administrators can dispense prescriptions.' },
        { status: 403 }
      );
    }

    if (rx.status === 'DISPENSED' || rx.status === 'CANCELLED') {
      return NextResponse.json(
        { error: `Prescription is already ${rx.status}.` },
        { status: 400 }
      );
    }

    const result = withTransaction(db, () => {
      const items = db
        .prepare(
          `SELECT pi.*, m.name AS medicine_name, m.strength
           FROM prescription_items pi
           JOIN medicines m ON m.id = pi.medicine_id
           WHERE pi.prescription_id = ?`
        )
        .all(id) as Array<{
        id: number;
        medicine_id: number;
        medicine_name: string;
        strength: string;
        dosage_instruction: string;
        quantity_prescribed: number;
        quantity_dispensed: number;
      }>;

      let totalDispensedThisTurn = 0;
      let allFullyDispensed = true;
      const dosageParts: string[] = [];

      for (const item of items) {
        let remainingNeeded =
          Number(item.quantity_prescribed) - Number(item.quantity_dispensed);
        if (remainingNeeded <= 0) continue;

        const batches = db
          .prepare(
            `SELECT id, batch_number, quantity_remaining
             FROM medicine_batches
             WHERE medicine_id = ? AND expiry_date >= date('now') AND quantity_remaining > 0
             ORDER BY expiry_date ASC, id ASC`
          )
          .all(item.medicine_id) as Array<{
          id: number;
          batch_number: string;
          quantity_remaining: number;
        }>;

        let dispensedForItem = 0;
        for (const batch of batches) {
          if (remainingNeeded <= 0) break;
          const take = Math.min(
            remainingNeeded,
            Number(batch.quantity_remaining)
          );
          if (take <= 0) continue;

          db.prepare(
            'UPDATE medicine_batches SET quantity_remaining = quantity_remaining - ? WHERE id = ?'
          ).run(take, batch.id);

          db.prepare(
            `INSERT INTO stock_movements
             (medicine_id, batch_id, movement_type, quantity_change, reference_note, performed_by)
             VALUES (?, ?, 'DISPENSE_OUT', ?, ?, ?)`
          ).run(
            item.medicine_id,
            batch.id,
            -take,
            `Dispensed for ${rx.rx_number} (FEFO Batch ${batch.batch_number})`,
            auth.user.id
          );

          remainingNeeded -= take;
          dispensedForItem += take;
          totalDispensedThisTurn += take;
        }

        const newTotalDispensed =
          Number(item.quantity_dispensed) + dispensedForItem;
        db.prepare(
          'UPDATE prescription_items SET quantity_dispensed = ? WHERE id = ?'
        ).run(newTotalDispensed, item.id);

        if (dispensedForItem > 0) {
          dosageParts.push(
            `${item.medicine_name} ${item.strength}: ${item.dosage_instruction}`
          );
        }

        if (newTotalDispensed < Number(item.quantity_prescribed)) {
          allFullyDispensed = false;
          const existingSub = db
            .prepare(
              `SELECT id FROM stock_alert_subscriptions
               WHERE patient_id = ? AND medicine_id = ? AND status = 'WAITING'`
            )
            .get(rx.patient_id, item.medicine_id);
          if (!existingSub) {
            db.prepare(
              `INSERT INTO stock_alert_subscriptions
               (patient_id, medicine_id, prescription_id, status)
               VALUES (?, ?, ?, 'WAITING')`
            ).run(rx.patient_id, item.medicine_id, id);
          }
        }
      }

      if (totalDispensedThisTurn === 0) {
        throw new Error(
          'INSUFFICIENT_STOCK: Zero unexpired units available in pharmacy stock for the remaining items. Please receive a restock PO first.'
        );
      }

      const finalStatus = allFullyDispensed
        ? 'DISPENSED'
        : 'PARTIALLY_DISPENSED';
      db.prepare(
        `UPDATE prescriptions
         SET status = ?, dispensed_by = ?, dispensed_at = datetime('now'), pharmacist_notes = ?
         WHERE id = ?`
      ).run(
        finalStatus,
        auth.user.id,
        pharmacist_notes ||
          (allFullyDispensed
            ? 'Dispensed in full using FEFO batch allocation.'
            : 'Partially dispensed available stock; balance subscribed for restock alert.'),
        id
      );

      return {
        status: finalStatus,
        unitsDispensed: totalDispensedThisTurn,
        dosageSummary: dosageParts.join(' | '),
      };
    });

    await dispatchPatientNotification(db, {
      patientId: Number(rx.patient_id),
      category: 'DOSAGE_REMINDER',
      title: `Medication Dispensed (${rx.rx_number}) — Daily Dosage Guide`,
      message: `Your prescription ${rx.rx_number} is ${
        result.status === 'DISPENSED' ? 'dispensed' : 'partially dispensed'
      }. Please follow your dosage schedule: ${result.dosageSummary}.${
        pharmacist_notes ? ` Pharmacist note: ${pharmacist_notes}` : ''
      }`,
      relatedEntityType: 'PRESCRIPTION',
      relatedEntityId: id,
    });

    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : 'Failed to dispense prescription.';
    if (msg.startsWith('INSUFFICIENT_STOCK:')) {
      return NextResponse.json(
        { error: msg.replace('INSUFFICIENT_STOCK: ', '') },
        { status: 400 }
      );
    }
    console.error('Dispense error:', err);
    return NextResponse.json(
      { error: 'Failed to process prescription dispensing.' },
      { status: 500 }
    );
  }
}
