import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb/connect";
import { UserModel, BusinessModel } from "@/models";
import {
  SESSION_COOKIE_NAME,
  shouldUseSecureCookie,
  signSessionToken,
  verifyPassword,
} from "@/lib/auth/session";
import { loginSchema } from "@/lib/validations/schemas";
import { apiError, ApiHttpError } from "@/lib/auth/context";
import { checkRateLimit, getClientIp } from "@/lib/utils/rate-limit";

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const rl = checkRateLimit(`login:${ip}`, 20, 60_000);
    if (!rl.allowed) {
      throw new ApiHttpError(
        429,
        "RATE_LIMITED",
        "Too many login attempts. Please wait a minute."
      );
    }

    const body = await request.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiHttpError(
        400,
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message || "Invalid credentials"
      );
    }

    await connectDB();

    const user = await UserModel.findOne({ email: parsed.data.email });
    if (!user) {
      throw new ApiHttpError(401, "INVALID_CREDENTIALS", "Invalid email or password");
    }

    const valid = await verifyPassword(parsed.data.password, user.passwordHash);
    if (!valid) {
      throw new ApiHttpError(401, "INVALID_CREDENTIALS", "Invalid email or password");
    }

    const business = await BusinessModel.findOne({ userId: user._id });

    const token = await signSessionToken({
      userId: user._id.toString(),
      email: user.email,
      name: user.name,
    });

    const res = NextResponse.json({
      ok: true,
      data: {
        user: {
          id: user._id.toString(),
          name: user.name,
          email: user.email,
        },
        onboardingRequired: !business || !business.onboardingCompleted,
        business: business
          ? {
              id: business._id.toString(),
              name: business.name,
              currency: business.currency,
            }
          : null,
      },
    });

    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: shouldUseSecureCookie(request),
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });

    return res;
  } catch (err) {
    return apiError(err);
  }
}
