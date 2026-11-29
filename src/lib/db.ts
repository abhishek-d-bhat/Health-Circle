import fs from 'node:fs';
import path from 'node:path';
import { hashPasswordSync } from './password';

type SqliteModule = typeof import('node:sqlite');
type DatabaseSyncInstance = InstanceType<SqliteModule['DatabaseSync']>;

const globalForDb = globalThis as unknown as {
  __hcSqliteDb?: DatabaseSyncInstance;
};

function loadSqliteModule(): SqliteModule {
  const proc = process as unknown as {
    getBuiltinModule?: (id: string) => SqliteModule;
  };
  if (typeof proc.getBuiltinModule === 'function') {
    return proc.getBuiltinModule('node:sqlite');
  }
  return eval('require')('node:sqlite') as SqliteModule;
}

function isoDateOffset(daysFromToday: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysFromToday);
  return d.toISOString().split('T')[0];
}

function isoDateTimeOffset(daysFromToday: number, hour = 10, minute = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + daysFromToday);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

export function getDb(): DatabaseSyncInstance {
  if (globalForDb.__hcSqliteDb) {
    return globalForDb.__hcSqliteDb;
  }

  const dbFilePath = process.env.DATABASE_PATH
    ? path.resolve(process.cwd(), process.env.DATABASE_PATH)
    : path.join(process.cwd(), 'data', 'health-circle.db');

  const dataDir = path.dirname(dbFilePath);
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  const { DatabaseSync } = loadSqliteModule();
  const db = new DatabaseSync(dbFilePath);

  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');

  initializeSchemaAndMigrate(db);
  seedIfEmpty(db);
  seedStep2IfNeeded(db);
  seedStep3LongitudinalProfilesIfNeeded(db);

  globalForDb.__hcSqliteDb = db;
  return db;
}

