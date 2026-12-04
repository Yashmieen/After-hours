import crypto from "crypto";
import { connectDB } from "@/lib/mongodb/connect";
import { UserModel } from "@/models";
import { resetPasswordSchema } from "@/lib/validations/schemas";
import { hashPassword } from "@/lib/auth/session";
import { apiError, apiOk, ApiHttpError } from "@/lib/auth/context";
import { checkRateLimit, getClientIp } from "@/lib/utils/rate-limit";

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const rl = checkRateLimit(`reset:${ip}`, 10, 60_000);
    if (!rl.allowed) {
      throw new ApiHttpError(
        429,
        "RATE_LIMITED",
        "Too many password reset attempts. Please wait a minute."
      );
    }

    const body = await request.json();
    const parsed = resetPasswordSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiHttpError(
        400,
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message || "Invalid reset request"
      );
    }

    await connectDB();
    const tokenHash = crypto
      .createHash("sha256")
      .update(parsed.data.token)
      .digest("hex");

    const user = await UserModel.findOne({
      resetTokenHash: tokenHash,
      resetTokenExpiry: { $gt: new Date() },
    });

    if (!user) {
      throw new ApiHttpError(
        400,
        "INVALID_TOKEN",
        "Reset link is invalid or has expired"
      );
    }

    user.passwordHash = await hashPassword(parsed.data.password);
    user.resetTokenHash = undefined;
    user.resetTokenExpiry = undefined;
    await user.save();

    return apiOk({ reset: true });
  } catch (err) {
    return apiError(err);
  }
}
