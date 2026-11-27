export type AuthenticatedUser = {
  accountId: string;
  loginCode: string;
  displayName: string;
  employeeId: string | null;
  employeeCode: string | null;
  employeeName: string | null;
  employeeRole: string | null;
  isSystemAccount: boolean;
  mustChangePassword: boolean;
  permissions: string[];
  roles: string[];
};
