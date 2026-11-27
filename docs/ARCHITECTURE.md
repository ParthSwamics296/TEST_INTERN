# RCXOS — System Architecture & Technical Specifications

This document outlines the architectural principles, component interactions, security model, and database structures that govern the **RCXOS** enterprise management platform.

---

## 1. Architectural Principles

1. **Separation of Concerns**:
   - The web presentation layer (`@rcxos/web`) handles rendering, client state, interaction, and responsive layouts.
   - The API layer (`@rcxos/api`) enforces business rules, access control, database transactions, and data sanitization.
2. **Modular Scalability**:
   - The workspace is organized into discrete domain modules: **HRM** (Workforce), **Administration** (IAM & Audit), and upcoming modules (**CRM**, **Operations**).
   - Routes, controllers, and database models are partitioned so new modules can be added without altering existing logic.
3. **Defense in Depth**:
   - No sensitive data is rendered client-side without explicit RBAC permission (`employee.sensitive.read`).
   - Every mutation is logged in an append-only audit trail with IP address and actor attribution.
   - Session authentication relies on cryptographically signed HTTP-only cookies and Argon2id password hashes.
4. **Resilient Client Navigation**:
   - Client navigation uses Next.js SPA routing (`<Link>`), ensuring instant in-memory transitions without browser document reloads.

---

## 2. Tiered System Topology

```mermaid
flowchart TB
    subgraph ClientLayer ["Client Presentation Layer (Browser)"]
        UI["Next.js 16 Client App (Port 3000)"]
        AuthGate["AuthGate Component (Session Guard & Shell)"]
    end

    subgraph GatewayLayer ["Reverse Proxy & Routing"]
        Rewrites["Next.js API Rewrites (/api/backend/*)"]
        Redirects["Next.js Server Route Redirects (/employees -> /hrm/employees)"]
    end

    subgraph ServiceLayer ["Application Service Tier (NestJS - Port 3001)"]
        AuthModule["Auth Module (Argon2id + Cookie Sessions)"]
        EmployeesModule["Employees Module (CRUD, KYC & Filtering)"]
        AccountsModule["Accounts Module (IAM & Password Generation)"]
        RolesModule["Roles Module (RBAC Matrix)"]
        AuditModule["Audit Module (Append-Only Event Store)"]
        FilesModule["Employee Files Service (Multipart Engine)"]
    end

    subgraph DataStorageLayer ["Data Persistence & Storage Tier"]
        PostgresDB[("PostgreSQL 17 Database (Port 5434)")]
        LocalDisk[("Secure Local Storage (/RCXOS-data)")]
        NginxCDN["Nginx Static Asset CDN (Port 8081)"]
    end

    UI --> AuthGate
    AuthGate --> Rewrites
    Rewrites -->|HTTP Proxy| AuthModule
    Rewrites -->|HTTP Proxy| EmployeesModule
    Rewrites -->|HTTP Proxy| AccountsModule
    Rewrites -->|HTTP Proxy| RolesModule
    Rewrites -->|HTTP Proxy| AuditModule
    Rewrites -->|HTTP Proxy| FilesModule

    AuthModule --> PostgresDB
    EmployeesModule --> PostgresDB
    AccountsModule --> PostgresDB
    RolesModule --> PostgresDB
    AuditModule --> PostgresDB

    FilesModule --> PostgresDB
    FilesModule --> LocalDisk
    LocalDisk --> NginxCDN
    UI -.->|Direct Image Fetch| NginxCDN
```

---

## 3. Database Schema & Relational Model (Prisma)

The persistence tier is designed with strict relational integrity, UUID primary keys, and indexed query paths.

