import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "MedScribeAI",
    short_name: "MedScribeAI",
    start_url: "/",
    display: "standalone",
    background_color: "#F7F8F3",
    theme_color: "#142E35",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
