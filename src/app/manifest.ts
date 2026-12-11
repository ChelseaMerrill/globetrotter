import type { MetadataRoute } from "next";

/** Web app manifest: install to the home screen (F30). Icons come from scripts/make-icons.mjs. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Globetrotter",
    short_name: "Globetrotter",
    description: "Plan, run and settle up trips.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#F6F0E4",
    theme_color: "#F6F0E4",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
