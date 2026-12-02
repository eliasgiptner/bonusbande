import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import { readFileSync } from "node:fs";

const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8"));
/* Version + Commit (auf Vercel gesetzt), damit man bei Fehlermeldungen weiß, welcher Stand läuft */
const version = pkg.version + (process.env.VERCEL_GIT_COMMIT_SHA ? "-" + process.env.VERCEL_GIT_COMMIT_SHA.slice(0, 7) : "");

/* Auf Vercel liegt die App direkt unter der Domain. Für einen Unterordner BASE=/ordner/ setzen. */
const base = process.env.BASE || "/";

export default defineConfig({
  base,
  build: { target: "es2019" },
  define: { __APP_VERSION__: JSON.stringify(version) },
  plugins: [
    VitePWA({
      registerType: "prompt",
      includeAssets: ["icons/icon.svg", "icons/apple-touch-icon.png"],
      manifest: {
        name: "Prämio",
        short_name: "Prämio",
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
