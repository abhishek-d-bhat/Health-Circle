import { NextRequest, NextResponse } from 'next/server';
import { getDb, withTransaction } from '@/lib/db';
import { requireRole } from '@/lib/session';
import { triggerRestockNotificationsForMedicine } from '@/lib/notifications';

function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().split('T')[0];
}

export async function GET() {
  const auth = await requireRole(['PHARMACY_ADMIN']);
  if ('error' in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const db = getDb();
  const suppliers = db
    .prepare('SELECT * FROM suppliers ORDER BY name ASC')
    .all();

  const poRows = db
    .prepare(
      `SELECT
         po.*,
         s.name AS supplier_name,
         s.lead_time_days AS supplier_lead_time,
         u.full_name AS created_by_name
       FROM purchase_orders po
       JOIN suppliers s ON s.id = po.supplier_id
       JOIN users u ON u.id = po.created_by
       ORDER BY po.id DESC`
    )
    .all() as Array<Record<string, unknown>>;

  const poItems = db
    .prepare(
      `SELECT
         poi.*,
         m.name AS medicine_name,
         m.sku,
         m.strength
       FROM purchase_order_items poi
       JOIN medicines m ON m.id = poi.medicine_id
       ORDER BY poi.id ASC`
    )
    .all() as Array<Record<string, unknown>>;

  const itemsMap = new Map<number, Array<Record<string, unknown>>>();
  for (const item of poItems) {
    const poId = Number(item.purchase_order_id);
    const arr = itemsMap.get(poId) || [];
    arr.push({
      ...item,
      id: Number(item.id),
      purchase_order_id: poId,
      medicine_id: Number(item.medicine_id),
      quantity_ordered: Number(item.quantity_ordered),
      unit_cost: Number(item.unit_cost),
    });
    itemsMap.set(poId, arr);
  }

  const purchaseOrders = poRows.map((po) => ({
    ...po,
    id: Number(po.id),
    total_amount: Number(po.total_amount),
    items: itemsMap.get(Number(po.id)) || [],
  }));

  return NextResponse.json({ suppliers, purchaseOrders });
}

export async function POST(req: NextRequest) {
  const auth = await requireRole(['PHARMACY_ADMIN']);
  if ('error' in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await req.json();
    const type = String(body.type || 'PURCHASE_ORDER');
    const db = getDb();

    if (type === 'SUPPLIER') {
      const name = String(body.name || '').trim();
      const contact_person = String(body.contact_person || '').trim();
      const email = String(body.email || '').trim();
      const phone = String(body.phone || '').trim();
      const lead_time_days = Math.max(1, Number(body.lead_time_days || 3));
      const category_focus = String(
        body.category_focus || 'General Pharmaceuticals'
      ).trim();

      if (!name || !contact_person || !email || !phone) {
        return NextResponse.json(
          { error: 'Supplier name, contact person, email, and phone are required.' },
          { status: 400 }
        );
      }

      const res = db
        .prepare(
          `INSERT INTO suppliers (name, contact_person, email, phone, lead_time_days, reliability_rating, category_focus)
           VALUES (?, ?, ?, ?, ?, 4.8, ?)`
        )
        .run(name, contact_person, email, phone, lead_time_days, category_focus);

      return NextResponse.json(
        { id: Number(res.lastInsertRowid) },
        { status: 201 }
      );
    }

    const supplier_id = Number(body.supplier_id);
    const priority = String(body.priority || 'STANDARD');
    const notes = String(body.notes || '').trim();
    const items = Array.isArray(body.items) ? body.items : [];

    if (!supplier_id || items.length === 0) {
      return NextResponse.json(
        { error: 'Supplier and at least one medicine line item are required.' },
        { status: 400 }
      );
    }

    const supplier = db
      .prepare('SELECT id, lead_time_days FROM suppliers WHERE id = ?')
      .get(supplier_id) as { id: number; lead_time_days: number } | undefined;

    if (!supplier) {
      return NextResponse.json({ error: 'Supplier not found.' }, { status: 404 });
    }

    const expected_delivery = body.expected_delivery
      ? String(body.expected_delivery)
      : addDaysIso(Number(supplier.lead_time_days || 3));

    const maxRow = db
      .prepare('SELECT COALESCE(MAX(id), 0) AS max_id FROM purchase_orders')
      .get() as { max_id: number | bigint };
    const po_number = `PO-2026-${801 + Number(maxRow.max_id)}`;

    const createdPo = withTransaction(db, () => {
      let totalAmount = 0;
      for (const item of items) {
        totalAmount +=
          Math.max(1, Number(item.quantity_ordered || 0)) *
          Math.max(0, Number(item.unit_cost || 0));
      }

      const res = db
        .prepare(
          `INSERT INTO purchase_orders
           (po_number, supplier_id, created_by, status, priority, expected_delivery, total_amount, notes)
           VALUES (?, ?, ?, 'ORDERED', ?, ?, ?, ?)`
        )
        .run(
          po_number,
          supplier_id,
          auth.user.id,
          priority,
          expected_delivery,
          totalAmount,
          notes
        );

      const poId = Number(res.lastInsertRowid);
      const insertItem = db.prepare(
        `INSERT INTO purchase_order_items
         (purchase_order_id, medicine_id, quantity_ordered, unit_cost)
         VALUES (?, ?, ?, ?)`
      );

      for (const item of items) {
        insertItem.run(
          poId,
          Number(item.medicine_id),
          Math.max(1, Number(item.quantity_ordered || 1)),
          Math.max(0, Number(item.unit_cost || 0))
        );
      }

      return { id: poId, po_number };
    });

    return NextResponse.json(createdPo, { status: 201 });
  } catch (err) {
    console.error('Supply chain POST error:', err);
    return NextResponse.json(
      { error: 'Failed to create supply chain record.' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await requireRole(['PHARMACY_ADMIN']);
  if ('error' in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await req.json();
    const id = Number(body.id);
    const nextStatus = String(body.status || '');
    const expiryDays = Math.max(60, Number(body.expiry_days || 365));

    if (!id || !['IN_TRANSIT', 'RECEIVED', 'CANCELLED'].includes(nextStatus)) {
      return NextResponse.json(
        { error: 'Valid Purchase Order ID and target status are required.' },
        { status: 400 }
      );
    }

    const db = getDb();
    const po = db
      .prepare('SELECT * FROM purchase_orders WHERE id = ?')
      .get(id) as
      | { id: number; po_number: string; supplier_id: number; status: string }
      | undefined;

    if (!po) {
      return NextResponse.json(
        { error: 'Purchase Order not found.' },
        { status: 404 }
      );
    }

    if (po.status === 'RECEIVED' || po.status === 'CANCELLED') {
      return NextResponse.json(
        { error: `Purchase Order is already ${po.status}.` },
        { status: 400 }
      );
    }

    if (nextStatus !== 'RECEIVED') {
      db.prepare('UPDATE purchase_orders SET status = ? WHERE id = ?').run(
        nextStatus,
        id
      );
      return NextResponse.json({ ok: true, status: nextStatus });
    }

    const replenishedMedIds = withTransaction(db, () => {
      const items = db
        .prepare(
          `SELECT poi.*, m.sku
           FROM purchase_order_items poi
           JOIN medicines m ON m.id = poi.medicine_id
           WHERE poi.purchase_order_id = ?`
        )
        .all(id) as Array<{
        id: number;
        medicine_id: number;
        sku: string;
        quantity_ordered: number;
        unit_cost: number;
      }>;

      const assignedExpiry = addDaysIso(expiryDays);
      const medIds: number[] = [];

      for (const item of items) {
        const shortSku = String(item.sku || 'BATCH').split('-')[1] || 'LOT';
        const batchNo = `${shortSku}-${po.id}${item.id}-${new Date()
          .getFullYear()
          .toString()
          .slice(-2)}`;

        const bRes = db
          .prepare(
            `INSERT INTO medicine_batches
             (medicine_id, batch_number, expiry_date, quantity_received, quantity_remaining, unit_cost, supplier_id)
             VALUES (?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            item.medicine_id,
            batchNo,
            assignedExpiry,
            item.quantity_ordered,
            item.quantity_ordered,
            item.unit_cost,
            po.supplier_id
          );

        db.prepare(
          `UPDATE purchase_order_items
           SET batch_number_assigned = ?, expiry_date_assigned = ?
           WHERE id = ?`
        ).run(batchNo, assignedExpiry, item.id);

        db.prepare(
          `INSERT INTO stock_movements
           (medicine_id, batch_id, movement_type, quantity_change, reference_note, performed_by)
           VALUES (?, ?, 'RESTOCK_IN', ?, ?, ?)`
        ).run(
          item.medicine_id,
          Number(bRes.lastInsertRowid),
          item.quantity_ordered,
          `Received via Supply Chain ${po.po_number} (Batch ${batchNo})`,
          auth.user.id
        );

        medIds.push(Number(item.medicine_id));
      }

      db.prepare(
        `UPDATE purchase_orders
         SET status = 'RECEIVED', received_at = datetime('now')
         WHERE id = ?`
      ).run(id);

      return Array.from(new Set(medIds));
    });

    // Automatically notify all waiting patients via In-App + Phone SMS + Email!
    let notifiedPatientsCount = 0;
    for (const medId of replenishedMedIds) {
      notifiedPatientsCount += await triggerRestockNotificationsForMedicine(
        db,
        medId
      );
    }

    return NextResponse.json({
      ok: true,
      status: 'RECEIVED',
      notifiedPatientsCount,
    });
  } catch (err) {
    console.error('Supply chain PATCH error:', err);
    return NextResponse.json(
      { error: 'Failed to update purchase order status.' },
      { status: 500 }
    );
  }
}
