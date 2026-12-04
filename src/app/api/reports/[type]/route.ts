import { startOfDay } from "date-fns";
import {
  CustomerModel,
  InvoiceModel,
  ProductModel,
  TransactionModel,
} from "@/models";
import {
  apiError,
  apiOk,
  ApiHttpError,
  requireAuthContext,
} from "@/lib/auth/context";
import {
  buildCategoryBreakdown,
  buildTrendSeries,
  calculateClosingCash,
  calculatePeriodTotals,
  resolveDateWindow,
  type DateRangePreset,
} from "@/services/financial-calculation.service";
import { evaluateProductPricing } from "@/services/pricing-recommendation.service";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ type: string }> }
) {
  try {
    const { business } = await requireAuthContext();
    const { type } = await params;
    const { searchParams } = new URL(request.url);
    const preset = (searchParams.get("range") || "this_month") as DateRangePreset;
    const customStart = searchParams.get("startDate");
    const customEnd = searchParams.get("endDate");
    const window = resolveDateWindow(preset, customStart, customEnd);

    const [transactions, invoices, customers, products] = await Promise.all([
      TransactionModel.find({ businessId: business!._id }).sort({ date: -1 }).lean(),
      InvoiceModel.find({ businessId: business!._id }).sort({ dueDate: 1 }).lean(),
      CustomerModel.find({ businessId: business!._id }).lean(),
      ProductModel.find({ businessId: business!._id, isActive: true }).lean(),
    ]);

    const currentTx = transactions.filter((t) => {
      const d = new Date(t.date);
      return d >= window.start && d <= window.end;
    });
    const prevTx = transactions.filter((t) => {
      const d = new Date(t.date);
      return d >= window.prevStart && d <= window.prevEnd;
    });

    const currentTotals = calculatePeriodTotals(currentTx);
    const prevTotals = calculatePeriodTotals(prevTx);

    switch (type) {
      case "profit-loss": {
        return apiOk({
          reportType: "profit-loss",
          title: "Profit & Loss Statement",
          businessName: business!.name,
          currency: business!.currency,
          window,
          current: currentTotals,
          previous: prevTotals,
          revenueCategories: buildCategoryBreakdown(currentTx, "income"),
          expenseCategories: buildCategoryBreakdown(currentTx, "expense"),
        });
      }

      case "cash-flow": {
        const opening = calculateClosingCash(
          business!.initialCashMinor,
          transactions,
          new Date(window.start.getTime() - 1)
        );
        const closing = calculateClosingCash(
          business!.initialCashMinor,
          transactions,
          window.end
        );
        return apiOk({
          reportType: "cash-flow",
          title: "Cash Flow Statement",
          businessName: business!.name,
          currency: business!.currency,
          window,
          openingCashMinor: opening.closingCashMinor,
          cashInflowsMinor: currentTotals.cashInflowsMinor,
          cashOutflowsMinor: currentTotals.cashOutflowsMinor,
          netCashFlowMinor: currentTotals.netCashFlowMinor,
          closingCashMinor: closing.closingCashMinor,
          previousNetCashFlowMinor: prevTotals.netCashFlowMinor,
          monthlySeries: buildTrendSeries(currentTx, "monthly"),
        });
      }

      case "expenses": {
        return apiOk({
          reportType: "expenses",
          title: "Expense Report",
          businessName: business!.name,
          currency: business!.currency,
          window,
          totalExpensesMinor: currentTotals.totalExpensesMinor,
          previousExpensesMinor: prevTotals.totalExpensesMinor,
          categories: buildCategoryBreakdown(currentTx, "expense"),
          items: currentTx
            .filter((t) => t.type === "expense")
            .map((t) => ({
              id: t._id.toString(),
              date: new Date(t.date).toISOString(),
              category: t.category,
              description: t.description,
              paymentMethod: t.paymentMethod,
              amountMinor: t.amountMinor,
            })),
        });
      }

      case "revenue": {
        return apiOk({
          reportType: "revenue",
          title: "Revenue Report",
          businessName: business!.name,
          currency: business!.currency,
          window,
          totalRevenueMinor: currentTotals.totalRevenueMinor,
          previousRevenueMinor: prevTotals.totalRevenueMinor,
          categories: buildCategoryBreakdown(currentTx, "income"),
          items: currentTx
            .filter((t) => t.type === "income" || t.type === "refund")
            .map((t) => ({
              id: t._id.toString(),
              date: new Date(t.date).toISOString(),
              type: t.type,
              category: t.category,
              description: t.description,
              paymentMethod: t.paymentMethod,
              amountMinor: t.amountMinor,
            })),
        });
      }

      case "receivables": {
        const customerMap = new Map(
          customers.map((c) => [c._id.toString(), c.name])
        );
        const today = startOfDay(new Date());
        const openInvoices = invoices
          .filter((i) => i.status !== "cancelled" && i.status !== "draft")
          .map((i) => {
            const outstandingMinor = Math.max(0, i.totalMinor - i.paidMinor);
            const isOverdue =
              outstandingMinor > 0 &&
              (i.status === "overdue" || new Date(i.dueDate) < today);
            return {
              id: i._id.toString(),
              invoiceNumber: i.invoiceNumber,
              customerName: customerMap.get(i.customerId.toString()) || "Customer",
              issueDate: new Date(i.issueDate).toISOString(),
              dueDate: new Date(i.dueDate).toISOString(),
              status: isOverdue ? "overdue" : i.status,
              totalMinor: i.totalMinor,
              paidMinor: i.paidMinor,
              outstandingMinor,
            };
          });

        return apiOk({
          reportType: "receivables",
          title: "Accounts Receivable Aging Report",
          businessName: business!.name,
          currency: business!.currency,
          window,
          totalReceivablesMinor: openInvoices.reduce(
            (s, i) => s + i.outstandingMinor,
            0
          ),
          overdueReceivablesMinor: openInvoices
            .filter((i) => i.status === "overdue")
            .reduce((s, i) => s + i.outstandingMinor, 0),
          invoices: openInvoices,
        });
      }

      case "product-profitability": {
        const evaluated = products.map((p) =>
          evaluateProductPricing({
            _id: p._id.toString(),
            name: p.name,
            sku: p.sku,
            category: p.category,
            sellingPriceMinor: p.sellingPriceMinor,
            unitCostMinor: p.unitCostMinor,
            variableCostMinor: p.variableCostMinor,
            fixedCostAllocationMinor: p.fixedCostAllocationMinor,
            estimatedMonthlyUnits: p.estimatedMonthlyUnits,
          })
        );
        return apiOk({
          reportType: "product-profitability",
          title: "Product Profitability Report",
          businessName: business!.name,
          currency: business!.currency,
          window,
          products: evaluated,
        });
      }

      default:
        throw new ApiHttpError(404, "NOT_FOUND", "Unknown report type");
    }
  } catch (err) {
    return apiError(err);
  }
}
