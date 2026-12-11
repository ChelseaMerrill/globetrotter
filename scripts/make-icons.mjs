// Draws the home-screen icons into public/icons (run by hand: node scripts/make-icons.mjs).
// A cream globe on terracotta, from the app's globe icon and palette.
import { writeFile } from "node:fs/promises";
import { ImageResponse } from "next/og.js";

const globe = "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18";

/** `inset` is the share of the square the globe fills; maskable icons need a safe zone. */
function icon(size, { inset, radius }) {
  const g = Math.round(size * inset);
  return new ImageResponse(
    {
      type: "div",
      props: {
        style: {
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#A84A2B",
          borderRadius: radius ? Math.round(size * radius) : 0,
        },
        children: {
          type: "svg",
          props: {
            width: g,
            height: g,
            viewBox: "0 0 24 24",
            fill: "none",
            stroke: "#F6F0E4",
            strokeWidth: 1.6,
            strokeLinecap: "round",
            strokeLinejoin: "round",
            children: { type: "path", props: { d: globe } },
          },
        },
      },
    },
    { width: size, height: size },
  );
}

const out = [
  ["public/icons/icon-192.png", icon(192, { inset: 0.66, radius: 0.22 })],
  ["public/icons/icon-512.png", icon(512, { inset: 0.66, radius: 0.22 })],
  ["public/icons/maskable-512.png", icon(512, { inset: 0.5, radius: 0 })],
  ["src/app/apple-icon.png", icon(180, { inset: 0.6, radius: 0 })],
];
for (const [file, response] of out) {
  await writeFile(file, Buffer.from(await response.arrayBuffer()));
  console.log("Wrote", file);
}
