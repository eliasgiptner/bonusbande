import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

/* Auf GitHub Pages liegt die App unter /bonusbande/. Mit eigener Domain BASE=/ setzen. */
const base = process.env.BASE || "/bonusbande/";

export default defineConfig({
  base,
  build: { target: "es2019" },
  plugins: [
    VitePWA({
      registerType: "prompt",
      includeAssets: ["icons/icon.svg", "icons/apple-touch-icon.png"],
      manifest: {
        name: "Bonusbande",
        short_name: "Bonusbande",
        description: "Bankprämien planen, Fristen im Blick behalten und mit Freunden gemeinsam mehr rausholen.",
        lang: "de",
        start_url: ".",
        scope: ".",
        display: "standalone",
        orientation: "portrait",
        background_color: "#eef1f6",
        theme_color: "#2563eb",
        icons: [
          { src: "icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icons/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,woff2}"],
        navigateFallback: "index.html",
      },
    }),
  ],
  test: { include: ["tests/unit/**/*.test.js"] },
});
