"use client";

import AuthGate from "../../auth-gate";
import ExpenseAppView from "@/components/expense-app/expense-app-view";

export default function ExpensesAppPage() {
  return (
    <AuthGate>
      <ExpenseAppView />
    </AuthGate>
  );
}
