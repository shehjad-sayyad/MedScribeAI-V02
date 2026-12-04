import { z } from "zod";

const appUrlSchema = z.url({ protocol: /^https?$/ });
const appUrl = appUrlSchema.parse(
  process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
);

export const siteUrl = new URL(appUrl);

export function getSupabaseConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url && !key) return null;
  return z
    .object({ url: appUrlSchema, key: z.string().min(1) })
    .parse({ url, key });
}
