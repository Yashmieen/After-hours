import { RecommendationModel } from "@/models";
import { apiError, apiOk, requireAuthContext } from "@/lib/auth/context";
import { buildBusinessSnapshot } from "@/services/business-snapshot.service";

export async function GET() {
  try {
    const { business } = await requireAuthContext();
    const snapshot = await buildBusinessSnapshot({ business: business! });

    const storedRecommendations = await RecommendationModel.find({
      businessId: business!._id,
    })
      .sort({ dismissed: 1, createdAt: -1 })
      .lean();

    return apiOk({
      currency: business!.currency,
      businessName: business!.name,
      kpis: snapshot.kpis,
      expenseAnalysis: snapshot.expenseAnalysis,
      health: snapshot.health,
      risks: snapshot.risks,
      recommendations: storedRecommendations.map((r) => ({
        id: r._id.toString(),
        title: r.title,
        description: r.description,
        impact: r.impact,
        category: r.category,
        priority: r.priority,
        dismissed: r.dismissed,
      })),
    });
  } catch (err) {
    return apiError(err);
  }
}
