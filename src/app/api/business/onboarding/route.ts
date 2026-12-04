import { BusinessModel, SettingsModel } from "@/models";
import { onboardingSchema } from "@/lib/validations/schemas";
import {
  apiError,
  apiOk,
  ApiHttpError,
  requireAuthContext,
} from "@/lib/auth/context";
import { seedDefaultCategories } from "@/lib/categories/default-categories";

export async function POST(request: Request) {
  try {
    const { user, business: existing } = await requireAuthContext({
      requireBusiness: false,
    });

    const body = await request.json();
    const parsed = onboardingSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiHttpError(
        400,
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message || "Invalid business profile details",
        parsed.error.flatten()
      );
    }

    const d = parsed.data;

    let business = existing;
    if (!business) {
      business = await BusinessModel.create({
        userId: user._id,
        name: d.name,
        businessType: d.businessType,
        industry: d.industry,
        country: d.country,
        currency: d.currency,
        financialYearStartMonth: d.financialYearStartMonth,
        initialCashMinor: d.initialCash,
        monthlyRevenueEstimateMinor: d.monthlyRevenueEstimate,
        employeeCount: d.employeeCount,
        onboardingCompleted: true,
      });
    } else {
      business.name = d.name;
      business.businessType = d.businessType;
      business.industry = d.industry;
      business.country = d.country;
      business.currency = d.currency;
      business.financialYearStartMonth = d.financialYearStartMonth;
      business.initialCashMinor = d.initialCash;
      business.monthlyRevenueEstimateMinor = d.monthlyRevenueEstimate;
      business.employeeCount = d.employeeCount;
      business.onboardingCompleted = true;
      await business.save();
    }

    await seedDefaultCategories(business._id);
    await SettingsModel.updateOne(
      { businessId: business._id },
      { $setOnInsert: { businessId: business._id } },
      { upsert: true }
    );

    return apiOk(
      {
        business: {
          id: business._id.toString(),
          name: business.name,
          currency: business.currency,
          onboardingCompleted: business.onboardingCompleted,
        },
      },
      existing ? 200 : 201
    );
  } catch (err) {
    return apiError(err);
  }
}
