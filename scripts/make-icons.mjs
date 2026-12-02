/* Erzeugt die PNG-Icons aus public/icons/icon.svg (nutzt das vorinstallierte Playwright/Chromium). */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const svg = readFileSync(new URL("../public/icons/icon.svg", import.meta.url), "utf8");
const out = (f) => new URL("../public/icons/" + f, import.meta.url).pathname;
const browser = await chromium.launch();
const page = await browser.newPage();
async function shot(file, size, pad, bg) {
  await page.setViewportSize({ width: size, height: size });
  const inner = Math.round(size * (1 - 2 * pad));
  await page.setContent(`<body style="margin:0;background:${bg};display:flex;align-items:center;justify-content:center;width:${size}px;height:${size}px">
    <div style="width:${inner}px;height:${inner}px">${svg.replace("<svg ", `<svg width="${inner}" height="${inner}" `)}</div></body>`);
  await page.screenshot({ path: out(file), omitBackground: bg === "transparent" });
}
await shot("icon-192.png", 192, 0, "transparent");
await shot("icon-512.png", 512, 0, "transparent");
await shot("apple-touch-icon.png", 180, 0, "#1d4fd0");
/* maskable: Inhalt in der sicheren Zone, Rand in Markenfarbe */
await shot("icon-maskable-512.png", 512, 0.1, "#2558e0");
await browser.close();
console.log("Icons erzeugt.");
