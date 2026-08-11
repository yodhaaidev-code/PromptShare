import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkIpRateLimit, clientIp } from "@/lib/ip-rate-limit";

/**
 * Next.js 16 renamed middleware.ts -> proxy.ts (same NextRequest/NextResponse
 * API, different filename/export). This is the piece that keeps the Supabase
 * session cookie fresh on every request — without it, sessions silently die
 * early because Server Components can't always write cookies themselves
 * (see lib/supabase/server.ts). Do not remove or rename this file.
 *
 * Also the site-wide IP rate limit gate (see lib/ip-rate-limit.ts) — checked
 * first, before the session-refresh work below, so a flood gets rejected as
 * cheaply as possible rather than paying for a Supabase auth round-trip too.
 */
export async function proxy(request: NextRequest) {
  const ip = clientIp(request.headers);
  if (ip) {
    const admin = createAdminClient();
    const { allowed } = await checkIpRateLimit(admin, ip, "http");
    if (!allowed) {
      return new NextResponse("Too many requests — slow down and try again shortly.", {
        status: 429,
        headers: { "Retry-After": "60" },
      });
    }
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  // Must be called before any response is generated, or a completed token
  // refresh has nowhere to be written and the next request refreshes again.
  await supabase.auth.getClaims();

  return response;
}

export const config = {
  matcher: [
    /*
     * Run on everything except static assets and image optimization files,
     * so the session stays fresh across page and API route navigation alike.
     */
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
