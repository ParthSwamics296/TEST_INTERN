-- Ensure protected Default (No Permissions) fallback role never carries any permissions
DELETE FROM "RolePermission"
WHERE "roleId" IN (
  SELECT "id" FROM "Role"
  WHERE "systemKey" = 'DEFAULT'
     OR "name" ILIKE '%Default%No%Permissions%'
);
