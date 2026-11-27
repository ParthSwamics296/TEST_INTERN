# RCXOS — REST API Reference Guide

This document defines the complete REST API specification exposed by `@rcxos/api` (running by default on `http://localhost:3001/api`).

All endpoints require an authenticated session cookie (`rcxos_session`) unless explicitly marked **Public**.

---

## 1. Authentication & Session Endpoints (`/api/auth`)

### 1.1 Sign In (Public)
`POST /api/auth/login`

Authenticates an account and establishes a stateful session.

- **Headers**: `Content-Type: application/json`
- **Request Body**:
  ```json
  {
    "loginCode": "RCX00000",
    "password": "SecretPassword123!"
  }
  ```
- **Responses**:
  - `200 OK`: Sets `rcxos_session` cookie.
    ```json
    {
      "user": {
        "id": "e4f8e6c0-61b8-4c92-9387-9b2f6762580a",
        "loginCode": "RCX00000",
        "displayName": "System Administrator",
        "mustChangePassword": false,
        "isSystemAccount": true,
        "permissions": ["*"]
      }
    }
    ```
  - `401 Unauthorized`: Invalid credentials or account locked.

---

### 1.2 Current Session Profile
`GET /api/auth/me`

Retrieves the currently authenticated user profile, assigned roles, and permission list.

- **Responses**:
  - `200 OK`: Returns authenticated `AuthUser` object.
  - `401 Unauthorized`: No active session.

---

### 1.3 Change Password
`POST /api/auth/change-password`

Allows a user (or forces an initial login user) to update their password.

- **Request Body**:
  ```json
  {
    "currentPassword": "OldPassword123!",
    "newPassword": "NewStrongPassword456!"
  }
  ```
- **Password Rules**: Minimum 12 characters, maximum 128 characters, cannot match current password.
- **Responses**:
  - `200 OK`: `{"success": true}`
  - `400 Bad Request`: Validation failure.

---

### 1.4 Sign Out
`POST /api/auth/logout`

Revokes the active session in the database and clears the `rcxos_session` cookie.

- **Responses**:
  - `200 OK`: `{"success": true}`

---

## 2. Workforce / HRM Endpoints (`/api/employees`)

Requires permission: `employee.read` (or elevated permissions for mutations).

### 2.1 List Active Employees
`GET /api/employees`

- **Required Permission**: `employee.read`
- **Query Parameters**:
  - `search` *(string)*: Name, code, role, or email search query.
  - `status` *(string)*: Filter by status (`Working`, `Notice`, `Probation`, `Terminated`, `Suspended`).
  - `jobType` *(string)*: Filter by job type (`Full-time`, `Contract`, `Intern`, `Part-time`).
  - `insuranceStatus` *(string)*: Filter by insurance status.
  - `bloodGroup` *(string)*: Filter by blood group (`A+`, `O+`, etc.).
  - `page` *(number, default: 1)*: Page number.
  - `limit` *(number, default: 25)*: Page size.
  - `sortBy` *(string, default: "employeeNumber")*: Sort column.
  - `sortOrder` *(string, default: "asc")*: Sort direction (`asc` / `desc`).
- **Response**:
  ```json
  {
    "data": [
      {
        "id": "96fd145f-460b-4ec6-91fa-40097fef7b5a",
        "employeeNumber": 1,
        "employeeCode": "RCX00001",
        "name": "Alex Mercer",
        "role": "Principal Engineer",
        "status": "Working",
        "jobType": "Full-time",
        "officialEmail": "alex.mercer@rcxos.internal",
        "joiningDate": "2024-01-15T00:00:00.000Z"
      }
    ],
    "pagination": {
      "page": 1,
      "limit": 25,
      "total": 1,
      "totalPages": 1
    }
  }
  ```

*Note: Sensitive fields (`accountNumber`, `ifscCode`, `aadhaarNumber`) are omitted unless the actor possesses `employee.sensitive.read`.*

---

### 2.2 Create Employee Record
`POST /api/employees`

