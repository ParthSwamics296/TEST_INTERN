# RCXOS — Human Resource Management (HRM) Module

The **HRM Module** serves as the central workforce registry for the RCXOS ecosystem. It manages employee identities, organizational structures, identification records (KYC), status lifecycles, and provides extension points for upcoming modules.

---

## 1. Module Overview

- **Route**: `/hrm/employees`
- **Component**: [`apps/web/src/app/hrm/employees/page.tsx`](file:///c:/RCXLight/RCXOS/apps/web/src/app/hrm/employees/page.tsx)
- **Backend Service**: [`apps/api/src/employees/employees.service.ts`](file:///c:/RCXLight/RCXOS/apps/api/src/employees/employees.service.ts)

### Core Capabilities
1. **Unified Staff Directory**: High-density table featuring avatars, status pills, job type tags, and role labels.
2. **Real-Time Multi-Filter & Search**:
   - Free-text query searching across names, employee codes (`RCX00001`), official emails, and roles.
   - Categorical filters for Employment Status (`Working`, `Probation`, `Notice`, `Terminated`, `Suspended`), Job Type (`Full-time`, `Contract`, `Intern`), Insurance Status, and Blood Group.
3. **Record Detail Drawer (`RecordDetailDrawer`)**: Slide-out inspection drawer displaying full biographical data, emergency contacts, identity documents, and file history without leaving the page.
4. **KYC & Document Engine**:
   - Drag-and-drop file upload with category segregation (`PHOTO` vs. `DOCUMENT`).
   - Binary verification: Magic byte inspection (`file-type`) prevents file extension spoofing.
   - In-app preview, direct streaming download, and audit-compliant file archiving.
5. **Safety Confirmation Modals (`ConfirmModal`)**: Replaces standard browser dialogs with accessible modal prompts for destructive operations (e.g., archiving an employee or deleting a document).

---

## 2. Employee Lifecycle & Status States

```mermaid
stateDiagram-v2
    [*] --> Probation: New Hire Onboarding
    Probation --> Working: Probation Confirmed
    Working --> Notice: Resignation / Notice Served
    Notice --> Terminated: Employment Concluded
    Working --> Suspended: Administrative Hold
    Suspended --> Working: Hold Lifted
    Terminated --> [*]: Record Archived (Soft Delete)
```

| Status | Functional Significance | Can Login? |
|---|---|---|
| **Working** | Fully active staff member | Yes (if account provisioned) |
| **Probation** | Evaluation period | Yes (if account provisioned) |
| **Notice** | Employee serving resignation/notice period | Yes (until leaving date) |
| **Suspended** | Immediate administrative hold | Blocked (account deactivated) |
| **Terminated** | Employment ended | Blocked (account deactivated) |

---

## 3. Sensitive Data Redaction Policy

To adhere to privacy standards (GDPR, SOC2, Indian DPDP), financial and identification fields are classified as **Sensitive**:
- `aadhaarNumber`
- `accountNumber`
- `ifscCode`

### Redaction Rules
1. If the requesting account has `employee.sensitive.read`, full values are returned.
2. If the requesting account lacks `employee.sensitive.read`, the backend sanitizes the payload before serialization:
   - `aadhaarNumber` is omitted or masked.
   - `accountNumber` is omitted or masked.
   - `ifscCode` is omitted or masked.
3. The UI automatically hides or disables sensitive fields for unauthorized roles.

---

## 4. File Storage Architecture

```
Storage Root (FILE_STORAGE_ROOT)
├── employees/
│   ├── {employeeId}/
│   │   ├── photos/
│   │   │   └── {storageKey}.webp
│   │   └── documents/
│   │       └── {storageKey}.pdf
```

- **MIME Whitelist**: `image/jpeg`, `image/png`, `image/webp`, `application/pdf`.
- **Max File Size**: 10 MB per file.
- **Nginx CDN**: Static assets (such as profile avatars) can be loaded through the Nginx CDN (`http://localhost:8081`) for caching and performance.
- **Archival**: Files are soft-deleted with timestamps, preserving an unalterable paper trail of former KYC documents.

---

## 5. Upcoming HRM Roadmap

The HRM module is architected with placeholder entrypoints and database schema hooks for upcoming modules:

1. **Attendance & Shifts (`/hrm/attendance`)**:
   - Clock-in / clock-out tracking with IP/geofencing rules.
   - Shift scheduling and overtime calculations.
2. **Leave Management (`/hrm/leave`)**:
   - Paid time off (PTO), sick leave, and casual leave quotas.
   - Multi-tier approval workflows (Manager $\rightarrow$ HR).
3. **Payroll Engine (`/hrm/payroll`)**:
   - Monthly compensation generation based on attendance records.
   - Automated tax deductions, allowances, and payslip distribution.
