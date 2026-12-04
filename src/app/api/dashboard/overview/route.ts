import { apiError, apiOk, requireAuthContext } from "@/lib/auth/context";
import { buildBusinessSnapshot } from "@/services/business-snapshot.service";
import type {
  DateRangePreset,
  TrendGranularity,
} from "@/services/financial-calculation.service";

export async function GET(request: Request) {
  try {
    const { business } = await requireAuthContext();
    const { searchParams } = new URL(request.url);
    const preset = (searchParams.get("range") || "this_month") as DateRangePreset;
    const customStart = searchParams.get("startDate");
    const customEnd = searchParams.get("endDate");
    const granularity = (searchParams.get("granularity") || "monthly") as TrendGranularity;

    const snapshot = await buildBusinessSnapshot({
      business: business!,
      preset,
      customStart,
      customEnd,
      granularity,
    });

    return apiOk(snapshot);
  } catch (err) {
    return apiError(err);
  }
}
