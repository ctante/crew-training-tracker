import { NextResponse, type NextRequest } from "next/server";
import { maintenanceEnabled, maintenancePage } from "@/lib/maintenance";
import { HOME_PATH, SESSION_COOKIE, verifySessionToken } from "@/lib/session";

const STATIC_FILE = /\.(?:png|jpe?g|gif|webp|svg|ico|txt|xml|map|woff2?|ttf)$/i;

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname === "/api/health" || pathname.startsWith("/_next/") || STATIC_FILE.test(pathname)) {
    return NextResponse.next();
  }
  if (maintenanceEnabled()) {
    return new NextResponse(maintenancePage(), {
      status: 503,
      headers: {
        "Cache-Control": "no-store",
        "Content-Type": "text/html; charset=utf-8",
        "Retry-After": "300",
      },
    });
  }
  if (pathname === "/login" || pathname.startsWith("/login/")) return NextResponse.next();
  if (pathname === "/signin-bg.jpg") return NextResponse.next();
  if (pathname === "/api/sync/roster" || pathname === "/api/roster/sync") return NextResponse.next();

  const session = await verifySessionToken(request.cookies.get(SESSION_COOKIE)?.value);
  if (session) {
    if (session.role === "store" && (pathname === "/admin" || pathname.startsWith("/admin/"))) {
      return NextResponse.redirect(new URL(HOME_PATH, request.url));
    }
    return NextResponse.next();
  }

  const login = new URL("/login", request.url);
  if (pathname !== "/") login.searchParams.set("next", pathname);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|.*\\.png$|.*\\.svg$|.*\\.ico$).*)"],
};
