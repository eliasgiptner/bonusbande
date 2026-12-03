/* Bank-Logos. Die Bilder liegen in public/logos (einmal von den offiziellen Websites der Banken
   geladen, Stand 12/2026), damit die App beim Anzeigen keine fremden Server anfragt. */
const LOGOS = {
  "1822direkt": "1822direkt", c24: "c24", comdirect: "comdirect", commerzbank: "commerzbank",
  consorsbank: "consorsbank", consors: "consorsbank", deutschebank: "deutsche-bank", dkb: "dkb",
  ing: "ing", ingdiba: "ing", norisbank: "norisbank", postbank: "postbank", targobank: "targobank",
};

function key(name) {
  return String(name || "").toLowerCase()
    .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
    .replace(/[^a-z0-9]/g, "");
}

/** Pfad zum Logo einer Bank oder "" (dann zeigt die App den Anfangsbuchstaben). */
export function logoOf(name) {
  let k = key(name);
  if (LOGOS[k]) return "/logos/" + LOGOS[k] + ".png";
  // Zusätze wie „AG“, „Deutschland“ oder „Bank“ am Ende ignorieren („DKB Bank“, „ING Deutschland“)
  for (const s of ["ag", "se", "deutschland", "bank"]) {
    if (k.endsWith(s) && LOGOS[k.slice(0, -s.length)]) return "/logos/" + LOGOS[k.slice(0, -s.length)] + ".png";
  }
  k = k.replace(/(deutschland|ag|se)+$/, "");
  return LOGOS[k] ? "/logos/" + LOGOS[k] + ".png" : "";
}