```mermaid
erDiagram
    Employee ||--o| UserAccount : "linked to"
    Employee ||--o{ EmployeeFile : "owns files"
    UserAccount ||--o{ UserRole : "assigned"
    Role ||--o{ UserRole : "assigned to"
    Role ||--o{ RolePermission : "contains"
    Permission ||--o{ RolePermission : "belongs to"
    UserAccount ||--o{ AuthSession : "active sessions"
    UserAccount ||--o{ AuditLog : "performed action"

    Employee {
        uuid id PK
        int employeeNumber UK
        string name
        string role
        string status
        string jobType
        date joiningDate
        string officialEmail
        string officialContact
        string personalNumber
        string aadhaarNumber "Sensitive"
        string accountNumber "Sensitive"
        string ifscCode "Sensitive"
        datetime deletedAt "Soft delete"
    }

    EmployeeFile {
        uuid id PK
        uuid employeeId FK
        enum category "PHOTO | DOCUMENT"
        boolean isCurrent
        string storageKey UK
        string originalName
        string mimeType
        int sizeBytes
        datetime deletedAt
    }

    UserAccount {
        uuid id PK
        uuid employeeId FK
        string loginCode UK
        string displayName
        string passwordHash
        boolean isActive
        boolean mustChangePassword
        int failedLoginAttempts
        datetime lockedUntil
    }

    Role {
        uuid id PK
        string name UK
        string description
        string systemKey UK
    }

    Permission {
        uuid id PK
        string key UK
        string description
    }

    AuthSession {
        uuid id PK
        uuid userAccountId FK
        char tokenHash UK
        datetime expiresAt
        datetime revokedAt
        string ipAddress
        string userAgent
    }

    AuditLog {
        uuid id PK
        uuid actorAccountId FK
        string action
        string targetType
        string targetId
        string outcome
        string summary
        json metadata
        string ipAddress
        datetime createdAt
    }
```

### Relational Design Details
- **Employee Numbering**: `employeeNumber` is an automatically incrementing integer exposed to the application as a formatted code: `RCX00001`, `RCX00002`, etc.
- **Account Linkage**: A `UserAccount` may be optionally tied to an `Employee` (one-to-one). System accounts (such as the root administrator) exist without an underlying employee record (`employeeId = null`).
- **File Integrity**: Employee files are bound by a foreign key constraint (`onDelete: Restrict`). Files can be categorized as `PHOTO` or `DOCUMENT`, and soft-deleted with `deletedAt` for archival history.
- **Many-to-Many RBAC**: Roles and Permissions are decoupled via `RolePermission`, allowing custom granular roles to be authored without schema modifications.

---

## 4. Frontend Route Architecture (App Router)

The `@rcxos/web` application implements Next.js App Router conventions:

| Route | Page Component | Functional Purpose |
|---|---|---|
| `/` | `apps/web/src/app/page.tsx` | Executive Dashboard: Real-time system KPI statistics, workforce breakdown, and security activity timeline. |
| `/hrm/employees` | `apps/web/src/app/hrm/employees/page.tsx` | HRM Employee Register: Search filters, creation/edit modals, photo uploads, KYC files, and audit drawers. |
| `/admin/accounts` | `apps/web/src/app/admin/accounts/page.tsx` | Account Management: Credential provisioning, temporary password timers, role assignments, and active toggles. |
| `/admin/roles` | `apps/web/src/app/admin/roles/page.tsx` | RBAC Matrix: Custom role authoring, permission search and assignment, system role protection. |
| `/admin/audit` | `apps/web/src/app/admin/audit/page.tsx` | Security Audit Trail: Searchable timeline of administrative actions, outcome filtering, and metadata inspection. |

### Legacy Route Redirects
To ensure backwards compatibility and prevent broken bookmarks, `apps/web/next.config.ts` issues automatic HTTP 307 redirects:
- `/employees` $\rightarrow$ `/hrm/employees`
- `/accounts` $\rightarrow$ `/admin/accounts`
- `/roles` $\rightarrow$ `/admin/roles`
- `/audit` $\rightarrow$ `/admin/audit`

---

## 5. Security Architecture

### Authentication Flow
1. **Login Request**: User posts `loginCode` and `password` to `/auth/login`.
2. **Rate Limiting & Lockout**: The backend verifies `failedLoginAttempts`. If attempts exceed threshold, the account is temporarily locked via `lockedUntil`.
3. **Argon2id Verification**: The password is submitted to Argon2id (`argon2.verify`).
4. **Session Token**: On success, a cryptographically secure 256-bit token is generated. Its SHA-256 hash is persisted in `AuthSession`.
5. **Cookie Delivery**: The raw session token is sent to the client in an `rcxos_session` cookie marked `HttpOnly`, `SameSite=Strict`, `Path=/`, and `Secure` in production environments.
6. **Password Policy Enforcement**: If `mustChangePassword` is `true`, all endpoint access except `/auth/me`, `/auth/change-password`, and `/auth/logout` is blocked by `MustChangePasswordGuard`.

### Permission Guard Pipeline
Every controller endpoint is guarded by a multi-step NestJS guard pipeline:

```
Request ──▶ AuthSessionGuard ──▶ MustChangePasswordGuard ──▶ PermissionsGuard ──▶ Handler
                  │                        │                        │
         Verifies active session   Verifies password change  Verifies @RequirePermissions
```
