import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/config";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/workspace",
        "/platform",
        "/clinic",
        "/reception",
        "/patient",
        "/doctor",
        "/auth",
        "/api",
      ],
    },
    sitemap: new URL("/sitemap.xml", siteUrl).href,
  };
}
