-- =============================================================================
-- RCXOS Baseline Migration
-- Squash of all previous migrations into a single clean baseline.
-- Safe to apply to a completely empty database.
-- =============================================================================

-- ─── Enums ───────────────────────────────────────────────────────────────────

CREATE TYPE "EmployeeFileCategory" AS ENUM ('PHOTO', 'DOCUMENT');

CREATE TYPE "LeadSourceType"      AS ENUM ('CAMPAIGN', 'OUTREACH', 'REFERRAL', 'WEBSITE', 'INBOUND', 'WHATSAPP', 'OTHER');
CREATE TYPE "LeadSourcePlatform"  AS ENUM ('META', 'GOOGLE', 'MANUAL', 'WEBSITE', 'PHONE', 'WHATSAPP', 'OTHER');
CREATE TYPE "LeadSourceStatus"    AS ENUM ('ACTIVE', 'PAUSED', 'ARCHIVED');

CREATE TYPE "LeadStatus" AS ENUM (
  'NEW', 'CONTACT_PENDING', 'CONTACTED', 'CALL_NOT_RECEIVED', 'RESPONDED',
  'QUALIFIED', 'PROFILE_SENT', 'SITE_VISIT', 'QUOTATION_SENT',
  'NEGOTIATION', 'WON', 'LOST', 'ON_HOLD'
);

CREATE TYPE "LeadActivityType" AS ENUM (
  'LEAD_CREATED', 'SUBMISSION_RECEIVED', 'NOTE_ADDED', 'CALL_ATTEMPTED',
  'CALL_NOT_RECEIVED', 'RESPONSE_RECEIVED', 'STATUS_CHANGED', 'DETAILS_UPDATED',
  'CONTACT_ADDED', 'CONTACT_UPDATED', 'ASSIGNMENT_CHANGED', 'FOLLOW_UP_CREATED',
  'FOLLOW_UP_RESCHEDULED', 'FOLLOW_UP_COMPLETED', 'FOLLOW_UP_CANCELLED',
  'PROFILE_SENT', 'SITE_VISIT_SCHEDULED', 'SITE_VISIT_COMPLETED',
  'QUOTATION_SENT', 'MEETING_CREATED', 'MEETING_UPDATED', 'MEETING_CANCELLED',
  'FILE_UPLOADED', 'FILE_ARCHIVED', 'OTHER'
);

CREATE TYPE "LeadFollowUpStatus"       AS ENUM ('PENDING', 'COMPLETED', 'CANCELLED');
CREATE TYPE "LeadMeetingStatus"        AS ENUM ('SCHEDULED', 'COMPLETED', 'CANCELLED');
CREATE TYPE "MeetingInvitationStatus"  AS ENUM ('INVITED', 'ACCEPTED', 'DECLINED', 'TENTATIVE');
CREATE TYPE "LeadContactRole"          AS ENUM ('PRIMARY', 'CLIENT', 'BUILDING_OWNER', 'EVENT_PLANNER', 'CONTRACTOR', 'OTHER');

-- ─── HRM: Employee ───────────────────────────────────────────────────────────

