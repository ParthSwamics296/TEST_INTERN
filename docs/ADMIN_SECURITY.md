# RCXOS — Administration & Security Architecture

This document details the security posture, authentication protocols, Role-Based Access Control (RBAC) matrix, and audit logging specifications implemented across **RCXOS**.

---

## 1. Identity & Access Management (IAM)

### 1.1 Account Provisioning
Accounts can be created from [`/admin/accounts`](file:///c:/RCXLight/RCXOS/apps/web/src/app/admin/accounts/page.tsx).

- **Employee Linkage**: Accounts are typically linked to an existing employee record.
- **Login Codes**: Each account is assigned a deterministic uppercase login code:
  - Root Admin: `RCX00000`
  - Employees: Matches employee code (e.g., `RCX00001`, `RCX00002`).
- **Temporary Password Generation**:
  - The system generates a cryptographically random temporary password:
    - Character set: `A-Z`, `a-z`, `0-9`, and special symbols.
    - Length: 16 characters.
  - In the UI, the temporary password is shown with a 5-minute countdown timer and one-click clipboard copy.
  - The new account is flagged with `mustChangePassword: true`.

---

## 2. Password & Cryptography Standards

- **Algorithm**: **Argon2id** (memory-hard, resistant to GPU/ASIC cracking).
- **Parameters**: Default recommended memory cost (65536 KiB), time cost (3 iterations), and parallelism (4 threads).
- **Password Complexity Rules**:
  - Minimum Length: 12 characters.
  - Maximum Length: 128 characters.
  - Cannot match current password.
- **Account Lockout Policy**:
  - 5 consecutive failed login attempts triggers an exponential lockout period (`lockedUntil`).
  - Lockout state is cleared automatically upon expiry or manually by an administrator.

---

## 3. Session Management

- **Storage**: Stateful sessions stored in the PostgreSQL `AuthSession` table.
- **Token Format**: 256-bit entropy random token, stored as a SHA-256 hash in the database.
- **Cookie Security**:
  - Cookie Name: `rcxos_session`
  - `HttpOnly`: `true` (inaccessible to JavaScript, immune to XSS theft)
  - `SameSite`: `Strict` (immune to CSRF attacks)
  - `Path`: `/`
  - `Secure`: `true` in production environments
- **Session Expiration & Lifetime**:
  - Configurable via `.env` variable `SESSION_TTL` (or `SESSION_TTL_DAYS` / `SESSION_TTL_HOURS`).
  - Supports units: e.g. `7d`, `14d`, `30d`, `24h`, `12h`.
  - Default duration: `7d` (7 days).
- **Session Revocation**: Logging out sets `revokedAt = now()` and clears the cookie. Deactivating an account revokes all active sessions immediately.

---

## 4. RBAC Permission Matrix

The system ships with 13 core permissions:

| Permission Key | Category | Description |
|---|---|---|
| `employee.read` | HRM | View employee directory and basic profile data |
| `employee.create` | HRM | Onboard new employee records |
| `employee.update` | HRM | Modify employee profile fields |
| `employee.archive` | HRM | Soft delete / archive employee records |
| `employee.restore` | HRM | Restore archived employee records |
| `employee.sensitive.read` | Privacy | View sensitive KYC fields (Aadhaar, Bank, IFSC) |
| `employee.files.read` | KYC | Download and view employee documents & photos |
| `employee.files.upload` | KYC | Upload employee documents and photos |
| `employee.files.archive` | KYC | Archive employee files |
| `account.manage` | IAM | Provision, edit, and toggle user login accounts |
| `role.manage` | IAM | Create, modify, and assign RBAC roles |
| `auth.sessions.revoke` | IAM | Terminate user sessions remotely |
| `audit.read` | Security | Inspect tamper-evident security audit logs |

### Default Roles
- **System Administrator** (`systemKey: "ADMIN"`):
  - Protected role (cannot be deleted or modified).
  - Possesses all 13 permissions.
- **HR Manager**:
  - Possesses all `employee.*` permissions (including sensitive read and file operations).
- **Staff / Employee**:
  - Possesses `employee.read` (basic directory lookup only).

---

## 5. Security Audit Trail Specification

The `AuditLog` table stores an append-only timeline of security events.

### Monitored Actions
- `LOGIN_SUCCESS`, `LOGIN_FAILED`, `LOGOUT`
- `PASSWORD_CHANGED`
- `EMPLOYEE_CREATED`, `EMPLOYEE_UPDATED`, `EMPLOYEE_ARCHIVED`, `EMPLOYEE_RESTORED`
- `EMPLOYEE_FILE_UPLOADED`, `EMPLOYEE_FILE_ARCHIVED`
- `ACCOUNT_CREATED`, `ACCOUNT_UPDATED`, `ACCOUNT_DEACTIVATED`, `ACCOUNT_REACTIVATED`
- `ROLE_CREATED`, `ROLE_UPDATED`, `ROLE_DELETED`, `ROLE_PERMISSIONS_UPDATED`

### Audit Record Schema
```json
{
  "id": "c1f73449-37f2-4bc7-be40-9fbb587528e1",
  "actorAccountId": "e4f8e6c0-61b8-4c92-9387-9b2f6762580a",
  "actor": {
    "loginCode": "RCX00000",
    "displayName": "System Administrator"
  },
  "action": "ACCOUNT_CREATED",
  "targetType": "UserAccount",
  "targetId": "a24c5e6f-789a-4bc1-9012-3456789abcde",
  "outcome": "SUCCESS",
  "summary": "Created account RCX00002 for Jane Doe",
  "metadata": {
    "assignedRoles": ["HR Manager"]
  },
  "ipAddress": "127.0.0.1",
  "userAgent": "Mozilla/5.0 ... Chrome/131.0",
  "createdAt": "2026-10-12T14:50:00.000Z"
}
```

The audit trail is strictly read-only (`GET /api/audit`). No deletion or mutation endpoints exist.
