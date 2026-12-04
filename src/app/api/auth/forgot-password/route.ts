import crypto from "crypto";
import { connectDB } from "@/lib/mongodb/connect";
import { UserModel } from "@/models";
import { forgotPasswordSchema } from "@/lib/validations/schemas";
import { apiError, apiOk, ApiHttpError } from "@/lib/auth/context";
import { checkRateLimit, getClientIp } from "@/lib/utils/rate-limit";

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const rl = checkRateLimit(`forgot:${ip}`, 10, 60_000);
    if (!rl.allowed) {
      throw new ApiHttpError(429, "RATE_LIMITED", "Too many requests");
    }

    const body = await request.json();
    const parsed = forgotPasswordSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiHttpError(400, "VALIDATION_ERROR", "Valid email is required");
    }

    await connectDB();
    const user = await UserModel.findOne({ email: parsed.data.email });

    // Generate token only if user exists; always return safe response
    let previewToken: string | undefined;
    if (user) {
      const rawToken = crypto.randomBytes(24).toString("hex");
      const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
      user.resetTokenHash = tokenHash;
      user.resetTokenExpiry = new Date(Date.now() + 30 * 60 * 1000);
      await user.save();

      // In local/prototype mode without SMTP, expose preview reset link metadata only in non-prod
      if (process.env.NODE_ENV !== "production") {
        previewToken = rawToken;
      }
    }

    return apiOk({
      message:
        "If an account exists for this email, password reset instructions have been generated.",
      ...(previewToken ? { devResetToken: previewToken } : {}),
    });
  } catch (err) {
    return apiError(err);
  }
}
