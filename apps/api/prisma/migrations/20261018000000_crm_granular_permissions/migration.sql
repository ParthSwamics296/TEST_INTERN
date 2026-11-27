-- Seed granular CRM permissions for self-service / sub-level representatives
INSERT INTO "Permission" ("id", "key", "description") VALUES
  (gen_random_uuid(), 'leads.read.own', 'View own assigned leads and unassigned leads pool'),
  (gen_random_uuid(), 'leads.claim', 'Claim / self-assign unassigned leads to oneself'),
  (gen_random_uuid(), 'leads.followups.own', 'Create, reschedule, and complete own follow-ups'),
  (gen_random_uuid(), 'leads.meetings.own', 'Schedule, reschedule, and manage own meetings and attendance')
ON CONFLICT ("key") DO NOTHING;

-- Link new permissions to Administrator role if exists
INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT r."id", p."id"
FROM "Role" r, "Permission" p
WHERE (r."name" ILIKE '%Admin%' OR r."systemKey" = 'ADMIN' OR r."systemKey" = 'SYSTEM_ADMIN')
  AND p."key" IN ('leads.read.own', 'leads.claim', 'leads.followups.own', 'leads.meetings.own')
ON CONFLICT DO NOTHING;

-- Create optional preset role for CRM Sales Representative
INSERT INTO "Role" ("id", "name", "description", "systemKey", "createdAt", "updatedAt")
VALUES
  (gen_random_uuid(), 'CRM Sales Representative', 'Sub-level CRM role: can attend unassigned leads to self, schedule follow-ups and meetings to self, without access to others.', NULL, NOW(), NOW())
ON CONFLICT ("name") DO NOTHING;

-- Assign self-level permissions to CRM Sales Representative role
INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT r."id", p."id"
FROM "Role" r, "Permission" p
WHERE r."name" = 'CRM Sales Representative'
  AND p."key" IN (
    'leads.read.own',
    'leads.create',
    'leads.update',
    'leads.claim',
    'leads.followups.own',
    'leads.meetings.own',
    'leads.files.read',
    'leads.files.upload',
    'leads.activities.read'
  )
ON CONFLICT DO NOTHING;
