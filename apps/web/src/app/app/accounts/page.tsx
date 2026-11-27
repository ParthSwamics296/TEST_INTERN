"use client";

import AuthGate from "../../auth-gate";
import CompanyAccountsAppView from "@/components/company-accounts/company-accounts-app-view";

export default function CompanyAccountsAppPage() {
  return (
    <AuthGate>
      <CompanyAccountsAppView />
    </AuthGate>
  );
}

