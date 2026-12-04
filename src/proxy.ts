import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth/session";

const PROTECTED_PREFIXES = [
  "/dashboard",
  "/transactions",
  "/income",
  "/expenses",
  "/cash-flow",
  "/invoices",
  "/customers",
  "/insights",
  "/risks",
  "/forecast",
  "/pricing",
  "/assistant",
  "/simulator",
  "/products",
  "/reports",
  "/health",
  "/settings",
  "/profile",
  "/onboarding",
];

const AUTH_PAGES = ["/login", "/signup", "/forgot-password", "/reset-password"];

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Enforce same-origin check on mutating API calls when Origin header is present
  if (pathname.startsWith("/api/") && MUTATING_METHODS.has(request.method)) {
    const origin = request.headers.get("origin");
    const host = request.headers.get("host");
    if (origin && host) {
      try {
        const originHost = new URL(origin).host;
        if (originHost !== host) {
          return NextResponse.json(
            {
              ok: false,
              error: {
                code: "CSRF_FORBIDDEN",
                message: "Cross-origin state-changing request rejected",
              },
            },
            { status: 403 }
          );
        }
      } catch {
        return NextResponse.json(
          { ok: false, error: { code: "INVALID_ORIGIN", message: "Invalid Origin" } },
          { status: 403 }
        );
      }
    }
    return NextResponse.next();
  }

  const isProtected = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
  const isAuthPage = AUTH_PAGES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );

  if (!isProtected && !isAuthPage) {
    return NextResponse.next();
  }

  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = token ? await verifySessionToken(token) : null;

  if (isProtected && !session) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("redirect", pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (isAuthPage && session) {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.svg$|.*\\.png$).*)",
  ],
};
