# Health-Circle

**Patient Follow-up, Care Continuity & Hospital Pharmacy Supply Chain Platform**  
Repository: [abhishek-d-bhat/Health-Circle](https://github.com/abhishek-d-bhat/Health-Circle)

## Architecture & Role-Isolated Portals

1. **Doctor Clinical Portal (`/doctor`)**
   - Clinical dashboard, **Patient Registry** (`HC-2026-XXXX` MRNs & allergy alerts), **Confirmed Consultations & Follow-up Scheduling**, and **Live-Stock E-Prescribing** (automatically subscribes patients to restock alerts if an item is out of stock).

2. **Pharmacy & Operations Administrator Portal (`/admin`)**
   - Built for **Inventory Pharmacists**, **Pharmacy Supply Chain Managers**, and **Hospital Operations Admins**.
   - **Medicine Stock Ledger**, **FEFO Batch & Expiry Control**, **Prescription Dispensing Queue**, and **Supplier Restock Purchase Orders**.
   - **Patient Appointment Confirmation Queue:** Reviews patient-requested appointments (`PENDING_ADMIN_APPROVAL` -> `SCHEDULED` or `REJECTED`) and automatically notifies patients via Phone (SMS) & Email.
   - **Automatic Restock Arrival Notifications:** Receiving a Purchase Order or adding a medicine batch automatically notifies waiting patients via Phone (SMS) & Email that their out-of-stock medication has arrived.

3. **Patient Care Portal (`/patient`)**
   - Strictly scoped, least-privilege personal portal (`PATIENT` role cannot modify hospital stock or self-confirm appointments).
   - **Daily Medication Dosage Schedule** (`Morning` / `Afternoon` / `Night`) with dose check-offs and Phone/Email dosage reminders.
   - **My Prescriptions & Stock Availability:** Read-only view of personal prescriptions with sanitized pharmacy availability (`In Stock`, `Limited Stock`, `Out of Stock`) and 1-click restock alert subscriptions.
   - **Request Doctor Appointments:** Book visits with the patient's respective doctor (routed to Administrator for confirmation).
   - **Multi-Channel Notification Inbox:** Tracks In-App, Phone (SMS via Twilio/Fast2SMS or local SMS gateway), and Email (SMTP/Nodemailer or local Email gateway) notifications.

## Getting Started

```bash
npm install
npm run dev
```

Open `http://localhost:3000` in your browser.

### Pre-Seeded Demo Accounts

| Portal | Profile | Email | Password |
| :--- | :--- | :--- | :--- |
| **Patient** | Kavya Sharma *(Waiting on Out-of-Stock Azithromycin)* | `kavya.sharma@example.com` | `Patient@123` |
| **Patient** | Rajeshwari Iyer *(Daily Dosages + Pending Appt)* | `rajeshwari.iyer@example.com` | `Patient@123` |
| **Doctor** | Dr. Aarav Mehta *(Internal Medicine)* | `doctor@healthcircle.org` | `Doctor@123` |
| **Admin** | Ananya Deshmukh *(Supply Chain & Confirmations)* | `supplychain@healthcircle.org` | `Admin@123` |
| **Admin** | Rohan Kulkarni *(Inventory Pharmacist)* | `pharmacist@healthcircle.org` | `Admin@123` |
