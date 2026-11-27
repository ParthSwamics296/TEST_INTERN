# RCXOS — Unified Enterprise Management Workspace

[![Node.js](https://img.shields.io/badge/node-%3E%3D20.0.0-brightgreen.svg)](https://nodejs.org/)
[![pnpm](https://img.shields.io/badge/pnpm-10.30.3-orange.svg)](https://pnpm.io/)
[![Next.js](https://img.shields.io/badge/Next.js-16.4.0-black.svg)](https://nextjs.org/)
[![NestJS](https://img.shields.io/badge/NestJS-12.0.1-red.svg)](https://nestjs.com/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-17-blue.svg)](https://www.postgresql.org/)
[![Prisma](https://img.shields.io/badge/Prisma-7.9.1-indigo.svg)](https://www.prisma.io/)

RCXOS is a modular, enterprise-grade Operations Support System (OSS) and management platform. It provides unified identity access management, role-based access control (RBAC), workforce records management (HRM), and security audit trails within a high-performance pnpm monorepo.

---

## 📑 Table of Contents

- [System Architecture](#-system-architecture)
- [Module Overview](#-module-overview)
- [Monorepo Structure](#-monorepo-structure)
- [Technology Stack](#-technology-stack)
- [Quick Start Guide](#-quick-start-guide)
- [Environment Configuration](#-environment-configuration)
- [Available Scripts](#-available-scripts)
- [Project Documentation Index](#-project-documentation-index)

---

## 🏛 System Architecture

The RCXOS platform follows a modern separated-tier architecture:

```mermaid
graph TD
    Client[Web Browser / User Agent] -->|HTTP / HTTPS| Web["@rcxos/web (Next.js 16 App Router)"]
    Web -->|Next.js Rewrites /api/backend| API["@rcxos/api (NestJS 12 REST API)"]
    API -->|Session Cookie / Argon2id| Auth[Auth & Permissions Guard]
    API -->|Prisma ORM v7| DB[(PostgreSQL 17 Database)]
    API -->|Local Storage Engine| Disk[(File System / Local Storage)]
    Client -->|Static Media Asset Fetch| CDN["CDN Service (Nginx :8081)"]
    Disk --> CDN
```

1. **Frontend (`@rcxos/web`)**: Next.js 16 App Router running on port `3000`. Features full Single Page Application (SPA) client-side routing, responsive collapsible shell, role-conditional UI elements, and real-time executive dashboard KPIs.
2. **Backend (`@rcxos/api`)**: NestJS 12 modular REST application running on port `3001` with global validation pipes, origin checks, session guards, and transactional audit logging.
3. **Database (`PostgreSQL 17`)**: Containerized primary store with strict foreign-key relations, UUID primary keys, and indexes for performant searching and filtering.
4. **CDN / File Engine (`Nginx`)**: Containerized static file server serving public uploaded assets (photos and documents).

---

## 📦 Module Overview

### 1. Main Dashboard (`/`)
- Real-time KPI statistics: Total Employees, Enabled User Accounts, Configured Roles, and Recorded Audit Events.
- Live security event timeline with status badges and actor attribution.
- Workforce status distribution (Working, Probation, Notice).
- Quick-launch directory cards for all active and upcoming modules.

### 2. HRM — Human Resources Management (`/hrm/employees`)
- **Employee Directory**: Multi-criteria searching (name, code, role, email) and filtering (status, job type, insurance, blood group).
- **KYC & Document Engine**: Upload and download employee identification documents and profile photos.
- **Data Privacy**: Automatic sensitive field masking (bank account, Aadhaar, salary) unless granted `employee.sensitive.read`.
- **Lifecycle Management**: Soft deletion, record archiving, and one-click restoration with audit tracking.
- *Roadmap*: Attendance & Shifts, Leave Management, and Payroll Engine.

### 3. Administration & IAM (`/admin/*`)
- **Accounts (`/admin/accounts`)**: Provision system accounts linked to employees, generate cryptographically random temporary passwords, toggle account status, and enforce first-login password changes.
- **Roles & Permissions (`/admin/roles`)**: Granular Role-Based Access Control (RBAC). Configure permission sets, manage system-protected and custom roles, and inspect assigned account counts.
- **Audit Logs (`/admin/audit`)**: Append-only audit trail logging administrative actions, actor account, target record ID, IP address, user-agent, outcome (`SUCCESS` / `FAILURE`), and structured metadata snapshots.

---

## 📂 Monorepo Structure

```
RCXOS/
├── apps/
│   ├── api/                           # NestJS backend application
│   │   ├── prisma/
│   │   │   ├── schema.prisma          # Prisma ORM schema & relations
│   │   │   └── migrations/            # Version-controlled SQL migrations
│   │   ├── scripts/
│   │   │   └── bootstrap-admin.mjs    # Interactive root admin bootstrap CLI
│   │   ├── src/
│   │   │   ├── accounts/              # Account & IAM management module
│   │   │   ├── audit/                 # Audit logging module
│   │   │   ├── auth/                  # Session, guard & cryptographic service
│   │   │   ├── employee-files/        # Multipart file upload & category engine
│   │   │   ├── employees/             # HRM employee records service & controller
│   │   │   ├── prisma/                # Prisma client database provider
│   │   │   └── main.ts                # Application bootstrap entrypoint
│   │   └── package.json
│   │
│   └── web/                           # Next.js frontend application
│       ├── src/
│       │   ├── app/
│       │   │   ├── admin/
│       │   │   │   ├── accounts/      # /admin/accounts page
│       │   │   │   ├── audit/         # /admin/audit page
│       │   │   │   └── roles/         # /admin/roles page
│       │   │   ├── hrm/
│       │   │   │   └── employees/     # /hrm/employees page
│       │   │   ├── auth-gate.tsx      # Session check, login shell, sidebar navigation
│       │   │   ├── layout.tsx         # Root HTML & typography layout
│       │   │   ├── page.tsx           # / executive command center dashboard
│       │   │   └── record-detail-drawer.tsx # Slide-out employee detail & file drawer
│       │   ├── components/            # Reusable UI components (modals, dialogs)
│       │   └── lib/                   # Design system tokens & API request utilities
│       ├── next.config.ts             # API rewrites & modular route redirects
│       └── package.json
│
├── docs/                              # Detailed project documentation
│   ├── ARCHITECTURE.md                # In-depth technical architecture
│   ├── API_REFERENCE.md               # Complete REST API endpoint reference
│   ├── HRM_MODULE.md                  # HRM module specifications & workflows
│   ├── ADMIN_SECURITY.md              # Security model, RBAC matrix, audit spec
│   └── DEVELOPMENT_GUIDE.md           # Developer onboarding, testing & Docker setup
│
├── scripts/
│   └── verify-release.ps1             # Automated end-to-end release verification
│
├── docker-compose.yml                 # PostgreSQL 17 + Nginx CDN container definitions
├── package.json                       # Root workspace scripts & package manager spec
├── pnpm-workspace.yaml                # pnpm workspace package definitions
└── README.md                          # Primary project documentation (this file)
```

---

## 🛠 Technology Stack

| Layer | Technology | Version | Purpose |
|---|---|---|---|
| **Monorepo** | pnpm Workspaces | `10.30.3` | Fast, deterministic dependency management |
| **Frontend Framework** | Next.js (Turbopack) | `16.4.0` | App Router, Server/Client components, SPA routing |
| **Frontend UI** | React / Tailwind CSS | `19.3.0` / `4.x` | Modern reactive UI with tailored design tokens |
| **Icons** | Lucide React | `1.55.0` | Cohesive, accessible vector icon system |
| **Backend Framework** | NestJS | `12.0.1` | Modular enterprise Node.js server |
| **ORM** | Prisma | `7.9.1` | Type-safe database client and migration manager |
| **Database** | PostgreSQL | `17-alpine` | ACID relational database engine |
| **Cryptography** | Argon2id / Node crypto | `0.45.1` | State-of-the-art password & token hashing |
| **Asset Server** | Nginx Alpine | `latest` | High-throughput public media asset CDN |
| **Testing** | Vitest / Supertest | `4.1.2` | Unit, integration, and end-to-end API testing |

---

## 🚀 Quick Start Guide

### 1. Prerequisites
- **Node.js**: `v20.x` or higher
- **pnpm**: `v10.x` (`npm install -g pnpm`)
- **Docker Desktop**: For PostgreSQL and Nginx CDN containers

### 2. Clone and Install Dependencies
```bash
git clone https://github.com/RCXLight/RCXOS.git
cd RCXOS
pnpm install
```

### 3. Start Infrastructure Services
```bash
docker compose up -d
```
*This starts PostgreSQL on `127.0.0.1:5434` and the Nginx CDN on `127.0.0.1:8081`.*

### 4. Configure Backend Environment
Ensure `apps/api/.env` is configured (or copy from `.env.example`):
```env
DATABASE_URL="postgresql://rcxos:rcxos_dev_only@127.0.0.1:5434/rcxos"
PORT=3001
CORS_ORIGIN="http://localhost:3000"
FILE_STORAGE_ROOT="C:/RCXLight/RCXOS-data"
CDN_BASE_URL="http://127.0.0.1:8081"
```

### 5. Apply Database Migrations & Bootstrap Admin
```bash
# Run migrations
pnpm --filter @rcxos/api exec prisma migrate deploy

# Bootstrap the primary system administrator account (RCX00000)
pnpm --filter @rcxos/api run auth:bootstrap-admin
```

### 6. Run Development Servers
In separate terminals (or via root workspace scripts):

```bash
# Terminal 1: Backend API (port 3001)
pnpm dev:api

# Terminal 2: Frontend Web App (port 3000)
pnpm dev:web
```

Open [http://localhost:3000](http://localhost:3000) and sign in using `RCX00000` and the password configured during bootstrap.

---

## ⚙️ Available Scripts

Run these from the workspace root:

| Command | Action |
|---|---|
| `pnpm dev:web` | Starts Next.js development server on `http://localhost:3000` |
| `pnpm dev:api` | Starts NestJS development server on `http://localhost:3001` with watch mode |
| `pnpm build` | Compiles both web frontend and API backend in production mode |
| `pnpm test` | Runs unit, integration, and E2E test suites |
| `pnpm typecheck` | Type-checks all TypeScript packages across the workspace |
| `powershell ./scripts/verify-release.ps1` | Runs complete release validation (migrations, builds, unit & E2E tests) |

---

## 📚 Project Documentation Index

For detailed deep-dives, consult the specialized guides in [`/docs`](./docs/):

- 📐 [**System Architecture & Data Flow**](./docs/ARCHITECTURE.md) — Monorepo design, network flow, database ER diagrams, and module boundaries.
- 📡 [**API Reference Guide**](./docs/API_REFERENCE.md) — Comprehensive documentation of all endpoints, parameters, and payloads.
- 👥 [**HRM Module Specifications**](./docs/HRM_MODULE.md) — Employee directory workflows, document storage architecture, and feature roadmap.
- 🛡️ [**Administration & Security Guide**](./docs/ADMIN_SECURITY.md) — Authentication lifecycle, RBAC matrix, and audit logging standards.
- 💻 [**Developer & Operations Guide**](./docs/DEVELOPMENT_GUIDE.md) — Local debugging, Docker configuration, testing, and deployment procedures.
