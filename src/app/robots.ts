import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/config";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/workspace", "/platform", "/auth", "/api"],
    },
    sitemap: new URL("/sitemap.xml", siteUrl).href,
  };
}
