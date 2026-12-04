import { NextRequest } from "next/server";
import { z } from "zod";
import {
  apiError,
  apiOk,
  ApiHttpError,
  requireAuthContext,
} from "@/lib/auth/context";
import { checkRateLimit } from "@/lib/utils/rate-limit";
import { CategoryModel, SettingsModel } from "@/models";
import { parseVoiceTransaction } from "@/services/voice-transaction-parser.service";

const parseVoiceSchema = z.object({
  transcript: z.string().trim().min(2, "Please speak or type a transaction description").max(500),
  modeHint: z.enum(["all", "income", "expense"]).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const { user, business } = await requireAuthContext();
    if (!business) {
      throw new ApiHttpError(
        400,
        "ONBOARDING_REQUIRED",
        "Complete business onboarding before adding transactions."
      );
    }

    const rate = checkRateLimit(`voice_parse:${user._id.toString()}`, 40, 60_000);
    if (!rate.allowed) {
      throw new ApiHttpError(
        429,
        "RATE_LIMITED",
        "Too many voice parsing requests. Please wait a moment."
      );
    }

    const body = await req.json();
    const parsedReq = parseVoiceSchema.safeParse(body);
    if (!parsedReq.success) {
      throw new ApiHttpError(
        400,
        "VALIDATION_ERROR",
        parsedReq.error.issues[0]?.message ?? "Invalid voice transcript payload"
      );
    }

    const [categories, settings] = await Promise.all([
      CategoryModel.find({ businessId: business._id }).lean(),
      SettingsModel.findOne({ businessId: business._id }).lean(),
    ]);

    const result = await parseVoiceTransaction({
      transcript: parsedReq.data.transcript,
      currency: business.currency,
      modeHint: parsedReq.data.modeHint,
      availableCategories: categories.map((c) => c.name),
      aiProvider:
        (settings?.aiProvider as "auto" | "gemini" | "deterministic" | undefined) ??
        "auto",
      aiModel: settings?.aiModel,
    });

    return apiOk(result);
  } catch (err) {
    return apiError(err);
  }
}
