import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { callbackBaseUrl } from "@/lib/auth/callbackUrl";

// Next.js 16 renamed `middleware.ts` -> `proxy.ts` and the exported
// `middleware` function -> `proxy`. This runs on the Node.js runtime for
// every non-static request (see `config.matcher` below) and is
// responsible for two things: (1) refreshing the Supabase session cookie
// so server components always see a valid token, and (2) redirecting
// unauthenticated visitors away from protected routes before any page
// code runs (authorization must not rely on client-side checks alone).

const PROTECTED_PREFIXES = ["/dashboard", "/brands", "/audits", "/settings", "/admin"];

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  // Redirects must go to the public address, not whatever internal address
  // the host's proxy forwards to (localhost:10000 on Render).
  const publicBase = callbackBaseUrl(request.nextUrl.origin, process.env.NEXT_PUBLIC_APP_URL);

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!supabaseUrl || !supabaseKey) {
    // Misconfigured environment — fail open on public routes, closed on
    // protected ones, rather than throwing for every request.
    if (PROTECTED_PREFIXES.some((p) => request.nextUrl.pathname.startsWith(p))) {
      return NextResponse.redirect(new URL("/login", publicBase));
    }
    return response;
  }

  const supabase = createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const isProtected = PROTECTED_PREFIXES.some((p) => request.nextUrl.pathname.startsWith(p));

  if (!user && isProtected) {
    const url = new URL("/login", publicBase);
    url.searchParams.set("redirectTo", request.nextUrl.pathname);
    return NextResponse.redirect(url);
  }

  // Someone who is already signed in has no use for the log in or sign up
  // pages (a bookmarked or back-button visit): send them to the dashboard.
  if (user && (request.nextUrl.pathname === "/login" || request.nextUrl.pathname === "/signup")) {
    return NextResponse.redirect(new URL("/dashboard", publicBase));
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|api/health$|.*\\.(?:svg|png|jpg|jpeg|webp|gif|ico)$).*)",
  ],
};
