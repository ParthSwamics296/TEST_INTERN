"use client";

import AuthGate from "../auth-gate";
import ExpenseAppView from "@/components/expense-app/expense-app-view";

export default function MobileExpenseAppPage() {
  return (
    <AuthGate>
      <ExpenseAppView />
    </AuthGate>
  );
}
