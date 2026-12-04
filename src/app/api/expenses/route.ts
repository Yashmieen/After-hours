import { SettingsModel, TransactionModel } from "@/models";
import { apiError, apiOk, requireAuthContext } from "@/lib/auth/context";
import {
  createBusinessTransaction,
  queryBusinessTransactions,
} from "@/lib/transactions/tx-helpers";
import { analyzeExpenses } from "@/services/expense-analysis.service";
import { buildTrendSeries } from "@/services/financial-calculation.service";

export async function GET(request: Request) {
  try {
    const { business } = await requireAuthContext();
    const { searchParams } = new URL(request.url);

    const [listResult, allExpenses, settings] = await Promise.all([
      queryBusinessTransactions(business!._id, searchParams, "expense"),
      TransactionModel.find({
        businessId: business!._id,
        type: "expense",
      })
        .sort({ date: -1 })
        .lean(),
      SettingsModel.findOne({ businessId: business!._id }).lean(),
    ]);

    const analysis = analyzeExpenses(
      allExpenses,
      settings?.expenseSpikeThresholdPct ?? 15
    );

    return apiOk({
      ...listResult,
      currency: business!.currency,
      analysis,
      monthlyTrend: buildTrendSeries(allExpenses, "monthly"),
    });
  } catch (err) {
    return apiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const { user, business } = await requireAuthContext();
    const body = await request.json();
    const created = await createBusinessTransaction({
      business: business!,
      user,
      rawBody: body,
      forcedType: "expense",
    });
    return apiOk(created, 201);
  } catch (err) {
    return apiError(err);
  }
}
