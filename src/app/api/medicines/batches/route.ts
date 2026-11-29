import { NextRequest, NextResponse } from 'next/server';
import { getDb, withTransaction } from '@/lib/db';
import { requireRole } from '@/lib/session';
import { triggerRestockNotificationsForMedicine } from '@/lib/notifications';

export async function POST(req: NextRequest) {
  const auth = await requireRole(['PHARMACY_ADMIN']);
  if ('error' in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await req.json();
    const action = String(body.action || 'ADD_BATCH');
    const db = getDb();

    if (action === 'ADD_BATCH') {
      const medicine_id = Number(body.medicine_id);
      const batch_number = String(body.batch_number || '').trim().toUpperCase();
      const expiry_date = String(body.expiry_date || '').trim();
      const quantity = Math.floor(Number(body.quantity || 0));
      const unit_cost = Math.max(0, Number(body.unit_cost || 0));
      const supplier_id = body.supplier_id ? Number(body.supplier_id) : null;

      if (!medicine_id || !batch_number || !expiry_date || quantity <= 0) {
        return NextResponse.json(
          {
            error:
              'Medicine, batch number, expiry date, and positive quantity are required.',
          },
          { status: 400 }
        );
      }

      withTransaction(db, () => {
        const res = db
          .prepare(
            `INSERT INTO medicine_batches
             (medicine_id, batch_number, expiry_date, quantity_received, quantity_remaining, unit_cost, supplier_id)
             VALUES (?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            medicine_id,
            batch_number,
            expiry_date,
            quantity,
            quantity,
            unit_cost,
            supplier_id
          );

        db.prepare(
          `INSERT INTO stock_movements
           (medicine_id, batch_id, movement_type, quantity_change, reference_note, performed_by)
           VALUES (?, ?, 'RESTOCK_IN', ?, ?, ?)`
        ).run(
          medicine_id,
          Number(res.lastInsertRowid),
          quantity,
          String(body.reference_note || `Direct batch intake: ${batch_number}`),
          auth.user.id
        );
      });

      const notifiedPatientsCount = await triggerRestockNotificationsForMedicine(
        db,
        medicine_id
      );

      return NextResponse.json(
        { ok: true, notifiedPatientsCount },
        { status: 201 }
      );
    }

    if (action === 'ADJUST_BATCH') {
      const batch_id = Number(body.batch_id);
      const delta = Math.trunc(Number(body.delta || 0));
      const movement_type =
        body.movement_type === 'EXPIRED_WRITE_OFF'
          ? 'EXPIRED_WRITE_OFF'
          : 'ADJUSTMENT';
      const reference_note = String(
        body.reference_note || 'Manual physical stock audit adjustment'
      ).trim();

      if (!batch_id || delta === 0) {
        return NextResponse.json(
          { error: 'Batch ID and non-zero quantity delta are required.' },
          { status: 400 }
        );
      }

      const batch = db
        .prepare('SELECT * FROM medicine_batches WHERE id = ?')
        .get(batch_id) as
        | {
            id: number;
            medicine_id: number;
            quantity_remaining: number;
            batch_number: string;
          }
        | undefined;

      if (!batch) {
        return NextResponse.json({ error: 'Batch not found.' }, { status: 404 });
      }

      const newQty = Math.max(0, Number(batch.quantity_remaining) + delta);
      const actualChange = newQty - Number(batch.quantity_remaining);

      withTransaction(db, () => {
        db.prepare(
          'UPDATE medicine_batches SET quantity_remaining = ? WHERE id = ?'
        ).run(newQty, batch_id);

        db.prepare(
          `INSERT INTO stock_movements
           (medicine_id, batch_id, movement_type, quantity_change, reference_note, performed_by)
           VALUES (?, ?, ?, ?, ?, ?)`
        ).run(
          batch.medicine_id,
          batch_id,
          movement_type,
          actualChange,
          `${reference_note} (Batch ${batch.batch_number})`,
          auth.user.id
        );
      });

      let notifiedPatientsCount = 0;
      if (actualChange > 0) {
        notifiedPatientsCount = await triggerRestockNotificationsForMedicine(
          db,
          Number(batch.medicine_id)
        );
      }

      return NextResponse.json({
        ok: true,
        quantity_remaining: newQty,
        notifiedPatientsCount,
      });
    }

    return NextResponse.json(
      { error: 'Unsupported batch action.' },
      { status: 400 }
    );
  } catch (err) {
    console.error('Batch mutation error:', err);
    return NextResponse.json(
      { error: 'Failed to update medicine batch.' },
      { status: 500 }
    );
  }
}
