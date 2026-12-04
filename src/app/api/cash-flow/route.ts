import { TransactionModel, RecurringTransactionModel, InvoiceModel, SettingsModel } from "@/models";
import { apiError, apiOk, requireAuthContext } from "@/lib/auth/context";
import {
  buildTrendSeries,
  calculateClosingCash,
  calculatePeriodTotals,
  resolveDateWindow,
  type DateRangePreset,
} from "@/services/financial-calculation.service";
import { generateCashFlowForecast } from "@/services/cash-flow-forecast.service";

export async function GET(request: Request) {
  try {
    const { business } = await requireAuthContext();
    const { searchParams } = new URL(request.url);
    const preset = (searchParams.get("range") || "this_month") as DateRangePreset;
    const customStart = searchParams.get("startDate");
    const customEnd = searchParams.get("endDate");
    const window = resolveDateWindow(preset, customStart, customEnd);

    const [transactions, recurring, invoices, settings] = await Promise.all([
      TransactionModel.find({ businessId: business!._id }).sort({ date: -1 }).lean(),
      RecurringTransactionModel.find({ businessId: business!._id }).lean(),
      InvoiceModel.find({ businessId: business!._id }).lean(),
      SettingsModel.findOne({ businessId: business!._id }).lean(),
    ]);

    const periodTx = transactions.filter((t) => {
      const d = new Date(t.date);
      return d >= window.start && d <= window.end;
    });

    const periodTotals = calculatePeriodTotals(periodTx);
    const openingBeforePeriod = calculateClosingCash(
      business!.initialCashMinor,
      transactions,
      new Date(window.start.getTime() - 1)
    );
    const closingNow = calculateClosingCash(
      business!.initialCashMinor,
      transactions,
      window.end
    );

    const openInvoices = invoices.map((i) => ({
      invoiceNumber: i.invoiceNumber,
      dueDate: i.dueDate,
      outstandingMinor: Math.max(0, i.totalMinor - i.paidMinor),
      status: i.status,
    }));

    const forecast7 = generateCashFlowForecast({
      initialCashMinor: business!.initialCashMinor,
      transactions,
      recurring,
      openInvoices,
      horizonDays: 7,
      lowCashThresholdMinor: settings?.lowCashThresholdMinor,
      currency: business!.currency,
    });

    const forecast30 = generateCashFlowForecast({
      initialCashMinor: business!.initialCashMinor,
      transactions,
      recurring,
      openInvoices,
      horizonDays: 30,
      lowCashThresholdMinor: settings?.lowCashThresholdMinor,
      currency: business!.currency,
    });

    return apiOk({
      currency: business!.currency,
      window,
      summary: {
        openingBalanceMinor: openingBeforePeriod.closingCashMinor,
        cashInflowsMinor: periodTotals.cashInflowsMinor,
        cashOutflowsMinor: periodTotals.cashOutflowsMinor,
        netCashFlowMinor: periodTotals.netCashFlowMinor,
        closingBalanceMinor: closingNow.closingCashMinor,
      },
      upcomingInflows: forecast30.upcomingInflows,
      upcomingOutflows: forecast30.upcomingOutflows,
      forecast7,
      forecast30,
      monthlyTrend: buildTrendSeries(transactions, "monthly"),
    });
  } catch (err) {
    return apiError(err);
  }
}
