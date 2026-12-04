"use client";

import * as React from "react";
import { Download, FileSpreadsheet, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ErrorState, PageLoadingSkeleton } from "@/components/ui/states";
import { apiFetch } from "@/lib/utils/api-client";
import { downloadCsv, exportReportPdf } from "@/lib/export/export-utils";
import { formatMoney, minorToMajor } from "@/lib/utils/money";
import { useAppSession } from "@/hooks/use-session";

type ReportSlug =
  | "profit-loss"
  | "cash-flow"
  | "expenses"
  | "revenue"
  | "receivables"
  | "product-profitability";

const REPORT_TABS: Array<{ id: ReportSlug; label: string }> = [
  { id: "profit-loss", label: "Profit & Loss" },
  { id: "cash-flow", label: "Cash Flow" },
  { id: "expenses", label: "Expense Report" },
  { id: "revenue", label: "Revenue Report" },
  { id: "receivables", label: "Receivables" },
  { id: "product-profitability", label: "Product Profitability" },
];

export default function ReportsPage() {
  const { dateRange, customStart, customEnd } = useAppSession();
  const [reportType, setReportType] = React.useState<ReportSlug>("profit-loss");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [report, setReport] = React.useState<any>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState("");

  const loadReport = React.useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const qs = new URLSearchParams({ range: dateRange });
      if (dateRange === "custom" && customStart && customEnd) {
        qs.set("startDate", customStart);
        qs.set("endDate", customEnd);
      }
      const res = await apiFetch(
        `/api/reports/${reportType}?${qs.toString()}`
      );
      setReport(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate report");
    } finally {
      setLoading(false);
    }
  }, [reportType, dateRange, customStart, customEnd]);

  React.useEffect(() => {
    const t = setTimeout(() => {
      void loadReport();
    }, 0);
    return () => clearTimeout(t);
  }, [loadReport]);

  const currency = report?.currency || "INR";

  const handleExportCsv = () => {
    if (!report) return;
    if (reportType === "profit-loss") {
      downloadCsv(
        "profit-and-loss.csv",
        ["Metric", "Current Period", "Previous Period"],
        [
          ["Total Revenue", minorToMajor(report.current.totalRevenueMinor), minorToMajor(report.previous.totalRevenueMinor)],
          ["COGS", minorToMajor(report.current.cogsMinor), minorToMajor(report.previous.cogsMinor)],
          ["Gross Profit", minorToMajor(report.current.grossProfitMinor), minorToMajor(report.previous.grossProfitMinor)],
          ["Total Expenses", minorToMajor(report.current.totalExpensesMinor), minorToMajor(report.previous.totalExpensesMinor)],
          ["Net Profit", minorToMajor(report.current.netProfitMinor), minorToMajor(report.previous.netProfitMinor)],
        ]
      );
    } else if (reportType === "cash-flow") {
      downloadCsv(
        "cash-flow-statement.csv",
        ["Line Item", "Amount"],
        [
          ["Opening Cash", minorToMajor(report.openingCashMinor)],
          ["Cash Inflows", minorToMajor(report.cashInflowsMinor)],
          ["Cash Outflows", minorToMajor(report.cashOutflowsMinor)],
          ["Net Cash Flow", minorToMajor(report.netCashFlowMinor)],
          ["Closing Cash", minorToMajor(report.closingCashMinor)],
        ]
      );
    } else if (reportType === "expenses" || reportType === "revenue") {
      downloadCsv(
        `${reportType}-report.csv`,
        ["Date", "Category", "Description", "Amount"],
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (report.items || []).map((i: any) => [
          i.date.slice(0, 10),
          i.category,
          i.description,
          minorToMajor(i.amountMinor),
        ])
      );
    } else if (reportType === "receivables") {
      downloadCsv(
        "receivables-report.csv",
        ["Invoice #", "Customer", "Due Date", "Status", "Total", "Paid", "Outstanding"],
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (report.invoices || []).map((i: any) => [
          i.invoiceNumber,
          i.customerName,
          i.dueDate.slice(0, 10),
          i.status,
          minorToMajor(i.totalMinor),
          minorToMajor(i.paidMinor),
          minorToMajor(i.outstandingMinor),
        ])
      );
    } else if (reportType === "product-profitability") {
      downloadCsv(
        "product-profitability.csv",
        ["Product", "SKU", "Selling Price", "Variable Cost", "Gross Margin %", "Est. Monthly Profit"],
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (report.products || []).map((p: any) => [
          p.name,
          p.sku,
          minorToMajor(p.sellingPriceMinor),
          minorToMajor(p.totalVariableCostPerUnitMinor),
          p.grossMarginPct,
          minorToMajor(p.estimatedMonthlyProfitMinor),
        ])
      );
    }
  };

  const handleExportPdf = () => {
    if (!report) return;
    const lines: Array<{ label: string; value: string }> = [];

    if (reportType === "profit-loss") {
      lines.push(
        { label: "Total Revenue", value: formatMoney(report.current.totalRevenueMinor, currency) },
        { label: "Cost of Goods Sold", value: formatMoney(report.current.cogsMinor, currency) },
        { label: "Gross Profit", value: formatMoney(report.current.grossProfitMinor, currency) },
        { label: "Total Operating Expenses", value: formatMoney(report.current.totalExpensesMinor, currency) },
        { label: "Net Profit", value: formatMoney(report.current.netProfitMinor, currency) },
        { label: "Profit Margin", value: `${report.current.profitMarginPct}%` }
      );
    } else if (reportType === "cash-flow") {
      lines.push(
        { label: "Opening Cash Balance", value: formatMoney(report.openingCashMinor, currency) },
        { label: "Total Cash Inflows", value: formatMoney(report.cashInflowsMinor, currency) },
        { label: "Total Cash Outflows", value: formatMoney(report.cashOutflowsMinor, currency) },
        { label: "Net Cash Flow", value: formatMoney(report.netCashFlowMinor, currency) },
        { label: "Closing Cash Balance", value: formatMoney(report.closingCashMinor, currency) }
      );
    } else if (reportType === "receivables") {
      lines.push(
        { label: "Total Open Receivables", value: formatMoney(report.totalReceivablesMinor, currency) },
        { label: "Overdue Receivables", value: formatMoney(report.overdueReceivablesMinor, currency) }
      );
      for (const inv of report.invoices || []) {
        lines.push({
          label: `${inv.invoiceNumber} (${inv.customerName})`,
          value: formatMoney(inv.outstandingMinor, currency),
        });
      }
    } else if (reportType === "product-profitability") {
      for (const p of report.products || []) {
        lines.push({
          label: `${p.name} (${p.grossMarginPct}% margin)`,
          value: formatMoney(p.estimatedMonthlyProfitMinor, currency),
        });
      }
    } else {
      for (const c of report.categories || []) {
        lines.push({
          label: `${c.category} (${c.sharePct}%)`,
          value: formatMoney(c.amountMinor, currency),
        });
      }
    }

    exportReportPdf({
      title: report.title,
      businessName: report.businessName,
      periodLabel: report.window?.label || dateRange,
      lines,
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">Financial Reports</h2>
          <p className="text-sm text-secondary-text">
            Consistent, auditable financial statements with comparison periods and
            CSV/PDF exports.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleExportCsv} disabled={!report}>
            <FileSpreadsheet className="h-4 w-4" />
            Export CSV
          </Button>
          <Button size="sm" onClick={handleExportPdf} disabled={!report}>
            <Download className="h-4 w-4" />
            Export PDF
          </Button>
        </div>
      </div>

      <Tabs
        value={reportType}
        onValueChange={(v) => setReportType(v as ReportSlug)}
      >
        <TabsList className="flex flex-wrap h-auto gap-1 p-1">
          {REPORT_TABS.map((t) => (
            <TabsTrigger key={t.id} value={t.id} className="text-xs">
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {loading ? (
        <PageLoadingSkeleton rows={5} />
      ) : error ? (
        <ErrorState message={error} onRetry={loadReport} />
      ) : !report ? null : (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-primary-text" />
              {report.title}
            </CardTitle>
            <CardDescription>
              {report.businessName} • Period: {report.window?.label}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {reportType === "profit-loss" && (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-xs text-secondary-text">
                      <th className="py-2">Line Item</th>
                      <th className="py-2 text-right">Current Period</th>
                      <th className="py-2 text-right">Comparison Period</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {[
                      ["Gross Revenue", report.current.grossRevenueMinor, report.previous.grossRevenueMinor],
                      ["Less: Refunds", -report.current.refundsMinor, -report.previous.refundsMinor],
                      ["Net Revenue", report.current.totalRevenueMinor, report.previous.totalRevenueMinor],
                      ["Cost of Goods Sold", report.current.cogsMinor, report.previous.cogsMinor],
                      ["Gross Profit", report.current.grossProfitMinor, report.previous.grossProfitMinor],
                      ["Total Expenses", report.current.totalExpensesMinor, report.previous.totalExpensesMinor],
                      ["Net Profit", report.current.netProfitMinor, report.previous.netProfitMinor],
                    ].map(([label, cur, prev]) => (
                      <tr key={String(label)}>
                        <td className="py-2.5 font-medium">{label}</td>
                        <td className="py-2.5 text-right font-semibold tabular-nums">
                          {formatMoney(Number(cur), currency)}
                        </td>
                        <td className="py-2.5 text-right text-secondary-text tabular-nums">
                          {formatMoney(Number(prev), currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {reportType === "cash-flow" && (
              <div className="space-y-2 max-w-xl text-sm">
                {[
                  ["Opening Cash Balance", report.openingCashMinor],
                  ["Cash Inflows", report.cashInflowsMinor],
                  ["Cash Outflows", -report.cashOutflowsMinor],
                  ["Net Cash Flow", report.netCashFlowMinor],
                  ["Closing Cash Balance", report.closingCashMinor],
                ].map(([label, amt]) => (
                  <div
                    key={String(label)}
                    className="flex justify-between rounded-lg border border-border bg-background px-4 py-2.5"
                  >
                    <span className="font-medium">{label}</span>
                    <span className="font-semibold tabular-nums">
                      {formatMoney(Number(amt), currency)}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {(reportType === "expenses" || reportType === "revenue") && (
              <div className="space-y-3">
                <p className="text-sm font-semibold">
                  Total:{" "}
                  {formatMoney(
                    reportType === "expenses"
                      ? report.totalExpensesMinor
                      : report.totalRevenueMinor,
                    currency
                  )}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                  {(report.categories || []).map((c: any) => (
                    <div
                      key={c.category}
                      className="flex justify-between rounded-lg border border-border bg-background p-3 text-xs"
                    >
                      <span>{c.category}</span>
                      <span className="font-semibold tabular-nums">
                        {formatMoney(c.amountMinor, currency)} ({c.sharePct}%)
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {reportType === "receivables" && (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-xs text-secondary-text">
                      <th className="py-2">Invoice #</th>
                      <th className="py-2">Customer</th>
                      <th className="py-2">Due Date</th>
                      <th className="py-2">Status</th>
                      <th className="py-2 text-right">Outstanding</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                    {(report.invoices || []).map((inv: any) => (
                      <tr key={inv.id}>
                        <td className="py-2.5 font-medium">{inv.invoiceNumber}</td>
                        <td className="py-2.5">{inv.customerName}</td>
                        <td className="py-2.5 text-xs text-secondary-text">
                          {inv.dueDate.slice(0, 10)}
                        </td>
                        <td className="py-2.5 capitalize">{inv.status}</td>
                        <td className="py-2.5 text-right font-semibold tabular-nums">
                          {formatMoney(inv.outstandingMinor, currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {reportType === "product-profitability" && (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-xs text-secondary-text">
                      <th className="py-2">Product</th>
                      <th className="py-2 text-right">Price</th>
                      <th className="py-2 text-right">Var. Cost</th>
                      <th className="py-2 text-right">Margin</th>
                      <th className="py-2 text-right">Est. Monthly Profit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                    {(report.products || []).map((p: any) => (
                      <tr key={p.sku}>
                        <td className="py-2.5 font-medium">{p.name}</td>
                        <td className="py-2.5 text-right tabular-nums">
                          {formatMoney(p.sellingPriceMinor, currency)}
                        </td>
                        <td className="py-2.5 text-right tabular-nums">
                          {formatMoney(p.totalVariableCostPerUnitMinor, currency)}
                        </td>
                        <td className="py-2.5 text-right tabular-nums">
                          {p.grossMarginPct}%
                        </td>
                        <td className="py-2.5 text-right font-semibold tabular-nums">
                          {formatMoney(p.estimatedMonthlyProfitMinor, currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
