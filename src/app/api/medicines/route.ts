import { NextRequest, NextResponse } from 'next/server';
import { getDb, withTransaction } from '@/lib/db';
import { requireRole } from '@/lib/session';

export async function GET(req: NextRequest) {
  const auth = await requireRole(['DOCTOR', 'PHARMACY_ADMIN']);
  if ('error' in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const includeDetails = req.nextUrl.searchParams.get('include_details') === '1';
  const db = getDb();

  const rawMedicines = db
    .prepare(
      `SELECT
         m.*,
         s.name AS preferred_supplier_name,
         COALESCE(SUM(CASE WHEN b.expiry_date >= date('now') THEN b.quantity_remaining ELSE 0 END), 0) AS available_stock,
         COALESCE(SUM(CASE WHEN b.expiry_date < date('now') THEN b.quantity_remaining ELSE 0 END), 0) AS expired_stock,
         MIN(CASE WHEN b.quantity_remaining > 0 AND b.expiry_date >= date('now') THEN b.expiry_date END) AS nearest_expiry,
         COUNT(CASE WHEN b.quantity_remaining > 0 THEN 1 END) AS batch_count
       FROM medicines m
       LEFT JOIN suppliers s ON s.id = m.preferred_supplier_id
       LEFT JOIN medicine_batches b ON b.medicine_id = m.id
       GROUP BY m.id
       ORDER BY m.name ASC`
    )
    .all() as Array<Record<string, unknown>>;

  const medicines = rawMedicines.map((m) => {
    const avail = Number(m.available_stock || 0);
    const reorder = Number(m.reorder_level || 0);
    const stock_status =
      avail <= 0 ? 'OUT_OF_STOCK' : avail <= reorder ? 'LOW_STOCK' : 'IN_STOCK';
    return {
      ...m,
      id: Number(m.id),
      available_stock: avail,
      expired_stock: Number(m.expired_stock || 0),
      batch_count: Number(m.batch_count || 0),
      reorder_level: reorder,
      unit_price: Number(m.unit_price || 0),
      requires_cold_chain: Number(m.requires_cold_chain || 0),
      stock_status,
    };
  });

  if (!includeDetails) {
    return NextResponse.json({ medicines });
  }

  const batches = db
    .prepare(
      `SELECT b.*, m.name AS medicine_name, m.sku, m.strength, s.name AS supplier_name
       FROM medicine_batches b
       JOIN medicines m ON m.id = b.medicine_id
       LEFT JOIN suppliers s ON s.id = b.supplier_id
       ORDER BY b.expiry_date ASC, b.id DESC`
    )
    .all();

  const movements = db
    .prepare(
      `SELECT sm.*, m.name AS medicine_name, m.sku, b.batch_number, u.full_name AS performed_by_name
       FROM stock_movements sm
       JOIN medicines m ON m.id = sm.medicine_id
       LEFT JOIN medicine_batches b ON b.id = sm.batch_id
       LEFT JOIN users u ON u.id = sm.performed_by
       ORDER BY sm.id DESC
       LIMIT 60`
    )
    .all();

  return NextResponse.json({ medicines, batches, movements });
}

export async function POST(req: NextRequest) {
  const auth = await requireRole(['PHARMACY_ADMIN']);
  if ('error' in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  try {
    const body = await req.json();
    const sku = String(body.sku || '')
      .trim()
      .toUpperCase();
    const name = String(body.name || '').trim();
    const generic_name = String(body.generic_name || '').trim();
    const category = String(body.category || 'General').trim();
    const dosage_form = String(body.dosage_form || 'Tablet').trim();
    const strength = String(body.strength || '').trim();
    const unit = String(body.unit || 'Tablets').trim();
    const reorder_level = Math.max(1, Number(body.reorder_level || 100));
    const unit_price = Math.max(0, Number(body.unit_price || 0));
    const storage_location = String(body.storage_location || 'Rack A-1').trim();
    const requires_cold_chain = body.requires_cold_chain ? 1 : 0;
    const preferred_supplier_id = body.preferred_supplier_id
      ? Number(body.preferred_supplier_id)
      : null;

    const initial_quantity = Number(body.initial_quantity || 0);
    const initial_batch_number = String(body.initial_batch_number || '').trim();
    const initial_expiry_date = String(body.initial_expiry_date || '').trim();
    const initial_unit_cost = Number(body.initial_unit_cost || unit_price * 0.75);

    if (!sku || !name || !generic_name || !strength) {
      return NextResponse.json(
        { error: 'SKU, brand name, generic name, and strength are required.' },
        { status: 400 }
      );
    }

    const db = getDb();
    const dup = db.prepare('SELECT id FROM medicines WHERE sku = ?').get(sku);
    if (dup) {
      return NextResponse.json(
        { error: `Medicine SKU "${sku}" already exists in the formulary.` },
        { status: 409 }
      );
    }

    const medId = withTransaction(db, () => {
      const res = db
        .prepare(
          `INSERT INTO medicines
           (sku, name, generic_name, category, dosage_form, strength, unit, reorder_level, unit_price, storage_location, requires_cold_chain, preferred_supplier_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          sku,
          name,
          generic_name,
          category,
          dosage_form,
          strength,
          unit,
          reorder_level,
          unit_price,
          storage_location,
          requires_cold_chain,
          preferred_supplier_id
        );
      const createdMedId = Number(res.lastInsertRowid);

      if (initial_quantity > 0 && initial_batch_number && initial_expiry_date) {
        const bRes = db
          .prepare(
            `INSERT INTO medicine_batches
             (medicine_id, batch_number, expiry_date, quantity_received, quantity_remaining, unit_cost, supplier_id)
             VALUES (?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            createdMedId,
            initial_batch_number,
            initial_expiry_date,
            initial_quantity,
            initial_quantity,
            initial_unit_cost,
            preferred_supplier_id
          );

        db.prepare(
          `INSERT INTO stock_movements
           (medicine_id, batch_id, movement_type, quantity_change, reference_note, performed_by)
           VALUES (?, ?, 'RESTOCK_IN', ?, ?, ?)`
        ).run(
          createdMedId,
          Number(bRes.lastInsertRowid),
          initial_quantity,
          `Initial stock intake for new SKU ${sku} (Batch ${initial_batch_number})`,
          auth.user.id
        );
      }

      return createdMedId;
    });

    return NextResponse.json({ id: medId }, { status: 201 });
  } catch (err) {
    console.error('Create medicine error:', err);
    return NextResponse.json(
      { error: 'Failed to add medicine SKU.' },
      { status: 500 }
    );
  }
}
