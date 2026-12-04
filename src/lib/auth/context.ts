import { NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { connectDB } from "@/lib/mongodb/connect";
import { getSessionFromCookies } from "@/lib/auth/session";
import { UserModel, BusinessModel, type IUser, type IBusiness } from "@/models";

export interface AuthContext {
  user: IUser;
  business: IBusiness | null;
}

export class ApiHttpError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export async function requireAuthContext(options?: {
  requireBusiness?: boolean;
}): Promise<AuthContext> {
  const session = await getSessionFromCookies();
  if (!session) {
    throw new ApiHttpError(401, "UNAUTHORIZED", "Authentication required");
  }

  await connectDB();

  const user = await UserModel.findById(session.userId);
  if (!user) {
    throw new ApiHttpError(401, "UNAUTHORIZED", "Session user no longer exists");
  }

  const business = await BusinessModel.findOne({ userId: user._id });

  if (options?.requireBusiness !== false && !business) {
    throw new ApiHttpError(
      403,
      "ONBOARDING_REQUIRED",
      "Please complete business onboarding first"
    );
  }

  return { user, business };
}

export function apiOk<T>(data: T, status = 200) {
  return NextResponse.json({ ok: true, data }, { status });
}

export function apiError(err: unknown) {
  unstable_rethrow(err);
  if (err instanceof ApiHttpError) {
    return NextResponse.json(
      {
        ok: false,
        error: {
          code: err.code,
          message: err.message,
          ...(err.details ? { details: err.details } : {}),
        },
      },
      { status: err.status }
    );
  }

  console.error("[API_ERROR]", err);
  return NextResponse.json(
    {
      ok: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "An unexpected server error occurred",
      },
    },
    { status: 500 }
  );
}
