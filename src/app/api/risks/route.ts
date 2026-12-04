import { RiskAlertModel } from "@/models";
import { apiError, apiOk, requireAuthContext } from "@/lib/auth/context";
import { buildBusinessSnapshot } from "@/services/business-snapshot.service";

export async function GET() {
  try {
    const { business } = await requireAuthContext();
    const snapshot = await buildBusinessSnapshot({
      business: business!,
      syncAlerts: true,
    });

    const alerts = await RiskAlertModel.find({ businessId: business!._id })
      .sort({ resolved: 1, detectedAt: -1 })
      .lean();

    return apiOk({
      currency: business!.currency,
      thresholds: {
        lowCashThresholdMinor: snapshot.settings.lowCashThresholdMinor,
        expenseSpikeThresholdPct: snapshot.settings.expenseSpikeThresholdPct,
        revenueDropThresholdPct: snapshot.settings.revenueDropThresholdPct,
      },
      alerts: alerts.map((a) => ({
        id: a._id.toString(),
        alertKey: a.alertKey,
        title: a.title,
        description: a.description,
        level: a.level,
        category: a.category,
        supportingData: a.supportingData,
        detectedAt: new Date(a.detectedAt).toISOString(),
        recommendedAction: a.recommendedAction,
        resolved: a.resolved,
        resolvedAt: a.resolvedAt ? new Date(a.resolvedAt).toISOString() : null,
      })),
    });
  } catch (err) {
    return apiError(err);
  }
}
