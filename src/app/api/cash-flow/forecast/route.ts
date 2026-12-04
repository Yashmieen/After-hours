import { TransactionModel, RecurringTransactionModel, InvoiceModel, SettingsModel } from "@/models";
import { apiError, apiOk, requireAuthContext } from "@/lib/auth/context";
import { generateCashFlowForecast } from "@/services/cash-flow-forecast.service";

export async function GET(request: Request) {
  try {
    const { business } = await requireAuthContext();
    const { searchParams } = new URL(request.url);
    const horizon = Number(searchParams.get("horizon")) === 7 ? 7 : 30;

    const [transactions, recurring, invoices, settings] = await Promise.all([
      TransactionModel.find({ businessId: business!._id }).lean(),
      RecurringTransactionModel.find({ businessId: business!._id }).lean(),
      InvoiceModel.find({ businessId: business!._id }).lean(),
      SettingsModel.findOne({ businessId: business!._id }).lean(),
    ]);

    const forecast = generateCashFlowForecast({
      initialCashMinor: business!.initialCashMinor,
      transactions,
      recurring,
      openInvoices: invoices.map((i) => ({
        invoiceNumber: i.invoiceNumber,
        dueDate: i.dueDate,
        outstandingMinor: Math.max(0, i.totalMinor - i.paidMinor),
        status: i.status,
      })),
      horizonDays: horizon,
      lowCashThresholdMinor: settings?.lowCashThresholdMinor,
      currency: business!.currency,
    });

    return apiOk({ currency: business!.currency, forecast });
  } catch (err) {
    return apiError(err);
  }
}
