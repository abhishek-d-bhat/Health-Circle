# Health-Circle

**Patient Follow-up, Care Continuity & Hospital Pharmacy Supply Chain Platform**  
Repository: [abhishek-d-bhat/Health-Circle](https://github.com/abhishek-d-bhat/Health-Circle)

## Overview — Step 1: Hospital & Pharmacy Foundation

Health-Circle is built incrementally toward full **Patient Follow-up and Care Continuity** (identifying missed appointments, pending investigations, and overdue follow-ups).

**Step 1 (Foundation)** establishes the dual-portal hospital operational backbone:

1. **Doctor Clinical Portal (`/doctor`)**
   - Clinical dashboard with patient, consultation, pending e-prescription, and live pharmacy stock alerts.
   - **Patient Registry** with auto-generated MRNs (`HC-2026-XXXX`), allergy alerts, blood group, and chronic condition tags.
   - **Consultations & Scheduled Follow-ups** capturing vitals, diagnoses, encounter statuses (`SCHEDULED`, `COMPLETED`, `NO_SHOW`), and structured `next_followup_date` records.
   - **Live-Stock E-Prescribing** showing real-time pharmacy stock availability per medication before transmitting prescriptions to the dispensing queue.

2. **Pharmacy & Supply Chain Administrator Portal (`/admin`)**
   - Built specifically for **Inventory Pharmacists** and **Pharmacy Supply Chain Managers**.
   - **Medicine Stock Ledger** with live stock vs. reorder thresholds, storage rack locations, and cold-chain (`2–8°C`) indicators.
   - **FEFO Batch & Expiry Control** tracking batch numbers, days-to-expiry radar (`<= 90 days`), cycle-count adjustments, and an immutable **Stock Movement Audit Trail**.
   - **Doctor E-Prescription Dispensing Queue** with automated **FEFO (First-Expired, First-Out)** batch stock deduction.
   - **Supply Chain & Supplier Purchase Orders** (`ORDERED` -> `IN_TRANSIT` -> `RECEIVED`) that automatically ingest medicine batches and replenish live stock upon receipt.

## Tech Stack

- **Framework:** Next.js 15 (App Router, Full-Stack TypeScript)
- **Styling:** Tailwind CSS v4 + Lucide Icons
- **Database:** Local ACID SQLite (`node:sqlite` WAL mode, zero external DB server required)
- **Authentication:** `bcryptjs` password hashing + `jose` HS256 JWT HTTP-only cookies + Edge role-isolation middleware

## Getting Started

```bash
npm install
npm run dev
```

Open `http://localhost:3000` in your browser.

### Pre-Seeded Hospital Staff Accounts

| Portal | Staff Member | Sub-Role | Email | Password |
| :--- | :--- | :--- | :--- | :--- |
| **Doctor** | Dr. Aarav Mehta | Senior Consultant Physician | `doctor@healthcircle.org` | `Doctor@123` |
| **Doctor** | Dr. Priya Nair | Attending Cardiologist | `priya.nair@healthcircle.org` | `Doctor@123` |
| **Pharmacy Admin** | Rohan Kulkarni | Lead Inventory Pharmacist | `pharmacist@healthcircle.org` | `Admin@123` |
| **Pharmacy Admin** | Ananya Deshmukh | Pharmacy Supply Chain Manager | `supplychain@healthcircle.org` | `Admin@123` |

*(You can also register new Doctor or Pharmacy Administrator accounts directly at `/signup`.)*
