import { InvoiceModel, SettingsModel, TransactionModel } from "@/models";
import { apiError, apiOk, requireAuthContext } from "@/lib/auth/context";
import { calculateFinancialHealthScore } from "@/services/financial-health.service";

export async function GET() {
  try {
    const { business } = await requireAuthContext();
    const [transactions, invoices, settings] = await Promise.all([
      TransactionModel.find({ businessId: business!._id }).lean(),
      InvoiceModel.find({ businessId: business!._id }).lean(),
      SettingsModel.findOne({ businessId: business!._id }).lean(),
    ]);

    const health = calculateFinancialHealthScore({
      initialCashMinor: business!.initialCashMinor,
      transactions,
      invoices,
      lowCashThresholdMinor: settings?.lowCashThresholdMinor,
    });

    return apiOk(health);
  } catch (err) {
    return apiError(err);
  }
}
