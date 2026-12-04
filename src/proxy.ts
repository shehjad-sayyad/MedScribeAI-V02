import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseConfig } from "@/lib/config";

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const config = getSupabaseConfig();
  if (!config) return response;

  const client = createServerClient(config.url, config.key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(entries, headers) {
        for (const { name, value } of entries) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of entries)
          response.cookies.set(name, value, options);
        for (const [name, value] of Object.entries(headers ?? {}))
          response.headers.set(name, value);
      },
    },
  });

  await client.auth.getClaims();
  return response;
}

export const config = {
  matcher: [
    "/workspace/:path*",
    "/platform/:path*",
    "/clinic/:path*",
    "/doctor/:path*",
    "/reception/:path*",
    "/patient/:path*",
    "/api/care/:path*",
    "/api/clinic/:path*",
    "/clinic/:path*",
    "/reception/:path*",
    "/patient/:path*",
    "/doctor/:path*",
    "/reset-password",
    "/login",
  ],
};