- **Required Permission**: `employee.create`
- **Request Body**:
  ```json
  {
    "name": "Jane Doe",
    "role": "Operations Manager",
    "jobType": "Full-time",
    "status": "Working",
    "joiningDate": "2026-03-01",
    "officialEmail": "jane.doe@rcxos.internal",
    "officialContact": "+1 555-0199",
    "personalEmail": "jane@example.com",
    "personalNumber": "+1 555-0188",
    "emergencyContact": "+1 555-0177",
    "bloodGroup": "O+",
    "aadhaarNumber": "123456789012",
    "accountNumber": "9876543210123",
    "ifscCode": "HDFC0001234"
  }
  ```

---

### 2.3 Update Employee Record
`PATCH /api/employees/:id`

- **Required Permission**: `employee.update`
- **Path Parameter**: `id` *(UUID)*
- **Request Body**: Partial employee fields to update.

---

### 2.4 Soft Delete / Archive Employee
`DELETE /api/employees/:id`

- **Required Permission**: `employee.archive`
- Soft-deletes the record by updating `deletedAt = now()`. Generates an `EMPLOYEE_ARCHIVED` audit log entry.

---

### 2.5 Restore Archived Employee
`POST /api/employees/:id/restore`

- **Required Permission**: `employee.restore`
- Clears `deletedAt`. Generates an `EMPLOYEE_RESTORED` audit log entry.

---

## 3. Employee File & KYC Endpoints (`/api/employees/:id/files`)

### 3.1 Upload File
`POST /api/employees/:id/files`

- **Required Permission**: `employee.files.upload`
- **Content-Type**: `multipart/form-data`
- **Form Fields**:
  - `file`: Binary file stream (max 10MB, restricted MIME types).
  - `category`: `"PHOTO"` or `"DOCUMENT"`.

---

### 3.2 Download Active File
`GET /api/employees/:id/files/:fileId`

- **Required Permission**: `employee.files.read`
- Streams the binary file with appropriate `Content-Type` and `Content-Disposition`.

---

### 3.3 Archive File
`DELETE /api/employees/:id/files/:fileId`

- **Required Permission**: `employee.files.archive`
- Moves the file to archived state (`deletedAt = now()`).

---

## 4. Administration & IAM Endpoints (`/api/accounts`)

Requires permission: `account.manage` and `role.manage`.

### 4.1 List Accounts
`GET /api/accounts`
- **Required Permission**: `account.manage`
- Returns all system and user accounts along with assigned roles.

### 4.2 Provision New Account
`POST /api/accounts`
- **Required Permission**: `account.manage`, `role.manage`
- **Request Body**:
  ```json
  {
    "employeeId": "96fd145f-460b-4ec6-91fa-40097fef7b5a",
    "displayName": "Alex Mercer",
    "roleIds": ["c83f9821-4f9e-4a6c-9c9f-3ef83b51d0aa"]
  }
  ```
- **Response**: Returns the created account and an ephemeral plaintext `temporaryPassword` (enforcing `mustChangePassword: true`).

### 4.3 Update Assigned Roles
`PATCH /api/accounts/:id/roles`
- **Required Permission**: `account.manage`, `role.manage`
- Assigns or replaces role IDs bound to the account.

### 4.4 Toggle Account Status
- `PATCH /api/accounts/:id/deactivate`: Deactivates account, preventing login and terminating active sessions.
- `PATCH /api/accounts/:id/reactivate`: Re-enables account.

---

## 5. Roles & Permissions Endpoints (`/api/accounts/roles`, `/api/accounts/permissions`)

- `GET /api/accounts/roles`: List all defined roles with assigned account count and system protection flags.
- `POST /api/accounts/roles`: Create a new custom role with name, description, and initial permission list.
- `PATCH /api/accounts/roles/:id`: Edit role metadata.
- `PATCH /api/accounts/roles/:id/permissions`: Update assigned permissions for a role.
- `DELETE /api/accounts/roles/:id`: Delete custom role (system protected roles cannot be deleted).
- `GET /api/accounts/permissions`: Enumerate all available system permissions.

---

## 6. Audit Trail Endpoints (`/api/audit`)

- `GET /api/audit`: Query append-only audit trail logs with filtering by `action`, `actorId`, `targetType`, `outcome`, `from`, and `to` date range.
