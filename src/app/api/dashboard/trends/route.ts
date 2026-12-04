import { TransactionModel } from "@/models";
import { apiError, apiOk, requireAuthContext } from "@/lib/auth/context";
import {
  buildCategoryBreakdown,
  buildTrendSeries,
  resolveDateWindow,
  type DateRangePreset,
  type TrendGranularity,
} from "@/services/financial-calculation.service";

export async function GET(request: Request) {
  try {
    const { business } = await requireAuthContext();
    const { searchParams } = new URL(request.url);
    const preset = (searchParams.get("range") || "last_3_months") as DateRangePreset;
    const granularity = (searchParams.get("granularity") || "monthly") as TrendGranularity;
    const customStart = searchParams.get("startDate");
    const customEnd = searchParams.get("endDate");

    const window = resolveDateWindow(preset, customStart, customEnd);
    const transactions = await TransactionModel.find({
      businessId: business!._id,
      date: { $gte: window.start, $lte: window.end },
    })
      .sort({ date: 1 })
      .lean();

    return apiOk({
      window,
      granularity,
      trends: buildTrendSeries(transactions, granularity),
      revenueBreakdown: buildCategoryBreakdown(transactions, "income"),
      expenseBreakdown: buildCategoryBreakdown(transactions, "expense"),
    });
  } catch (err) {
    return apiError(err);
  }
}
