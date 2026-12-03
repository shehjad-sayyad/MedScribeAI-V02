import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/config";
import { publicPages } from "@/lib/public-pages";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    "",
    ...Object.keys(publicPages),
    "contact",
    "demo",
    "clinical-intelligence",
    "product-tour",
  ].map((path) => ({
    url: new URL("/" + path, siteUrl).href,
  }));
}
