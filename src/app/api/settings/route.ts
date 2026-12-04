import { apiError, apiOk, ApiHttpError, requireAuthContext } from "@/lib/auth/context";
import { getOrCreateSettings } from "@/services/business-snapshot.service";
import { settingsUpdateSchema } from "@/lib/validations/schemas";

export async function GET() {
  try {
    const { user, business } = await requireAuthContext();
    const settings = await getOrCreateSettings(business!._id);

    return apiOk({
      profile: {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
      },
      business: {
        id: business!._id.toString(),
        name: business!.name,
        businessType: business!.businessType,
        industry: business!.industry,
        country: business!.country,
        currency: business!.currency,
        financialYearStartMonth: business!.financialYearStartMonth,
        initialCashMinor: business!.initialCashMinor,
        monthlyRevenueEstimateMinor: business!.monthlyRevenueEstimateMinor,
        employeeCount: business!.employeeCount,
      },
      settings: {
        taxRateDefaultBps: settings.taxRateDefaultBps,
        lowCashThresholdMinor: settings.lowCashThresholdMinor,
        expenseSpikeThresholdPct: settings.expenseSpikeThresholdPct,
        revenueDropThresholdPct: settings.revenueDropThresholdPct,
        overdueReminderDays: settings.overdueReminderDays,
        notificationsEnabled: settings.notificationsEnabled,
        emailAlertsEnabled: settings.emailAlertsEnabled,
        aiProvider: settings.aiProvider,
        aiModel: settings.aiModel,
      },
      aiServerKeyConfigured: Boolean(
        (process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_API_KEY)?.trim()
      ),
    });
  } catch (err) {
    return apiError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const { user, business } = await requireAuthContext();
    const body = await request.json();
    const parsed = settingsUpdateSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiHttpError(
        400,
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message || "Invalid settings payload",
        parsed.error.flatten()
      );
    }

    const d = parsed.data;
    const settings = await getOrCreateSettings(business!._id);

    if (d.profile?.name) {
      user.name = d.profile.name;
      await user.save();
    }

    if (d.business) {
      Object.assign(business!, d.business);
      await business!.save();
    }

    if (d.settings) {
      Object.assign(settings, d.settings);
      await settings.save();
    }

    return apiOk({ updated: true });
  } catch (err) {
    return apiError(err);
  }
}