export function withTransaction<T>(
  db: DatabaseSyncInstance,
  fn: () => T
): T {
  db.exec('BEGIN IMMEDIATE;');
  try {
    const result = fn();
    db.exec('COMMIT;');
    return result;
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}

function hasColumn(
  db: DatabaseSyncInstance,
  tableName: string,
  colName: string
): boolean {
  const cols = db
    .prepare(`PRAGMA table_info(${tableName})`)
    .all() as Array<{ name: string }>;
  return cols.some((c) => c.name === colName);
}

function addColumnIfMissing(
  db: DatabaseSyncInstance,
  tableName: string,
  colName: string,
  colDef: string
): void {
  if (!hasColumn(db, tableName, colName)) {
    db.exec(`ALTER TABLE ${tableName} ADD COLUMN ${colName} ${colDef};`);
  }
}

function initializeSchemaAndMigrate(db: DatabaseSyncInstance): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('DOCTOR', 'PHARMACY_ADMIN', 'PATIENT')),
      department TEXT NOT NULL DEFAULT 'General',
      sub_role TEXT NOT NULL DEFAULT 'Staff',
      license_or_staff_id TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS patients (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id),
      mrn TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      date_of_birth TEXT NOT NULL,
      gender TEXT NOT NULL,
      blood_group TEXT NOT NULL DEFAULT 'O+',
      phone TEXT NOT NULL,
      email TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      emergency_contact TEXT NOT NULL DEFAULT '',
      allergies TEXT NOT NULL DEFAULT 'None known',
      chronic_conditions TEXT NOT NULL DEFAULT 'None',
      medical_history TEXT NOT NULL DEFAULT '',
      prior_appointment_history TEXT NOT NULL DEFAULT '',
      behavior_patterns TEXT NOT NULL DEFAULT '',
      care_ideologies TEXT NOT NULL DEFAULT '',
      general_case_notes TEXT NOT NULL DEFAULT '',
      home_doctor_auto_recognize INTEGER NOT NULL DEFAULT 1,
      preferred_general_channel TEXT NOT NULL DEFAULT 'Morning OPD / Quick Family-Doctor Consult',
      recognition_code TEXT NOT NULL DEFAULT '',
      primary_doctor_id INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS consultations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL REFERENCES patients(id),
      doctor_id INTEGER NOT NULL REFERENCES users(id),
      scheduled_at TEXT NOT NULL,
      visit_type TEXT NOT NULL DEFAULT 'Outpatient Consultation',
      status TEXT NOT NULL DEFAULT 'SCHEDULED' CHECK (status IN ('PENDING_ADMIN_APPROVAL', 'SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'NO_SHOW', 'REJECTED')),
      booked_by_role TEXT NOT NULL DEFAULT 'DOCTOR',
      is_home_doctor_general_case INTEGER NOT NULL DEFAULT 0,
      auto_recognized_snapshot TEXT NOT NULL DEFAULT '',
      admin_approved_by INTEGER REFERENCES users(id),
      admin_confirmed_at TEXT,
      admin_notes TEXT NOT NULL DEFAULT '',
      chief_complaint TEXT NOT NULL DEFAULT '',
      diagnosis TEXT NOT NULL DEFAULT '',
      vitals_bp TEXT NOT NULL DEFAULT '',
      vitals_hr INTEGER,
      vitals_temp REAL,
      clinical_notes TEXT NOT NULL DEFAULT '',
      next_followup_date TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS suppliers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      contact_person TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL,
      lead_time_days INTEGER NOT NULL DEFAULT 3,
      reliability_rating REAL NOT NULL DEFAULT 4.8,
      category_focus TEXT NOT NULL DEFAULT 'General Pharmaceuticals',
      status TEXT NOT NULL DEFAULT 'ACTIVE'
    );

    CREATE TABLE IF NOT EXISTS medicines (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sku TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      generic_name TEXT NOT NULL,
      category TEXT NOT NULL,
      dosage_form TEXT NOT NULL,
      strength TEXT NOT NULL,
      unit TEXT NOT NULL DEFAULT 'Tablets',
      reorder_level INTEGER NOT NULL DEFAULT 100,
      unit_price REAL NOT NULL DEFAULT 0,
      storage_location TEXT NOT NULL DEFAULT 'Rack A-1',
      requires_cold_chain INTEGER NOT NULL DEFAULT 0,
      preferred_supplier_id INTEGER REFERENCES suppliers(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS medicine_batches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      medicine_id INTEGER NOT NULL REFERENCES medicines(id),
      batch_number TEXT NOT NULL,
      expiry_date TEXT NOT NULL,
      quantity_received INTEGER NOT NULL,
      quantity_remaining INTEGER NOT NULL,
      unit_cost REAL NOT NULL,
      supplier_id INTEGER REFERENCES suppliers(id),
      received_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS stock_movements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      medicine_id INTEGER NOT NULL REFERENCES medicines(id),
      batch_id INTEGER REFERENCES medicine_batches(id),
      movement_type TEXT NOT NULL CHECK (movement_type IN ('RESTOCK_IN', 'DISPENSE_OUT', 'ADJUSTMENT', 'EXPIRED_WRITE_OFF', 'INITIAL_SEED')),
      quantity_change INTEGER NOT NULL,
      reference_note TEXT NOT NULL DEFAULT '',
      performed_by INTEGER REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS prescriptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      rx_number TEXT NOT NULL UNIQUE,
      patient_id INTEGER NOT NULL REFERENCES patients(id),
      doctor_id INTEGER NOT NULL REFERENCES users(id),
      consultation_id INTEGER REFERENCES consultations(id),
      diagnosis_summary TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'DISPENSED', 'PARTIALLY_DISPENSED', 'CANCELLED')),
      dispensed_by INTEGER REFERENCES users(id),
      dispensed_at TEXT,
      pharmacist_notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS prescription_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      prescription_id INTEGER NOT NULL REFERENCES prescriptions(id) ON DELETE CASCADE,
      medicine_id INTEGER NOT NULL REFERENCES medicines(id),
      dosage_instruction TEXT NOT NULL,
      duration_days INTEGER NOT NULL DEFAULT 5,
      quantity_prescribed INTEGER NOT NULL,
      quantity_dispensed INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS purchase_orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      po_number TEXT NOT NULL UNIQUE,
      supplier_id INTEGER NOT NULL REFERENCES suppliers(id),
      created_by INTEGER NOT NULL REFERENCES users(id),
      status TEXT NOT NULL DEFAULT 'ORDERED' CHECK (status IN ('ORDERED', 'IN_TRANSIT', 'RECEIVED', 'CANCELLED')),
      priority TEXT NOT NULL DEFAULT 'STANDARD' CHECK (priority IN ('STANDARD', 'URGENT', 'CRITICAL_STOCKOUT')),
      expected_delivery TEXT NOT NULL,
      received_at TEXT,
      total_amount REAL NOT NULL DEFAULT 0,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS purchase_order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      purchase_order_id INTEGER NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
      medicine_id INTEGER NOT NULL REFERENCES medicines(id),
      quantity_ordered INTEGER NOT NULL,
      unit_cost REAL NOT NULL,
      batch_number_assigned TEXT,
      expiry_date_assigned TEXT
    );
  `);

  const usersMeta = db
    .prepare(
      "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'users'"
    )
    .get() as { sql?: string } | undefined;

  if (usersMeta?.sql && !usersMeta.sql.includes("'PATIENT'")) {
    db.exec('PRAGMA foreign_keys = OFF;');
    db.exec('BEGIN IMMEDIATE;');
    try {
      db.exec(`
        CREATE TABLE users_v2 (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          full_name TEXT NOT NULL,
          email TEXT NOT NULL UNIQUE,
          password_hash TEXT NOT NULL,
          role TEXT NOT NULL CHECK (role IN ('DOCTOR', 'PHARMACY_ADMIN', 'PATIENT')),
          department TEXT NOT NULL DEFAULT 'General',
          sub_role TEXT NOT NULL DEFAULT 'Staff',
          license_or_staff_id TEXT NOT NULL DEFAULT '',
          phone TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        INSERT INTO users_v2 (id, full_name, email, password_hash, role, department, sub_role, license_or_staff_id, created_at)
        SELECT id, full_name, email, password_hash, role, department, sub_role, license_or_staff_id, created_at FROM users;
        DROP TABLE users;
        ALTER TABLE users_v2 RENAME TO users;
      `);
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    } finally {
      db.exec('PRAGMA foreign_keys = ON;');
    }
  } else {
    addColumnIfMissing(db, 'users', 'phone', "TEXT NOT NULL DEFAULT ''");
  }

  // Idempotent column migrations for `patients` (Step 2 & Step 3 longitudinal + Home Doctor fields)
  addColumnIfMissing(db, 'patients', 'user_id', 'INTEGER REFERENCES users(id)');
  addColumnIfMissing(
    db,
    'patients',
    'emergency_contact',
    "TEXT NOT NULL DEFAULT ''"
  );
  addColumnIfMissing(
    db,
    'patients',
    'medical_history',
    "TEXT NOT NULL DEFAULT ''"
  );
  addColumnIfMissing(
    db,
    'patients',
    'prior_appointment_history',
    "TEXT NOT NULL DEFAULT ''"
  );
  addColumnIfMissing(
    db,
    'patients',
    'behavior_patterns',
    "TEXT NOT NULL DEFAULT ''"
  );
  addColumnIfMissing(
    db,
    'patients',
    'care_ideologies',
    "TEXT NOT NULL DEFAULT ''"
  );
  addColumnIfMissing(
    db,
    'patients',
    'general_case_notes',
    "TEXT NOT NULL DEFAULT ''"
  );
  addColumnIfMissing(
    db,
    'patients',
    'home_doctor_auto_recognize',
    'INTEGER NOT NULL DEFAULT 1'
  );
  addColumnIfMissing(
    db,
    'patients',
    'preferred_general_channel',
    "TEXT NOT NULL DEFAULT 'Morning OPD / Quick Family-Doctor Consult'"
  );
  addColumnIfMissing(
    db,
    'patients',
    'recognition_code',
    "TEXT NOT NULL DEFAULT ''"
  );

  // Migrate `consultations`
  const consultsMeta = db
    .prepare(
      "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'consultations'"
    )
    .get() as { sql?: string } | undefined;

  if (consultsMeta?.sql && !consultsMeta.sql.includes("'PENDING_ADMIN_APPROVAL'")) {
    db.exec('PRAGMA foreign_keys = OFF;');
    db.exec('BEGIN IMMEDIATE;');
    try {
      db.exec(`
        CREATE TABLE consultations_v2 (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          patient_id INTEGER NOT NULL REFERENCES patients(id),
          doctor_id INTEGER NOT NULL REFERENCES users(id),
          scheduled_at TEXT NOT NULL,
          visit_type TEXT NOT NULL DEFAULT 'Outpatient Consultation',
          status TEXT NOT NULL DEFAULT 'SCHEDULED' CHECK (status IN ('PENDING_ADMIN_APPROVAL', 'SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'NO_SHOW', 'REJECTED')),
          booked_by_role TEXT NOT NULL DEFAULT 'DOCTOR',
          is_home_doctor_general_case INTEGER NOT NULL DEFAULT 0,
          auto_recognized_snapshot TEXT NOT NULL DEFAULT '',
          admin_approved_by INTEGER REFERENCES users(id),
          admin_confirmed_at TEXT,
          admin_notes TEXT NOT NULL DEFAULT '',
          chief_complaint TEXT NOT NULL DEFAULT '',
          diagnosis TEXT NOT NULL DEFAULT '',
          vitals_bp TEXT NOT NULL DEFAULT '',
          vitals_hr INTEGER,
          vitals_temp REAL,
          clinical_notes TEXT NOT NULL DEFAULT '',
          next_followup_date TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );
        INSERT INTO consultations_v2
          (id, patient_id, doctor_id, scheduled_at, visit_type, status, chief_complaint, diagnosis, vitals_bp, vitals_hr, vitals_temp, clinical_notes, next_followup_date, created_at)
        SELECT
          id, patient_id, doctor_id, scheduled_at, visit_type, status, chief_complaint, diagnosis, vitals_bp, vitals_hr, vitals_temp, clinical_notes, next_followup_date, created_at
        FROM consultations;
        DROP TABLE consultations;
        ALTER TABLE consultations_v2 RENAME TO consultations;
      `);
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    } finally {
      db.exec('PRAGMA foreign_keys = ON;');
    }
  } else {
    addColumnIfMissing(
      db,
      'consultations',
      'is_home_doctor_general_case',
      'INTEGER NOT NULL DEFAULT 0'
    );
    addColumnIfMissing(
      db,
      'consultations',
      'auto_recognized_snapshot',
      "TEXT NOT NULL DEFAULT ''"
    );
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL REFERENCES patients(id),
      category TEXT NOT NULL CHECK (category IN ('DOSAGE_REMINDER', 'STOCK_ARRIVED', 'APPOINTMENT_UPDATE', 'PRESCRIPTION_ISSUED')),
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      phone_recipient TEXT NOT NULL DEFAULT '',
      email_recipient TEXT NOT NULL DEFAULT '',
      sms_status TEXT NOT NULL DEFAULT 'DISPATCHED_SMS_GATEWAY',
      email_status TEXT NOT NULL DEFAULT 'DISPATCHED_EMAIL_GATEWAY',
      sms_payload TEXT NOT NULL DEFAULT '',
      is_read INTEGER NOT NULL DEFAULT 0,
      related_entity_type TEXT NOT NULL DEFAULT '',
      related_entity_id INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS stock_alert_subscriptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL REFERENCES patients(id),
      medicine_id INTEGER NOT NULL REFERENCES medicines(id),
      prescription_id INTEGER REFERENCES prescriptions(id),
      status TEXT NOT NULL DEFAULT 'WAITING' CHECK (status IN ('WAITING', 'NOTIFIED')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      notified_at TEXT
    );

    CREATE TABLE IF NOT EXISTS dose_intake_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      patient_id INTEGER NOT NULL REFERENCES patients(id),
      prescription_item_id INTEGER NOT NULL REFERENCES prescription_items(id) ON DELETE CASCADE,
      dose_date TEXT NOT NULL,
      slot TEXT NOT NULL CHECK (slot IN ('MORNING', 'AFTERNOON', 'NIGHT')),
      status TEXT NOT NULL DEFAULT 'TAKEN' CHECK (status IN ('TAKEN', 'SKIPPED')),
      taken_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(patient_id, prescription_item_id, dose_date, slot)
    );
  `);
}

function seedIfEmpty(db: DatabaseSyncInstance): void {
  const countRow = db.prepare('SELECT COUNT(*) as cnt FROM users').get() as {
    cnt: number | bigint;
  };
  if (Number(countRow.cnt) > 0) {
    return;
  }

  withTransaction(db, () => {
    const docHash = hashPasswordSync('Doctor@123');
    const adminHash = hashPasswordSync('Admin@123');

    const insertUser = db.prepare(`
      INSERT INTO users (full_name, email, password_hash, role, department, sub_role, license_or_staff_id)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    const doc1 = Number(
      insertUser.run(
        'Dr. Aarav Mehta',
        'doctor@healthcircle.org',
        docHash,
        'DOCTOR',
        'Internal Medicine & Chronic Care',
        'Senior Consultant / Family Physician',
        'MCI-KA-48291'
      ).lastInsertRowid
    );

    const doc2 = Number(
      insertUser.run(
        'Dr. Priya Nair',
        'priya.nair@healthcircle.org',
        docHash,
        'DOCTOR',
        'Cardiology & Metabolic Care',
        'Attending Cardiologist',
        'MCI-KA-51904'
      ).lastInsertRowid
    );

    const pharm1 = Number(
      insertUser.run(
        'Rohan Kulkarni',
        'pharmacist@healthcircle.org',
        adminHash,
        'PHARMACY_ADMIN',
        'Central Hospital Pharmacy',
        'Lead Inventory Pharmacist',
        'PCI-INV-2094'
      ).lastInsertRowid
    );

    const scm1 = Number(
      insertUser.run(
        'Ananya Deshmukh',
        'supplychain@healthcircle.org',
        adminHash,
        'PHARMACY_ADMIN',
        'Pharmacy Supply Chain & Procurement',
        'Pharmacy Supply Chain Manager',
        'SCM-PH-1042'
      ).lastInsertRowid
    );

    const insertSupplier = db.prepare(`
      INSERT INTO suppliers (name, contact_person, email, phone, lead_time_days, reliability_rating, category_focus)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    const sup1 = Number(
      insertSupplier.run(
        'MedCore Lifesciences Distribution',
        'Vikram Sethi',
        'orders@medcorelife.in',
        '+91-80-4120-8801',
        2,
        4.9,
        'Antibiotics & Acute Hospital Formulary'
      ).lastInsertRowid
    );
    const sup2 = Number(
      insertSupplier.run(
        'Apex BioPharma Supply Chain',
        'Meera Krishnan',
        'supply@apexbiopharma.in',
        '+91-80-4192-3310',
        3,
        4.8,
        'Cardiovascular & Chronic Metabolic Drugs'
      ).lastInsertRowid
    );
    const sup3 = Number(
      insertSupplier.run(
        'ColdChain MedLogistics India',
        'Nikhil Rao',
        'dispatch@coldchainmed.in',
        '+91-80-4901-7722',
        1,
        4.95,
        'Insulins, Biologics & Temperature-Controlled Vials'
      ).lastInsertRowid
    );
    const sup4 = Number(
      insertSupplier.run(
        'NovaGenerics Hospital Direct',
        'Sonal Jain',
        'hospitaldesk@novagenerics.in',
        '+91-80-4055-1209',
        4,
        4.6,
        'Analgesics, GI & Respiratory Care'
      ).lastInsertRowid
    );

    const insertMed = db.prepare(`
      INSERT INTO medicines (sku, name, generic_name, category, dosage_form, strength, unit, reorder_level, unit_price, storage_location, requires_cold_chain, preferred_supplier_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const mAmox = Number(
      insertMed.run('MED-AMX-625', 'Augmentin Duo', 'Amoxicillin + Clavulanate', 'Antibiotics', 'Tablet', '625 mg', 'Tablets', 120, 22.5, 'Rack A-1', 0, sup1).lastInsertRowid
    );
    const mMet = Number(
      insertMed.run('MED-MET-500', 'Glycomet SR', 'Metformin HCl Sustained Release', 'Antidiabetic', 'Tablet', '500 mg', 'Tablets', 200, 6.8, 'Rack B-2', 0, sup2).lastInsertRowid
    );
    const mAto = Number(
      insertMed.run('MED-ATO-20', 'Lipitor / Atorva', 'Atorvastatin Calcium', 'Cardiovascular', 'Tablet', '20 mg', 'Tablets', 150, 14.0, 'Rack B-1', 0, sup2).lastInsertRowid
    );
    const mIns = Number(
      insertMed.run('MED-INS-100', 'Lantus SoloStar', 'Insulin Glargine', 'Antidiabetic', 'Injection Pen', '100 IU/mL', 'Pens', 50, 640.0, 'Cold Vault C-1 (2-8°C)', 1, sup3).lastInsertRowid
    );
    const mAzi = Number(
      insertMed.run('MED-AZI-500', 'Azithral 500', 'Azithromycin Dihydrate', 'Antibiotics', 'Tablet', '500 mg', 'Tablets', 120, 24.0, 'Rack A-2', 0, sup1).lastInsertRowid
    );
    const mAml = Number(
      insertMed.run('MED-AML-5', 'Stamlo 5', 'Amlodipine Besylate', 'Cardiovascular', 'Tablet', '5 mg', 'Tablets', 150, 8.5, 'Rack B-3', 0, sup2).lastInsertRowid
    );
    const mPan = Number(
      insertMed.run('MED-PAN-40', 'Pan IV', 'Pantoprazole Sodium IV', 'Gastrointestinal', 'Vial', '40 mg', 'Vials', 80, 58.0, 'Rack D-1', 0, sup4).lastInsertRowid
    );
    const mSal = Number(
      insertMed.run('MED-SAL-100', 'Asthalin HFA', 'Salbutamol Sulphate MDI', 'Respiratory', 'Inhaler', '100 mcg', 'Inhalers', 45, 145.0, 'Rack E-2', 0, sup4).lastInsertRowid
    );
    const mPcm = Number(
      insertMed.run('MED-PCM-650', 'Dolo 650', 'Paracetamol', 'Analgesics', 'Tablet', '650 mg', 'Tablets', 250, 3.2, 'Rack A-4', 0, sup4).lastInsertRowid
    );
    const mCef = Number(
      insertMed.run('MED-CEF-1000', 'Monocef IV', 'Ceftriaxone Sodium', 'Emergency & Critical', 'Vial', '1000 mg', 'Vials', 100, 72.0, 'Rack C-3', 0, sup1).lastInsertRowid
    );

    const insertBatch = db.prepare(`
      INSERT INTO medicine_batches (medicine_id, batch_number, expiry_date, quantity_received, quantity_remaining, unit_cost, supplier_id)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    const insertMove = db.prepare(`
      INSERT INTO stock_movements (medicine_id, batch_id, movement_type, quantity_change, reference_note, performed_by)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    const addSeedBatch = (
      medId: number,
      batchNo: string,
      daysToExpiry: number,
      qtyRec: number,
      qtyRem: number,
      cost: number,
      supId: number
    ) => {
      const bId = Number(
        insertBatch.run(
          medId,
          batchNo,
          isoDateOffset(daysToExpiry),
          qtyRec,
          qtyRem,
          cost,
          supId
        ).lastInsertRowid
      );
      if (qtyRem > 0) {
        insertMove.run(
          medId,
          bId,
          'INITIAL_SEED',
          qtyRem,
          `Opening hospital inventory batch ${batchNo}`,
          pharm1
        );
      }
      return bId;
    };

    addSeedBatch(mAmox, 'AMX-26A1', 165, 250, 180, 16.5, sup1);
    addSeedBatch(mAmox, 'AMX-26B4', 390, 240, 240, 17.0, sup1);
    const bMet = addSeedBatch(mMet, 'MET-26K9', 310, 700, 620, 4.5, sup2);
    addSeedBatch(mAto, 'ATO-26C2', 210, 200, 45, 9.8, sup2);
    addSeedBatch(mIns, 'LNT-26X8', 32, 60, 18, 510.0, sup3);
    addSeedBatch(mAzi, 'AZI-25Z1', 190, 150, 0, 18.0, sup1);
    addSeedBatch(mAml, 'AML-26E1', 44, 120, 80, 5.8, sup2);
    addSeedBatch(mAml, 'AML-26H5', 410, 300, 300, 6.0, sup2);
    addSeedBatch(mPan, 'PAN-26M3', 260, 100, 28, 41.0, sup4);
    addSeedBatch(mSal, 'SAL-26R2', 340, 150, 140, 108.0, sup4);
    addSeedBatch(mPcm, 'PCM-26T7', 480, 1000, 920, 2.1, sup4);
    addSeedBatch(mCef, 'CEF-26D0', 220, 120, 0, 52.0, sup1);

    const insertPatient = db.prepare(`
      INSERT INTO patients (mrn, full_name, date_of_birth, gender, blood_group, phone, email, address, allergies, chronic_conditions, primary_doctor_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const p1 = Number(
      insertPatient.run(
        'HC-2026-1001',
        'Rajeshwari Iyer',
        '1968-04-14',
        'Female',
        'B+',
        '+91-98450-11203',
        'rajeshwari.iyer@example.com',
        'Indiranagar 2nd Stage, Bengaluru',
        'Penicillin (Mild Rash)',
        'Type 2 Diabetes Mellitus, Essential Hypertension',
        doc1
      ).lastInsertRowid
    );
    const p2 = Number(
      insertPatient.run(
        'HC-2026-1002',
        'Siddharth Menon',
        '1979-09-22',
        'Male',
        'O+',
        '+91-98801-44510',
        'siddharth.m@example.com',
        'Koramangala 4th Block, Bengaluru',
        'None known',
        'Dyslipidemia, Coronary Artery Disease',
        doc2
      ).lastInsertRowid
    );
    const p3 = Number(
      insertPatient.run(
        'HC-2026-1003',
        'Fatima Begum',
        '1985-12-03',
        'Female',
        'A+',
        '+91-97412-88920',
        'fatima.b@example.com',
        'Jayanagar 7th Block, Bengaluru',
        'Sulfa Drugs',
        'Bronchial Asthma',
        doc1
      ).lastInsertRowid
    );
    const p4 = Number(
      insertPatient.run(
        'HC-2026-1004',
        'Devendra Gowda',
        '1959-07-19',
        'Male',
        'AB+',
        '+91-99002-73114',
        'devendra.g@example.com',
        'Malleshwaram, Bengaluru',
        'NSAIDs',
        'Insulin-Dependent Type 2 Diabetes, CKD Stage 2',
        doc1
      ).lastInsertRowid
    );
    const p5 = Number(
      insertPatient.run(
        'HC-2026-1005',
        'Kavya Sharma',
        '1994-02-28',
        'Female',
        'O-',
        '+91-96114-55201',
        'kavya.sharma@example.com',
        'Whitefield, Bengaluru',
        'None known',
        'Acute Bacterial Sinusitis',
        doc1
      ).lastInsertRowid
    );

    const insertConsult = db.prepare(`
      INSERT INTO consultations (patient_id, doctor_id, scheduled_at, visit_type, status, chief_complaint, diagnosis, vitals_bp, vitals_hr, vitals_temp, clinical_notes, next_followup_date)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const c1 = Number(
      insertConsult.run(
        p1,
        doc1,
        isoDateTimeOffset(0, 9, 30),
        'Chronic Care Review',
        'COMPLETED',
        'Fasting blood sugar elevation and morning dizziness',
        'Uncontrolled Type 2 Diabetes with Stage 1 Hypertension',
        '144/90 mmHg',
        78,
        98.4,
        'HbA1c test ordered; adjusted Metformin SR and Amlodipine evening dose. Advised 14-day glycemic review.',
        isoDateOffset(14)
      ).lastInsertRowid
    );
    const c2 = Number(
      insertConsult.run(
        p2,
        doc2,
        isoDateTimeOffset(0, 11, 0),
        'Follow-up Visit',
        'COMPLETED',
        'Post-angioplasty lipid panel review and mild chest heaviness on exertion',
        'Stable Ischemic Heart Disease, Hypercholesterolemia',
        '132/84 mmHg',
        72,
        98.6,
        'Continue high-intensity statin therapy. Fasting lipid profile due before next visit.',
        isoDateOffset(30)
      ).lastInsertRowid
    );
    insertConsult.run(
      p4,
      doc1,
      isoDateTimeOffset(0, 14, 30),
      'Follow-up Visit',
      'SCHEDULED',
      'Basal insulin titration & renal function check',
      'Type 2 Diabetes on Basal Insulin',
      '138/86 mmHg',
      80,
      98.5,
      'Review home glucometer logs and serum creatinine.',
      isoDateOffset(21)
    );
    insertConsult.run(
      p5,
      doc1,
      isoDateTimeOffset(0, 16, 0),
      'Outpatient Consultation',
      'SCHEDULED',
      'Persistent fever, facial pressure, purulent nasal discharge for 5 days',
      'Suspected Acute Rhinosinusitis',
      '118/76 mmHg',
      88,
      100.8,
      'Evaluate for antibiotic therapy (check Azithromycin/Amoxicillin-Clavulanate stock).',
      isoDateOffset(7)
    );

    const insertRx = db.prepare(`
      INSERT INTO prescriptions (rx_number, patient_id, doctor_id, consultation_id, diagnosis_summary, notes, status, dispensed_by, dispensed_at, pharmacist_notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertRxItem = db.prepare(`
      INSERT INTO prescription_items (prescription_id, medicine_id, dosage_instruction, duration_days, quantity_prescribed, quantity_dispensed)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    const rx1 = Number(
      insertRx.run(
        'RX-2026-401',
        p1,
        doc1,
        c1,
        'Type 2 Diabetes Mellitus & Essential Hypertension',
        'Monitor fasting capillary glucose daily. Avoid penicillin-class antibiotics.',
        'DISPENSED',
        pharm1,
        isoDateTimeOffset(0, 10, 5),
        'Dispensed from FEFO batches; counselled patient on post-meal dosing.'
      ).lastInsertRowid
    );
    insertRxItem.run(rx1, mMet, '1 tablet twice daily after breakfast and dinner', 30, 60, 60);
    insertRxItem.run(rx1, mAml, '1 tablet once daily in the morning', 30, 30, 30);
    insertMove.run(mMet, bMet, 'DISPENSE_OUT', -60, 'Dispensed against RX-2026-401 (Rajeshwari Iyer)', pharm1);

    const rx2 = Number(
      insertRx.run(
        'RX-2026-402',
        p2,
        doc2,
        c2,
        'Stable Ischemic Heart Disease & Dyslipidemia',
        'Take statin at bedtime. Report any unexplained muscle pain.',
        'PENDING',
        null,
        null,
        null
      ).lastInsertRowid
    );
    insertRxItem.run(rx2, mAto, '1 tablet once daily at bedtime', 30, 30, 0);

    const rx3 = Number(
      insertRx.run(
        'RX-2026-403',
        p3,
        doc1,
        null,
        'Acute Exacerbation of Bronchial Asthma with Fever',
        'Demonstrate spacer inhaler technique at pharmacy counter.',
        'PENDING',
        null,
        null,
        null
      ).lastInsertRowid
    );
    insertRxItem.run(rx3, mSal, '2 puffs every 6 hours as needed for wheezing', 14, 1, 0);
    insertRxItem.run(rx3, mPcm, '1 tablet thrice daily after food for fever', 5, 15, 0);

    const insertPO = db.prepare(`
      INSERT INTO purchase_orders (po_number, supplier_id, created_by, status, priority, expected_delivery, received_at, total_amount, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertPOItem = db.prepare(`
      INSERT INTO purchase_order_items (purchase_order_id, medicine_id, quantity_ordered, unit_cost, batch_number_assigned, expiry_date_assigned)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    const po1 = Number(
      insertPO.run(
        'PO-2026-801',
        sup1,
        scm1,
        'IN_TRANSIT',
        'CRITICAL_STOCKOUT',
        isoDateOffset(1),
        null,
        11800,
        'Emergency stockout replenishment for OPD & Emergency ward antibiotics.'
      ).lastInsertRowid
    );
    insertPOItem.run(po1, mAzi, 300, 18.0, null, null);
    insertPOItem.run(po1, mCef, 125, 51.2, null, null);

    const po2 = Number(
      insertPO.run(
        'PO-2026-802',
        sup3,
        scm1,
        'ORDERED',
        'URGENT',
        isoDateOffset(2),
        null,
        40800,
        'Cold-chain validated dispatch required (2-8°C logger mandatory). Existing batch LNT-26X8 nearing expiry.'
      ).lastInsertRowid
    );
    insertPOItem.run(po2, mIns, 80, 510.0, null, null);
  });
}

function seedStep2IfNeeded(db: DatabaseSyncInstance): void {
  const patUserCnt = db
    .prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'PATIENT'")
    .get() as { cnt: number | bigint };

  if (Number(patUserCnt.cnt) > 0) {
    return;
  }

  withTransaction(db, () => {
    const patientPassHash = hashPasswordSync('Patient@123');

    const pRajeshwari = db
      .prepare("SELECT * FROM patients WHERE mrn = 'HC-2026-1001'")
      .get() as
      | { id: number; full_name: string; email: string; phone: string; primary_doctor_id: number }
      | undefined;

    const pKavya = db
      .prepare("SELECT * FROM patients WHERE mrn = 'HC-2026-1005'")
      .get() as
      | { id: number; full_name: string; email: string; phone: string; primary_doctor_id: number }
      | undefined;

    const insertPatientUser = db.prepare(`
      INSERT INTO users (full_name, email, password_hash, role, department, sub_role, license_or_staff_id, phone)
      VALUES (?, ?, ?, 'PATIENT', 'Outpatient Care', 'Registered Patient', ?, ?)
    `);

    if (pRajeshwari) {
      const existingU1 = db
        .prepare('SELECT id FROM users WHERE email = ?')
        .get(pRajeshwari.email) as { id: number } | undefined;

      const u1Id = existingU1
        ? Number(existingU1.id)
        : Number(
            insertPatientUser.run(
              pRajeshwari.full_name,
              pRajeshwari.email,
              patientPassHash,
              'HC-2026-1001',
              pRajeshwari.phone
            ).lastInsertRowid
          );

      db.prepare('UPDATE patients SET user_id = ? WHERE id = ?').run(
        u1Id,
        pRajeshwari.id
      );

      db.prepare(
        `INSERT INTO consultations
         (patient_id, doctor_id, scheduled_at, visit_type, status, booked_by_role, is_home_doctor_general_case, chief_complaint, clinical_notes)
         VALUES (?, ?, ?, 'Follow-up Visit', 'PENDING_ADMIN_APPROVAL', 'PATIENT', 1, ?, ?)`
      ).run(
        pRajeshwari.id,
        pRajeshwari.primary_doctor_id || 1,
        isoDateTimeOffset(2, 11, 30),
        'Follow-up blood sugar & blood pressure review requested with Home Doctor',
        'Requested by patient via Home Doctor Auto-Recognition; awaiting Administrator slot confirmation.'
      );

      db.prepare(
        `INSERT INTO notifications
         (patient_id, category, title, message, phone_recipient, email_recipient, sms_status, email_status, sms_payload, is_read, related_entity_type)
         VALUES (?, 'DOSAGE_REMINDER', ?, ?, ?, ?, 'DISPATCHED_SMS_GATEWAY', 'DISPATCHED_EMAIL_GATEWAY', ?, 0, 'PRESCRIPTION')`
      ).run(
        pRajeshwari.id,
        'Daily Medication Dosage Reminder (RX-2026-401)',
        'Reminder to take Glycomet SR 500 mg (1 tablet after breakfast & dinner) and Stamlo 5 mg (1 tablet in the morning).',
        pRajeshwari.phone,
        pRajeshwari.email,
        `[Health-Circle HC-2026-1001] Dosage Reminder: Take Glycomet SR 500mg (Morning & Night) + Stamlo 5mg (Morning).`
      );
    }

    if (pKavya) {
      const existingU2 = db
        .prepare('SELECT id FROM users WHERE email = ?')
        .get(pKavya.email) as { id: number } | undefined;

      const u2Id = existingU2
        ? Number(existingU2.id)
        : Number(
            insertPatientUser.run(
              pKavya.full_name,
              pKavya.email,
              patientPassHash,
              'HC-2026-1005',
              pKavya.phone
            ).lastInsertRowid
          );

      db.prepare('UPDATE patients SET user_id = ? WHERE id = ?').run(
        u2Id,
        pKavya.id
      );

      const aziMed = db
        .prepare("SELECT id FROM medicines WHERE sku = 'MED-AZI-500'")
        .get() as { id: number } | undefined;

      if (aziMed) {
        const maxRx = db
          .prepare('SELECT COALESCE(MAX(id), 0) AS m FROM prescriptions')
          .get() as { m: number | bigint };
        const rxNo = `RX-2026-${401 + Number(maxRx.m)}`;

        const rxKavya = Number(
          db
            .prepare(
              `INSERT INTO prescriptions
               (rx_number, patient_id, doctor_id, diagnosis_summary, notes, status)
               VALUES (?, ?, ?, 'Acute Bacterial Rhinosinusitis', 'Pharmacy currently awaiting Azithromycin restock; patient subscribed for instant restock SMS & Email alert.', 'PENDING')`
            )
            .run(rxNo, pKavya.id, pKavya.primary_doctor_id || 1).lastInsertRowid
        );

        db.prepare(
          `INSERT INTO prescription_items
           (prescription_id, medicine_id, dosage_instruction, duration_days, quantity_prescribed, quantity_dispensed)
           VALUES (?, ?, '1 tablet once daily in the morning before food', 5, 5, 0)`
        ).run(rxKavya, aziMed.id);

        db.prepare(
          `INSERT INTO stock_alert_subscriptions
           (patient_id, medicine_id, prescription_id, status)
           VALUES (?, ?, ?, 'WAITING')`
        ).run(pKavya.id, aziMed.id, rxKavya);

        db.prepare(
          `INSERT INTO notifications
           (patient_id, category, title, message, phone_recipient, email_recipient, sms_status, email_status, sms_payload, is_read, related_entity_type, related_entity_id)
           VALUES (?, 'PRESCRIPTION_ISSUED', ?, ?, ?, ?, 'DISPATCHED_SMS_GATEWAY', 'DISPATCHED_EMAIL_GATEWAY', ?, 0, 'PRESCRIPTION', ?)`
        ).run(
          pKavya.id,
          `New E-Prescription Issued (${rxNo}) — Restock Watch Active`,
          `Dr. Aarav Mehta prescribed Azithral 500 (500 mg). It is temporarily out of stock at the hospital pharmacy; you will automatically receive an SMS & Email as soon as stock arrives.`,
          pKavya.phone,
          pKavya.email,
          `[Health-Circle HC-2026-1005] ${rxNo}: Azithral 500mg prescribed. Out of stock currently — we will SMS & Email you immediately on restock.`,
          rxKavya
        );
      }
    }
  });
}

/**
 * Idempotently populates longitudinal medical history, prior appointment history,
 * behavioral patterns, care ideologies, and Home-Doctor recognition codes on existing patients.
 */
function seedStep3LongitudinalProfilesIfNeeded(db: DatabaseSyncInstance): void {
  const needsSeed = db
    .prepare(
      "SELECT COUNT(*) as cnt FROM patients WHERE recognition_code = '' OR recognition_code IS NULL"
    )
    .get() as { cnt: number | bigint };

  if (Number(needsSeed.cnt) === 0) {
    return;
  }

  withTransaction(db, () => {
    const updateProfile = db.prepare(`
      UPDATE patients
      SET emergency_contact = CASE WHEN emergency_contact = '' THEN ? ELSE emergency_contact END,
          medical_history = CASE WHEN medical_history = '' THEN ? ELSE medical_history END,
          prior_appointment_history = CASE WHEN prior_appointment_history = '' THEN ? ELSE prior_appointment_history END,
          behavior_patterns = CASE WHEN behavior_patterns = '' THEN ? ELSE behavior_patterns END,
          care_ideologies = CASE WHEN care_ideologies = '' THEN ? ELSE care_ideologies END,
          general_case_notes = CASE WHEN general_case_notes = '' THEN ? ELSE general_case_notes END,
          recognition_code = CASE WHEN recognition_code = '' THEN ? ELSE recognition_code END
      WHERE mrn = ?
    `);

    updateProfile.run(
      'Karthik Iyer (Son) • +91-98450-99012',
      'Diagnosed T2DM (2018) & Essential Hypertension (2020). Cataract surgery (right eye, 2023). Maternal family history of diabetes.',
      '2025-11: Annual metabolic checkup | 2026-03: Viral bronchitis managed conservatively | 2026-08: BP titration review.',
      'Highly diligent with morning medications but occasionally skips evening dose when visiting grandchildren; experiences white-coat BP spikes during rushed clinic visits — settles after 5 minutes of calm conversation.',
      'Prefers gradual lifestyle, walking, and South-Indian low-glycemic dietary adjustments before adding new pill classes; prefers vegetarian-shell capsules and morning OPD slots.',
      'Family Doctor General Protocol: Safe antipyretic = Paracetamol 650mg; strictly avoid Penicillin-group antibiotics; check capillary glucose during any febrile illness.',
      'HD-MEHTA-1001',
      'HC-2026-1001'
    );

    updateProfile.run(
      'Neha Menon (Spouse) • +91-98801-77221',
      'PCI with drug-eluting stent to LAD (2024). Longstanding hypercholesterolemia. Ex-smoker (quit 2024).',
      '2025-12: Post-stent 1-year echo (LVEF 58%) | 2026-06: Stress ECG negative for inducible ischemia.',
      'High-stress corporate travel schedule; tends to downplay mild chest tightness or fatigue as acidity — requires direct, structured questioning.',
      'Data-driven mindset; appreciates seeing lipid trend numbers and clear physiological rationale for statin adherence.',
      'Home Cardiologist Protocol: Any exertional chest heaviness or jaw/arm discomfort warrants immediate ECG + Troponin before GI attribution.',
      'HD-NAIR-1002',
      'HC-2026-1002'
    );

    updateProfile.run(
      'Imran Khan (Spouse) • +91-97412-55100',
      'Childhood-onset atopic bronchial asthma; seasonal allergic rhinitis. No prior ICU admissions.',
      '2025-10: Monsoon asthma flare | 2026-02: Spirometry FEV1 84% predicted.',
      'Consistent with rescue inhaler use during dust/weather changes; sometimes stops controller inhaler early once wheezing resolves.',
      'Prefers minimal oral steroids unless strictly necessary; appreciates spacer demonstration and warm steam/hydration guidance for mild upper-respiratory episodes.',
      'General Case Note: Avoid Sulfa drugs and non-selective beta-blockers; check peak flow on any cough/fever call.',
      'HD-MEHTA-1003',
      'HC-2026-1003'
    );

    updateProfile.run(
      'harish Gowda (Son) • +91-99002-11988',
      'T2DM for 16 years (transitioned to basal insulin 2024); CKD Stage 2 (baseline eGFR 68).',
      '2026-01: Nephrology co-review | 2026-07: Foot neuropathy screening (intact).',
      'Keeps meticulous handwritten fasting sugar notebook; mildly anxious about hypoglycemia overnight.',
      'Strong trust in long-term family physician advice; prefers Kannada/simple plain-language dosing charts involving his son on follow-up instructions.',
      'General Case Note: Strictly avoid NSAIDs (renal protection); adjust insulin cautiously if oral intake drops during viral fever.',
      'HD-MEHTA-1004',
      'HC-2026-1004'
    );

    updateProfile.run(
      'Ritu Sharma (Sister) • +91-96114-88332',
      'Recurrent seasonal allergic & bacterial sinusitis; mild iron-deficiency anemia (2025).',
      '2026-04: Allergic rhinitis consult | 2026-09: Routine CBC & ferritin follow-up.',
      'Software engineer working late shifts; reaches out early via family-doctor general consult when sinus pressure starts.',
      'Prefers targeted short-course therapy only when bacterial signs are clear; values transparent SMS/Email updates on pharmacy medicine availability.',
      'General Case Note: Responds well to saline nasal irrigation + steam alongside targeted macrolide/beta-lactam when indicated.',
      'HD-MEHTA-1005',
      'HC-2026-1005'
    );

    // Fallback recognition codes for any custom patients created earlier
    const remaining = db
      .prepare(
        "SELECT id, mrn FROM patients WHERE recognition_code = '' OR recognition_code IS NULL"
      )
      .all() as Array<{ id: number; mrn: string }>;
    for (const r of remaining) {
      db.prepare('UPDATE patients SET recognition_code = ? WHERE id = ?').run(
        `HD-AUTO-${1000 + Number(r.id)}`,
        r.id
      );
    }
  });
}
