"use client";

import { TransactionLedger } from "@/components/transactions/transaction-ledger";

export default function TransactionsPage() {
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold tracking-tight">
          Financial Transaction Ledger
        </h2>
        <p className="text-sm text-secondary-text">
          Manage income, expenses, transfers, refunds, adjustments, and recurring
          definitions.
        </p>
      </div>
      <TransactionLedger mode="all" />
    </div>
  );
}
