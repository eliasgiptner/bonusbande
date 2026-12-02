/* Einstieg: Schrift laden, App starten, Offline-Modus und Updates einrichten. */
import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-500.css";
import "@fontsource/inter/latin-600.css";
import "@fontsource/inter/latin-700.css";
import "@fontsource/inter/latin-800.css";
import "./app.js";
import { registerSW } from "virtual:pwa-register";

/* Neue Version da: kurz Bescheid geben und beim Tippen neu laden. */
const updateSW = registerSW({
  onNeedRefresh() {
    const t = document.getElementById("toast");
    t.innerHTML = 'Neue Version verfügbar. <button style="border:0;background:none;color:inherit;font:inherit;font-weight:700;text-decoration:underline;cursor:pointer;padding:0 0 0 4px">Aktualisieren</button>';
    t.classList.remove("hide");
    t.querySelector("button").onclick = () => updateSW(true);
  },
});
