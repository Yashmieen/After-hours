import { connectDB } from "@/lib/mongodb/connect";
import { getSessionFromCookies } from "@/lib/auth/session";
import { UserModel, BusinessModel } from "@/models";
import { apiOk, apiError } from "@/lib/auth/context";

export async function GET() {
  try {
    const session = await getSessionFromCookies();
    if (!session) {
      return apiOk({ authenticated: false, user: null, business: null });
    }

    await connectDB();
    const user = await UserModel.findById(session.userId).select(
      "name email role"
    );
    if (!user) {
      return apiOk({ authenticated: false, user: null, business: null });
    }

    const business = await BusinessModel.findOne({ userId: user._id });

    return apiOk({
      authenticated: true,
      user: {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        role: user.role,
      },
      onboardingRequired: !business || !business.onboardingCompleted,
      business: business
        ? {
            id: business._id.toString(),
            name: business.name,
            businessType: business.businessType,
            industry: business.industry,
            country: business.country,
            currency: business.currency,
            financialYearStartMonth: business.financialYearStartMonth,
            initialCashMinor: business.initialCashMinor,
            monthlyRevenueEstimateMinor: business.monthlyRevenueEstimateMinor,
            employeeCount: business.employeeCount,
            onboardingCompleted: business.onboardingCompleted,
          }
        : null,
    });
  } catch (err) {
    return apiError(err);
  }
}
