import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb/connect";
import { UserModel, BusinessModel } from "@/models";
import {
  hashPassword,
  SESSION_COOKIE_NAME,
  shouldUseSecureCookie,
  signSessionToken,
} from "@/lib/auth/session";
import { registerSchema } from "@/lib/validations/schemas";
import { apiError, ApiHttpError } from "@/lib/auth/context";
import { checkRateLimit, getClientIp } from "@/lib/utils/rate-limit";

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const rl = checkRateLimit(`register:${ip}`, 12, 60_000);
    if (!rl.allowed) {
      throw new ApiHttpError(
        429,
        "RATE_LIMITED",
        "Too many registration attempts. Please try again shortly."
      );
    }

    const body = await request.json();
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiHttpError(
        400,
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message || "Invalid registration details",
        parsed.error.flatten()
      );
    }

    await connectDB();

    const existing = await UserModel.findOne({ email: parsed.data.email });
    if (existing) {
      throw new ApiHttpError(
        409,
        "EMAIL_EXISTS",
        "An account with this email already exists"
      );
    }

    const passwordHash = await hashPassword(parsed.data.password);
    const user = await UserModel.create({
      name: parsed.data.name,
      email: parsed.data.email,
      passwordHash,
      role: "owner",
    });

    const business = await BusinessModel.findOne({ userId: user._id });

    const token = await signSessionToken({
      userId: user._id.toString(),
      email: user.email,
      name: user.name,
    });

    const res = NextResponse.json(
      {
        ok: true,
        data: {
          user: {
            id: user._id.toString(),
            name: user.name,
            email: user.email,
          },
          onboardingRequired: !business || !business.onboardingCompleted,
        },
      },
      { status: 201 }
    );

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