CREATE TABLE "Employee" (
    "id"               UUID          NOT NULL,
    "employeeNumber"   SERIAL        NOT NULL,
    "name"             VARCHAR(150)  NOT NULL,
    "role"             VARCHAR(100),
    "personalNumber"   VARCHAR(30),
    "photo"            JSONB,
    "currentAddress"   TEXT,
    "permanentAddress" TEXT,
    "jobType"          VARCHAR(50),
    "status"           VARCHAR(30)   NOT NULL DEFAULT 'Working',
    "insuranceStatus"  VARCHAR(30),
    "employeeRating"   INTEGER,
    "documents"        JSONB,
    "accountNumber"    VARCHAR(50),
    "ifscCode"         VARCHAR(11),
    "aadhaarNumber"    VARCHAR(12),
    "joiningDate"      DATE,
    "idExpiryDate"     DATE,
    "dateOfBirth"      DATE,
    "bloodGroup"       VARCHAR(3),
    "personalEmail"    VARCHAR(254),
    "officialEmail"    VARCHAR(254),
    "officialContact"  VARCHAR(30),
    "emergencyContact" VARCHAR(30),
    "leavingDate"      DATE,
    "createdAt"        TIMESTAMP(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt"        TIMESTAMP(3)  NOT NULL,
    "deletedAt"        TIMESTAMP(3),

    CONSTRAINT "Employee_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Employee_employeeNumber_key" ON "Employee"("employeeNumber");
CREATE INDEX        "Employee_name_idx"           ON "Employee"("name");
CREATE INDEX        "Employee_status_deletedAt_idx" ON "Employee"("status", "deletedAt");
CREATE INDEX        "Employee_role_idx"           ON "Employee"("role");
CREATE INDEX        "Employee_joiningDate_idx"    ON "Employee"("joiningDate");

-- ─── HRM: Employee Files ─────────────────────────────────────────────────────

CREATE TABLE "EmployeeFile" (
    "id"           UUID                    NOT NULL,
    "employeeId"   UUID                    NOT NULL,
    "category"     "EmployeeFileCategory"  NOT NULL,
    "storageKey"   VARCHAR(500)            NOT NULL,
    "originalName" VARCHAR(255)            NOT NULL,
    "mimeType"     VARCHAR(100)            NOT NULL,
    "sizeBytes"    INTEGER                 NOT NULL,
    "isCurrent"    BOOLEAN                 NOT NULL DEFAULT false,
    "createdAt"    TIMESTAMP(3)            NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deletedAt"    TIMESTAMP(3),

    CONSTRAINT "EmployeeFile_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "EmployeeFile_storageKey_key"                   ON "EmployeeFile"("storageKey");
CREATE INDEX        "EmployeeFile_employeeId_category_deletedAt_idx" ON "EmployeeFile"("employeeId", "category", "deletedAt");
CREATE INDEX        "EmployeeFile_createdAt_idx"                    ON "EmployeeFile"("createdAt");
CREATE UNIQUE INDEX "EmployeeFile_one_current_photo_per_employee"
    ON "EmployeeFile"("employeeId")
    WHERE "category" = 'PHOTO' AND "isCurrent" = TRUE AND "deletedAt" IS NULL;

ALTER TABLE "EmployeeFile"
    ADD CONSTRAINT "EmployeeFile_employeeId_fkey"
    FOREIGN KEY ("employeeId") REFERENCES "Employee"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

-- ─── Auth: Roles & Permissions ───────────────────────────────────────────────

CREATE TABLE "Role" (
    "id"          UUID          NOT NULL,
    "name"        VARCHAR(80)   NOT NULL,
    "description" VARCHAR(255),
    "systemKey"   VARCHAR(40),
    "createdAt"   TIMESTAMP(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt"   TIMESTAMP(3)  NOT NULL,

    CONSTRAINT "Role_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Role_name_key"       ON "Role"("name");
CREATE UNIQUE INDEX "Role_systemKey_key"  ON "Role"("systemKey");

CREATE TABLE "Permission" (
    "id"          UUID          NOT NULL,
    "key"         VARCHAR(120)  NOT NULL,
    "description" VARCHAR(255),

    CONSTRAINT "Permission_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Permission_key_key" ON "Permission"("key");

-- ─── Auth: User Accounts ─────────────────────────────────────────────────────

CREATE TABLE "UserAccount" (
    "id"                  UUID          NOT NULL,
    "employeeId"          UUID,
    "loginCode"           VARCHAR(8)    NOT NULL,
    "displayName"         VARCHAR(150),
    "passwordHash"        VARCHAR(255)  NOT NULL,
    "isActive"            BOOLEAN       NOT NULL DEFAULT true,
    "mustChangePassword"  BOOLEAN       NOT NULL DEFAULT true,
    "failedLoginAttempts" INTEGER       NOT NULL DEFAULT 0,
    "lockedUntil"         TIMESTAMP(3),
    "passwordChangedAt"   TIMESTAMP(3),
    "lastLoginAt"         TIMESTAMP(3),
    "createdAt"           TIMESTAMP(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt"           TIMESTAMP(3)  NOT NULL,

    CONSTRAINT "UserAccount_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "UserAccount_employeeId_key" ON "UserAccount"("employeeId");
CREATE UNIQUE INDEX "UserAccount_loginCode_key"  ON "UserAccount"("loginCode");
CREATE INDEX        "UserAccount_isActive_idx"   ON "UserAccount"("isActive");

ALTER TABLE "UserAccount"
    ADD CONSTRAINT "UserAccount_employeeId_fkey"
    FOREIGN KEY ("employeeId") REFERENCES "Employee"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "UserRole" (
    "userAccountId" UUID         NOT NULL,
    "roleId"        UUID         NOT NULL,
    "assignedAt"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserRole_pkey" PRIMARY KEY ("userAccountId", "roleId")
);

CREATE INDEX "UserRole_roleId_idx" ON "UserRole"("roleId");

ALTER TABLE "UserRole"
    ADD CONSTRAINT "UserRole_userAccountId_fkey"
    FOREIGN KEY ("userAccountId") REFERENCES "UserAccount"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "UserRole"
    ADD CONSTRAINT "UserRole_roleId_fkey"
    FOREIGN KEY ("roleId") REFERENCES "Role"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "RolePermission" (
    "roleId"       UUID NOT NULL,
    "permissionId" UUID NOT NULL,

    CONSTRAINT "RolePermission_pkey" PRIMARY KEY ("roleId", "permissionId")
);

CREATE INDEX "RolePermission_permissionId_idx" ON "RolePermission"("permissionId");

ALTER TABLE "RolePermission"
    ADD CONSTRAINT "RolePermission_roleId_fkey"
    FOREIGN KEY ("roleId") REFERENCES "Role"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "RolePermission"
    ADD CONSTRAINT "RolePermission_permissionId_fkey"
    FOREIGN KEY ("permissionId") REFERENCES "Permission"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

-- ─── Auth: Sessions ──────────────────────────────────────────────────────────

CREATE TABLE "AuthSession" (
    "id"            UUID          NOT NULL,
    "userAccountId" UUID          NOT NULL,
    "tokenHash"     CHAR(64)      NOT NULL,
    "createdAt"     TIMESTAMP(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt"     TIMESTAMP(3)  NOT NULL,
    "revokedAt"     TIMESTAMP(3),
    "lastSeenAt"    TIMESTAMP(3),
    "ipAddress"     VARCHAR(45),
    "userAgent"     VARCHAR(500),

    CONSTRAINT "AuthSession_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AuthSession_tokenHash_key"              ON "AuthSession"("tokenHash");
CREATE INDEX        "AuthSession_userAccountId_expiresAt_idx" ON "AuthSession"("userAccountId", "expiresAt");
CREATE INDEX        "AuthSession_expiresAt_idx"              ON "AuthSession"("expiresAt");

ALTER TABLE "AuthSession"
    ADD CONSTRAINT "AuthSession_userAccountId_fkey"
    FOREIGN KEY ("userAccountId") REFERENCES "UserAccount"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

-- ─── Audit Logs ──────────────────────────────────────────────────────────────

CREATE TABLE "AuditLog" (
    "id"              UUID          NOT NULL,
    "actorAccountId"  UUID,
    "action"          VARCHAR(100)  NOT NULL,
    "targetType"      VARCHAR(80),
    "targetId"        VARCHAR(255),
    "outcome"         VARCHAR(20)   NOT NULL DEFAULT 'SUCCESS',
    "summary"         VARCHAR(500)  NOT NULL,
    "metadata"        JSONB,
    "ipAddress"       VARCHAR(45),
    "userAgent"       VARCHAR(500),
    "createdAt"       TIMESTAMP(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AuditLog_createdAt_idx"                        ON "AuditLog"("createdAt");
CREATE INDEX "AuditLog_actorAccountId_createdAt_idx"         ON "AuditLog"("actorAccountId", "createdAt");
CREATE INDEX "AuditLog_action_createdAt_idx"                 ON "AuditLog"("action", "createdAt");
CREATE INDEX "AuditLog_targetType_targetId_createdAt_idx"    ON "AuditLog"("targetType", "targetId", "createdAt");
CREATE INDEX "AuditLog_outcome_createdAt_idx"                ON "AuditLog"("outcome", "createdAt");

ALTER TABLE "AuditLog"
    ADD CONSTRAINT "AuditLog_actorAccountId_fkey"
    FOREIGN KEY ("actorAccountId") REFERENCES "UserAccount"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;

-- ─── System Roles (idempotent, safe on fresh DB) ─────────────────────────────
-- Creates the two protected system roles.
-- bootstrap-admin.mjs seeds RCX00000 afterwards and marks its role SYSTEM_ADMIN.

INSERT INTO "Role" ("id", "name", "description", "systemKey", "createdAt", "updatedAt")
VALUES
  (gen_random_uuid(), 'System Administrator', 'Protected system role reserved exclusively for RCX00000.', 'SYSTEM_ADMIN', NOW(), NOW()),
  (gen_random_uuid(), 'Default — No Permissions', 'Protected fallback role for ordinary accounts without other roles.', 'DEFAULT', NOW(), NOW())
ON CONFLICT ("systemKey") DO NOTHING;

-- ─── CRM: Lead Module ────────────────────────────────────────────────────────

CREATE TABLE "LeadSource" (
    "id"                  UUID                  NOT NULL,
    "code"                VARCHAR(100)          NOT NULL,
    "name"                VARCHAR(200)          NOT NULL,
    "type"                "LeadSourceType"      NOT NULL,
    "platform"            "LeadSourcePlatform"  NOT NULL DEFAULT 'MANUAL',
    "externalId"          VARCHAR(255),
    "description"         TEXT,
    "status"              "LeadSourceStatus"    NOT NULL DEFAULT 'ACTIVE',
    "startsAt"            TIMESTAMP(3),
    "endsAt"              TIMESTAMP(3),
    "createdAt"           TIMESTAMP(3)          NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdByAccountId"  UUID,
    "updatedAt"           TIMESTAMP(3)          NOT NULL,
    "updatedByAccountId"  UUID,
    "deletedAt"           TIMESTAMP(3),
    "deletedByAccountId"  UUID,

    CONSTRAINT "LeadSource_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "LeadSource_code_key"                ON "LeadSource"("code");
CREATE INDEX        "LeadSource_type_status_idx"         ON "LeadSource"("type", "status");
CREATE INDEX        "LeadSource_name_idx"                ON "LeadSource"("name");
CREATE UNIQUE INDEX "LeadSource_platform_externalId_key" ON "LeadSource"("platform", "externalId");

CREATE TABLE "Lead" (
    "id"                   UUID          NOT NULL,
    "sourceId"             UUID,
    "status"               "LeadStatus"  NOT NULL DEFAULT 'NEW',
    "name"                 VARCHAR(200)  NOT NULL,
    "phone"                VARCHAR(40),
    "email"                VARCHAR(254),
    "city"                 VARCHAR(120),
    "state"                VARCHAR(120),
    "address"              TEXT,
    "eventType"            VARCHAR(120),
    "eventTiming"          VARCHAR(255),
    "eventDate"            DATE,
    "eventDurationDays"    INTEGER,
    "budgetMin"            DECIMAL(14,2),
    "budgetMax"            DECIMAL(14,2),
    "buildingSize"         VARCHAR(120),
    "buildingLocation"     TEXT,
    "area"                 DECIMAL(14,2),
    "areaUnit"             VARCHAR(30),
    "summaryNote"          TEXT,
    "profileSentAt"        TIMESTAMP(3),
    "siteVisitAt"          TIMESTAMP(3),
    "siteVisitByAccountId" UUID,
    "createdAt"            TIMESTAMP(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdByAccountId"   UUID,
    "updatedAt"            TIMESTAMP(3)  NOT NULL,
    "updatedByAccountId"   UUID,
    "deletedAt"            TIMESTAMP(3),
    "deletedByAccountId"   UUID,

    CONSTRAINT "Lead_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Lead_sourceId_status_createdAt_idx" ON "Lead"("sourceId", "status", "createdAt");
CREATE INDEX "Lead_status_updatedAt_idx"           ON "Lead"("status", "updatedAt");
CREATE INDEX "Lead_phone_idx"                      ON "Lead"("phone");
CREATE INDEX "Lead_email_idx"                      ON "Lead"("email");
CREATE INDEX "Lead_city_eventDate_idx"             ON "Lead"("city", "eventDate");
CREATE INDEX "Lead_deletedAt_idx"                  ON "Lead"("deletedAt");

CREATE TABLE "LeadSubmission" (
    "id"                  UUID          NOT NULL,
    "leadId"              UUID          NOT NULL,
    "sourceId"            UUID,
    "provider"            VARCHAR(80)   NOT NULL,
    "externalLeadId"      VARCHAR(255),
    "submittedAt"         TIMESTAMP(3),
    "receivedAt"          TIMESTAMP(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "rawPayload"          JSONB         NOT NULL,
    "submittedName"       VARCHAR(200),
    "submittedPhone"      VARCHAR(40),
    "submittedEmail"      VARCHAR(254),
    "createdAt"           TIMESTAMP(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "receivedByAccountId" UUID,

    CONSTRAINT "LeadSubmission_pkey" PRIMARY KEY ("id")
);

CREATE INDEX        "LeadSubmission_leadId_receivedAt_idx"        ON "LeadSubmission"("leadId", "receivedAt");
CREATE INDEX        "LeadSubmission_sourceId_submittedAt_idx"     ON "LeadSubmission"("sourceId", "submittedAt");
CREATE UNIQUE INDEX "LeadSubmission_provider_externalLeadId_key"  ON "LeadSubmission"("provider", "externalLeadId");

CREATE TABLE "LeadActivity" (
    "id"                 UUID               NOT NULL,
    "leadId"             UUID               NOT NULL,
    "type"               "LeadActivityType" NOT NULL,
    "occurredAt"         TIMESTAMP(3)       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "note"               TEXT,
    "previousStatus"     "LeadStatus",
    "newStatus"          "LeadStatus",
    "metadata"           JSONB,
    "createdAt"          TIMESTAMP(3)       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdByAccountId" UUID,

    CONSTRAINT "LeadActivity_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "LeadActivity_leadId_occurredAt_idx"           ON "LeadActivity"("leadId", "occurredAt");
CREATE INDEX "LeadActivity_type_occurredAt_idx"             ON "LeadActivity"("type", "occurredAt");
CREATE INDEX "LeadActivity_createdByAccountId_occurredAt_idx" ON "LeadActivity"("createdByAccountId", "occurredAt");

CREATE TABLE "LeadManagement" (
    "id"                  UUID         NOT NULL,
    "leadId"              UUID         NOT NULL,
    "assignedToAccountId" UUID,
    "managementNote"      TEXT,
    "createdAt"           TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdByAccountId"  UUID,
    "updatedAt"           TIMESTAMP(3) NOT NULL,
    "updatedByAccountId"  UUID,

    CONSTRAINT "LeadManagement_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "LeadManagement_leadId_key"               ON "LeadManagement"("leadId");
CREATE INDEX        "LeadManagement_assignedToAccountId_idx"  ON "LeadManagement"("assignedToAccountId");

CREATE TABLE "Contact" (
    "id"                  UUID          NOT NULL,
    "name"                VARCHAR(200)  NOT NULL,
    "phone"               VARCHAR(40),
    "phoneNormalized"     VARCHAR(40),
    "email"               VARCHAR(254),
    "emailNormalized"     VARCHAR(254),
    "city"                VARCHAR(120),
    "state"               VARCHAR(120),
    "address"             TEXT,
    "createdAt"           TIMESTAMP(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdByAccountId"  UUID,
    "updatedAt"           TIMESTAMP(3)  NOT NULL,
    "updatedByAccountId"  UUID,
    "deletedAt"           TIMESTAMP(3),
    "deletedByAccountId"  UUID,

    CONSTRAINT "Contact_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Contact_phoneNormalized_idx" ON "Contact"("phoneNormalized");
CREATE INDEX "Contact_emailNormalized_idx" ON "Contact"("emailNormalized");
CREATE INDEX "Contact_name_idx"            ON "Contact"("name");
CREATE INDEX "Contact_deletedAt_idx"       ON "Contact"("deletedAt");

CREATE TABLE "LeadContact" (
    "id"                 UUID               NOT NULL,
    "leadId"             UUID               NOT NULL,
    "contactId"          UUID               NOT NULL,
    "role"               "LeadContactRole"  NOT NULL DEFAULT 'OTHER',
    "isPrimary"          BOOLEAN            NOT NULL DEFAULT false,
    "createdAt"          TIMESTAMP(3)       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdByAccountId" UUID,

    CONSTRAINT "LeadContact_pkey" PRIMARY KEY ("id")
);

CREATE INDEX        "LeadContact_contactId_idx"          ON "LeadContact"("contactId");
CREATE INDEX        "LeadContact_leadId_isPrimary_idx"   ON "LeadContact"("leadId", "isPrimary");
CREATE UNIQUE INDEX "LeadContact_leadId_contactId_key"   ON "LeadContact"("leadId", "contactId");
CREATE UNIQUE INDEX "LeadContact_leadId_primary_unique"  ON "LeadContact"("leadId") WHERE ("isPrimary" = true);

CREATE TABLE "LeadFile" (
    "id"                  UUID         NOT NULL,
    "leadId"              UUID         NOT NULL,
    "category"            VARCHAR(80)  NOT NULL,
    "storageKey"          VARCHAR(500) NOT NULL,
    "originalName"        VARCHAR(255) NOT NULL,
    "mimeType"            VARCHAR(120) NOT NULL,
    "sizeBytes"           BIGINT       NOT NULL,
    "uploadedByAccountId" UUID,
    "createdAt"           TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt"           TIMESTAMP(3) NOT NULL,
    "updatedByAccountId"  UUID,
    "deletedAt"           TIMESTAMP(3),
    "deletedByAccountId"  UUID,

    CONSTRAINT "LeadFile_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "LeadFile_storageKey_key"                    ON "LeadFile"("storageKey");
CREATE INDEX        "LeadFile_leadId_category_deletedAt_idx"     ON "LeadFile"("leadId", "category", "deletedAt");
CREATE INDEX        "LeadFile_createdAt_idx"                     ON "LeadFile"("createdAt");

CREATE TABLE "LeadFollowUp" (
    "id"                   UUID                  NOT NULL,
    "leadId"               UUID                  NOT NULL,
    "assignedToAccountId"  UUID,
    "dueAt"                TIMESTAMP(3),
    "status"               "LeadFollowUpStatus"  NOT NULL DEFAULT 'PENDING',
    "note"                 TEXT,
    "outcome"              VARCHAR(120),
    "completedAt"          TIMESTAMP(3),
    "completedByAccountId" UUID,
    "createdAt"            TIMESTAMP(3)          NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdByAccountId"   UUID,
    "updatedAt"            TIMESTAMP(3)          NOT NULL,
    "updatedByAccountId"   UUID,

    CONSTRAINT "LeadFollowUp_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "LeadFollowUp_status_dueAt_idx"                       ON "LeadFollowUp"("status", "dueAt");
CREATE INDEX "LeadFollowUp_assignedToAccountId_status_dueAt_idx"   ON "LeadFollowUp"("assignedToAccountId", "status", "dueAt");
CREATE INDEX "LeadFollowUp_leadId_status_dueAt_idx"                ON "LeadFollowUp"("leadId", "status", "dueAt");

CREATE TABLE "LeadMeeting" (
    "id"                 UUID                 NOT NULL,
    "leadId"             UUID                 NOT NULL,
    "title"              VARCHAR(200)         NOT NULL,
    "description"        TEXT,
    "startsAt"           TIMESTAMP(3)         NOT NULL,
    "endsAt"             TIMESTAMP(3)         NOT NULL,
    "location"           TEXT,
    "meetingUrl"         TEXT,
    "status"             "LeadMeetingStatus"  NOT NULL DEFAULT 'SCHEDULED',
    "organizerAccountId" UUID,
    "createdAt"          TIMESTAMP(3)         NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdByAccountId" UUID,
    "updatedAt"          TIMESTAMP(3)         NOT NULL,
    "updatedByAccountId" UUID,

    CONSTRAINT "LeadMeeting_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "LeadMeeting_leadId_startsAt_idx"  ON "LeadMeeting"("leadId", "startsAt");
CREATE INDEX "LeadMeeting_startsAt_status_idx"  ON "LeadMeeting"("startsAt", "status");

CREATE TABLE "LeadMeetingAttendee" (
    "id"                UUID                      NOT NULL,
    "meetingId"         UUID                      NOT NULL,
    "accountId"         UUID                      NOT NULL,
    "invitationStatus"  "MeetingInvitationStatus" NOT NULL DEFAULT 'INVITED',
    "invitedAt"         TIMESTAMP(3)              NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "respondedAt"       TIMESTAMP(3),
    "invitedByAccountId" UUID,

    CONSTRAINT "LeadMeetingAttendee_pkey" PRIMARY KEY ("id")
);

CREATE INDEX        "LeadMeetingAttendee_accountId_invitationStatus_idx" ON "LeadMeetingAttendee"("accountId", "invitationStatus");
CREATE UNIQUE INDEX "LeadMeetingAttendee_meetingId_accountId_key"         ON "LeadMeetingAttendee"("meetingId", "accountId");

-- ─── CRM Foreign Keys ────────────────────────────────────────────────────────

ALTER TABLE "LeadSource" ADD CONSTRAINT "LeadSource_createdByAccountId_fkey" FOREIGN KEY ("createdByAccountId") REFERENCES "UserAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "LeadSource" ADD CONSTRAINT "LeadSource_updatedByAccountId_fkey" FOREIGN KEY ("updatedByAccountId") REFERENCES "UserAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Lead" ADD CONSTRAINT "Lead_sourceId_fkey"            FOREIGN KEY ("sourceId")             REFERENCES "LeadSource"("id")    ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_createdByAccountId_fkey"  FOREIGN KEY ("createdByAccountId")   REFERENCES "UserAccount"("id")   ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_updatedByAccountId_fkey"  FOREIGN KEY ("updatedByAccountId")   REFERENCES "UserAccount"("id")   ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_deletedByAccountId_fkey"  FOREIGN KEY ("deletedByAccountId")   REFERENCES "UserAccount"("id")   ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "LeadSubmission" ADD CONSTRAINT "LeadSubmission_leadId_fkey"             FOREIGN KEY ("leadId")             REFERENCES "Lead"("id")        ON DELETE RESTRICT  ON UPDATE CASCADE;
ALTER TABLE "LeadSubmission" ADD CONSTRAINT "LeadSubmission_sourceId_fkey"           FOREIGN KEY ("sourceId")           REFERENCES "LeadSource"("id")  ON DELETE SET NULL  ON UPDATE CASCADE;
ALTER TABLE "LeadSubmission" ADD CONSTRAINT "LeadSubmission_receivedByAccountId_fkey" FOREIGN KEY ("receivedByAccountId") REFERENCES "UserAccount"("id") ON DELETE SET NULL  ON UPDATE CASCADE;

ALTER TABLE "LeadActivity" ADD CONSTRAINT "LeadActivity_leadId_fkey"            FOREIGN KEY ("leadId")           REFERENCES "Lead"("id")       ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LeadActivity" ADD CONSTRAINT "LeadActivity_createdByAccountId_fkey" FOREIGN KEY ("createdByAccountId") REFERENCES "UserAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "LeadManagement" ADD CONSTRAINT "LeadManagement_leadId_fkey"             FOREIGN KEY ("leadId")             REFERENCES "Lead"("id")       ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LeadManagement" ADD CONSTRAINT "LeadManagement_assignedToAccountId_fkey" FOREIGN KEY ("assignedToAccountId") REFERENCES "UserAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "LeadManagement" ADD CONSTRAINT "LeadManagement_createdByAccountId_fkey" FOREIGN KEY ("createdByAccountId") REFERENCES "UserAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "LeadManagement" ADD CONSTRAINT "LeadManagement_updatedByAccountId_fkey" FOREIGN KEY ("updatedByAccountId") REFERENCES "UserAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Contact" ADD CONSTRAINT "Contact_createdByAccountId_fkey" FOREIGN KEY ("createdByAccountId") REFERENCES "UserAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Contact" ADD CONSTRAINT "Contact_updatedByAccountId_fkey" FOREIGN KEY ("updatedByAccountId") REFERENCES "UserAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "LeadContact" ADD CONSTRAINT "LeadContact_leadId_fkey"            FOREIGN KEY ("leadId")    REFERENCES "Lead"("id")    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LeadContact" ADD CONSTRAINT "LeadContact_contactId_fkey"         FOREIGN KEY ("contactId") REFERENCES "Contact"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LeadContact" ADD CONSTRAINT "LeadContact_createdByAccountId_fkey" FOREIGN KEY ("createdByAccountId") REFERENCES "UserAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "LeadFile" ADD CONSTRAINT "LeadFile_leadId_fkey"             FOREIGN KEY ("leadId")             REFERENCES "Lead"("id")       ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LeadFile" ADD CONSTRAINT "LeadFile_uploadedByAccountId_fkey" FOREIGN KEY ("uploadedByAccountId") REFERENCES "UserAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "LeadFile" ADD CONSTRAINT "LeadFile_deletedByAccountId_fkey"  FOREIGN KEY ("deletedByAccountId")  REFERENCES "UserAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "LeadFollowUp" ADD CONSTRAINT "LeadFollowUp_leadId_fkey"             FOREIGN KEY ("leadId")             REFERENCES "Lead"("id")       ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LeadFollowUp" ADD CONSTRAINT "LeadFollowUp_assignedToAccountId_fkey" FOREIGN KEY ("assignedToAccountId") REFERENCES "UserAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "LeadFollowUp" ADD CONSTRAINT "LeadFollowUp_createdByAccountId_fkey"  FOREIGN KEY ("createdByAccountId")  REFERENCES "UserAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "LeadFollowUp" ADD CONSTRAINT "LeadFollowUp_updatedByAccountId_fkey"  FOREIGN KEY ("updatedByAccountId")  REFERENCES "UserAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "LeadFollowUp" ADD CONSTRAINT "LeadFollowUp_completedByAccountId_fkey" FOREIGN KEY ("completedByAccountId") REFERENCES "UserAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "LeadMeeting" ADD CONSTRAINT "LeadMeeting_leadId_fkey"            FOREIGN KEY ("leadId")            REFERENCES "Lead"("id")       ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LeadMeeting" ADD CONSTRAINT "LeadMeeting_organizerAccountId_fkey" FOREIGN KEY ("organizerAccountId") REFERENCES "UserAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "LeadMeetingAttendee" ADD CONSTRAINT "LeadMeetingAttendee_meetingId_fkey"         FOREIGN KEY ("meetingId") REFERENCES "LeadMeeting"("id")  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LeadMeetingAttendee" ADD CONSTRAINT "LeadMeetingAttendee_accountId_fkey"         FOREIGN KEY ("accountId") REFERENCES "UserAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LeadMeetingAttendee" ADD CONSTRAINT "LeadMeetingAttendee_invitedByAccountId_fkey" FOREIGN KEY ("invitedByAccountId") REFERENCES "UserAccount"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ─── Seed Permissions ────────────────────────────────────────────────────────

INSERT INTO "Permission" ("id", "key", "description") VALUES
  (gen_random_uuid(), 'employee.read',             'View employee records'),
  (gen_random_uuid(), 'employee.create',           'Create employee records'),
  (gen_random_uuid(), 'employee.update',           'Edit employee records'),
  (gen_random_uuid(), 'employee.archive',          'Archive employee records'),
  (gen_random_uuid(), 'employee.restore',          'Restore employee records'),
  (gen_random_uuid(), 'employee.sensitive.read',   'View sensitive employee fields'),
  (gen_random_uuid(), 'employee.files.read',       'View employee files'),
  (gen_random_uuid(), 'employee.files.upload',     'Upload employee files'),
  (gen_random_uuid(), 'employee.files.archive',    'Archive employee files'),
  (gen_random_uuid(), 'account.manage',            'Provision and manage login accounts'),
  (gen_random_uuid(), 'role.manage',               'Manage roles and permissions'),
  (gen_random_uuid(), 'auth.sessions.revoke',      'Revoke user sessions'),
  (gen_random_uuid(), 'audit.read',                'View security audit logs'),
  (gen_random_uuid(), 'leads.read',                'View lead records and summaries'),
  (gen_random_uuid(), 'leads.create',              'Create new leads and submit lead entries'),
  (gen_random_uuid(), 'leads.update',              'Edit lead business information'),
  (gen_random_uuid(), 'leads.archive',             'Archive lead records'),
  (gen_random_uuid(), 'leads.restore',             'Restore archived lead records'),
  (gen_random_uuid(), 'leads.assign',              'Assign or reassign leads to team members'),
  (gen_random_uuid(), 'leads.manage',              'Update lead management settings and internal notes'),
  (gen_random_uuid(), 'leads.files.read',          'Download and view lead files and documents'),
  (gen_random_uuid(), 'leads.files.upload',        'Upload files, photos, and quotations to leads'),
  (gen_random_uuid(), 'leads.files.archive',       'Archive lead files'),
  (gen_random_uuid(), 'leads.activities.read',     'View chronological lead sales activity stream'),
  (gen_random_uuid(), 'leads.sources.manage',      'Create, edit, and manage lead sources and campaigns'),
  (gen_random_uuid(), 'leads.contacts.manage',     'Manage contacts and link contacts to leads'),
  (gen_random_uuid(), 'leads.followups.manage',    'Create, reschedule, complete, and cancel follow-ups'),
  (gen_random_uuid(), 'leads.meetings.manage',     'Schedule, update, and manage lead meetings and attendees')
ON CONFLICT ("key") DO NOTHING;
