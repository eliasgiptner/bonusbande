import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import { readFileSync } from "node:fs";

const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8"));
/* Version + Commit (auf Vercel gesetzt), damit man bei Fehlermeldungen weiß, welcher Stand läuft */
const version = pkg.version + (process.env.VERCEL_GIT_COMMIT_SHA ? "-" + process.env.VERCEL_GIT_COMMIT_SHA.slice(0, 7) : "");

/* Auf Vercel liegt die App direkt unter der Domain. Für einen Unterordner BASE=/ordner/ setzen. */
const base = process.env.BASE || "/";

/* Dieselben Sicherheits-Header wie auf Vercel auch lokal in "vite preview",
   damit die Tests merken, wenn z. B. die Content-Security-Policy etwas blockiert.
   Für Test-Builds wird die Adresse des lokalen Supabase-Nachbaus erlaubt. */
const vercel = JSON.parse(readFileSync(new URL("./vercel.json", import.meta.url), "utf8"));
const previewHeaders = {};
vercel.headers.find((h) => h.source === "/(.*)").headers.forEach((h) => { previewHeaders[h.key] = h.value; });
delete previewHeaders["Strict-Transport-Security"];
previewHeaders["Content-Security-Policy"] = previewHeaders["Content-Security-Policy"].replace("; upgrade-insecure-requests", "");
if (process.env.VITE_SUPABASE_URL) {
  previewHeaders["Content-Security-Policy"] = previewHeaders["Content-Security-Policy"].replace("connect-src 'self'", "connect-src 'self' " + process.env.VITE_SUPABASE_URL);
}

export default defineConfig({
  base,
  preview: { headers: previewHeaders },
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
        // Farbe der Android-Systemleisten (oben Statusleiste, unten Navigationsleiste) und des Startbildschirms.
        // Gleich dem dunklen App-Hintergrund, damit keine farbigen Balken entstehen.
        background_color: "#1f2427",
        theme_color: "#1f2427",
        icons: [
          { src: "icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icons/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,woff2}"],
        navigateFallback: "index.html",
        /* Push-Benachrichtigungen (Empfangen und Antippen) */
        importScripts: ["push-sw.js"],
      },
    }),
  ],
  test: { include: ["tests/unit/**/*.test.js"] },
});
