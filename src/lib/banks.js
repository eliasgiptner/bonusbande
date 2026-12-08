/* Bankverzeichnis: erkennt Banken auch bei anderer Schreibweise.

   Zwei Teile:
   1. BANKEN (unten): handgepflegt. Alle überregionalen Banken, Direkt- und Neobanken,
      Kreditkarten- und Tagesgeldanbieter und Broker, die Privatkunden in Deutschland
      ein Konto oder eine Karte anbieten. Je Bank der übliche Name und Schreibvarianten.
      Varianten sind nur andere Schreibweisen derselben Bank, keine Marken oder Töchter.
   2. banken-regional.js: alle Sparkassen und Genossenschaftsbanken aus dem
      Bankleitzahlenverzeichnis der Bundesbank (scripts/banken-regional.py).

   Verglichen wird über bankKey(): klein, ohne Umlaute, Leer- und Satzzeichen,
   ohne Rechtsform und ohne das Wort "Bank". Bekannte Varianten zeigen auf denselben Schlüssel.
   So passen auch schon gespeicherte Einträge, ohne dass Daten umgeschrieben werden. */
import { SPARKASSEN, GENOBANKEN } from "./banken-regional.js";

// [Name, "Variante|Variante"]
const BANKEN = [
  // Filial- und Großbanken
  ["Deutsche Bank", "DB|Deutsche Bank AG"],
  ["Commerzbank", "Coba|Commerz Bank|Commerzbank AG"],
  ["Postbank", "Post Bank|Deutsche Postbank|Postbank AG"],
  ["HypoVereinsbank", "HVB|UniCredit|UniCredit Bank|Hypo Vereinsbank|Hypo-Vereinsbank"],
  ["TARGOBANK", "Targo|Targo Bank|Citibank"],
  ["Santander", "Santander Bank|Santander Consumer Bank|Santander Consumer"],
  ["norisbank", "Noris Bank|Noris"],
  ["BBBank", "BB Bank|Badische Beamtenbank"],
  ["Oldenburgische Landesbank", "OLB|OLB Bank"],
  ["BW-Bank", "BW Bank|Baden-Württembergische Bank|BWBank"],
  ["apoBank", "Apo Bank|Deutsche Apotheker- und Ärztebank|Apotheker- und Ärztebank"],
  ["Hanseatic Bank", "Hanseatic"],
  ["National-Bank", "Nationalbank|National Bank Essen|National-Bank Essen"],
  ["Südwestbank", "Süd West Bank|SÜDWESTBANK|BAWAG"],
  ["Weberbank", ""],
  ["ReiseBank", "Reise Bank"],
  ["Edekabank", "Edeka Bank"],
  ["Bank 1 Saar", "Bank1Saar"],
  // Direktbanken
  ["ING", "ING-DiBa|ING DiBa|DiBa|ING Bank|ING Deutschland|INGDiba"],
  ["DKB", "Deutsche Kreditbank|DKB Bank|Deutsche Kredit Bank"],
  ["comdirect", "Comdirekt|Com direct|comdirect bank"],
  ["Consorsbank", "Consors|Consors Bank|Cortal Consors"],
  ["1822direkt", "1822 direkt|1822|1822 Direct|1822direct"],
  ["DAB BNP Paribas", "DAB|DAB Bank"],
  ["Openbank", "Open Bank|Openbank Deutschland"],
  ["C24", "C24 Bank|Check24 Bank|Check24"],
  ["Sparda-Bank", ""],
  ["PSD Bank", ""],
  ["Wüstenrot", "Wüstenrot Bank|Wuestenrot"],
  ["S Broker", "S-Broker|Sbroker"],
  ["maxblue", "max blue"],
  ["onvista bank", "onvista|on vista"],
  // Neobanken und Zahlungsdienste
  ["N26", "N 26|Number26|Number 26|N26 Bank"],
  ["Revolut", "Revolut Bank"],
  ["bunq", "Bunq Bank"],
  ["Wise", "TransferWise|Transfer Wise"],
  ["Vivid", "Vivid Money"],
  ["Tomorrow", "Tomorrow Bank"],
  ["Klarna", "Klarna Bank"],
  ["PayPal", "Pay Pal"],
  ["Kontist", ""],
  ["Fyrst", ""],
  ["Penta", ""],
  ["Qonto", ""],
  ["Holvi", ""],
  ["Finom", ""],
  ["Solaris", "Solarisbank|Solaris Bank"],
  ["Fidor", "Fidor Bank"],
  // Broker
  ["Trade Republic", "TradeRepublic|Trade Republik"],
  ["Scalable Capital", "Scalable|Scalable Capital Bank"],
  ["flatex", "flatex Bank|flatexDEGIRO"],
  ["DEGIRO", "De Giro"],
  ["Smartbroker+", "Smartbroker|Smart Broker"],
  ["finanzen.net zero", "finanzen net zero|Finanzen Zero|finanzen.net"],
  ["justTRADE", "just trade"],
  ["Traders Place", "TradersPlace"],
  ["Baader Bank", "Baader"],
  ["LYNX", "Lynx Broker"],
  ["Interactive Brokers", "IBKR|Interactive Broker"],
  ["CapTrader", "Cap Trader"],
  ["Freedom24", "Freedom 24"],
  ["eToro", "E Toro"],
  ["Bitpanda", "Bit Panda"],
  // Kreditkarten und Ratenkredit
  ["American Express", "Amex|AmEx|Amerikan Express"],
  ["Barclays", "Barclaycard|Barclays Bank|Barclay"],
  ["Advanzia", "Advanzia Bank|Gebührenfrei Mastercard|Gebuehrenfrei"],
  ["TF Bank", "TFBank"],
  ["Bank Norwegian", "Norwegian"],
  ["Consors Finanz", "ConsorsFinanz"],
  ["Ikano Bank", "Ikano"],
  ["TeamBank", "easyCredit|easy Credit|Team Bank"],
  ["CreditPlus", "Credit Plus|CreditPlus Bank"],
  ["SWK Bank", "Süd-West-Kreditbank|SWK"],
  ["Bank11", "Bank 11|Bank11direkt"],
  ["akf bank", "akf|akf servicebank"],
  ["Augsburger Aktienbank", "AAB"],
  ["Payback American Express", "Payback Amex|Payback Karte"],
  ["Miles & More Kreditkarte", "Miles and More|Miles & More|Miles+More"],
  ["Amazon Visa", "Amazon Kreditkarte|Amazon Karte"],
  // Autobanken
  ["Volkswagen Bank", "VW Bank|Volkswagen Financial Services"],
  ["Audi Bank", ""],
  ["Škoda Bank", "Skoda Bank"],
  ["Seat Bank", ""],
  ["Mercedes-Benz Bank", "Mercedes Bank|Mercedes Benz Bank|Daimler Bank"],
  ["BMW Bank", ""],
  ["Toyota Kreditbank", "Toyota Bank"],
  ["Ford Bank", ""],
  ["Renault Bank direkt", "Renault Bank|RCI Banque|RCI Bank"],
  ["Stellantis Bank", ""],
  ["Hyundai Capital Bank", "Hyundai Bank"],
  // Tagesgeld und Festgeld
  ["Raisin", "WeltSparen|Welt Sparen|Raisin Bank"],
  ["Zinspilot", "Zins Pilot"],
  ["Bank of Scotland", "BoS"],
  ["Lloyds Bank", "Lloyds"],
  ["VakifBank", "Vakif|Vakif Bank|Vakıfbank"],
  ["GarantiBank", "Garanti|Garanti BBVA|Garanti Bank"],
  ["DenizBank", "Deniz Bank|Deniz"],
  ["Akbank", "Ak Bank"],
  ["Ziraat Bank", "Ziraat"],
  ["Yapı Kredi", "Yapi Kredi|Yapi Kredi Bank"],
  ["Isbank", "İşbank|Is Bank|Türkiye İş Bankası"],
  ["KT Bank", "KTBank|Kuveyt Türk"],
  ["Oyak Anker Bank", "Oyak|Anker Bank"],
  ["ProCredit Bank", "ProCredit"],
  // Nachhaltige und kirchliche Banken
  ["GLS Bank", "GLS|GLS Gemeinschaftsbank"],
  ["Triodos Bank", "Triodos"],
  ["UmweltBank", "Umwelt Bank"],
  ["EthikBank", "Ethik Bank"],
  ["Evangelische Bank", "EB"],
  ["Pax-Bank", "Pax Bank|Pax-Bank für Kirche und Caritas"],
  ["LIGA Bank", "Liga"],
  ["KD-Bank", "KD Bank|Bank für Kirche und Diakonie|Bank für Kirche und Diakonie - KD-Bank"],
  ["Steyler Bank", "Steyler"],
  // Privat- und Beraterbanken
  ["MLP Banking", "MLP"],
  ["Quirin Privatbank", "Quirin|quirion"],
  ["Merkur Privatbank", "Merkur"],
  ["Donner & Reuschel", "Donner und Reuschel"],
  ["Hauck Aufhäuser Lampe", "Hauck & Aufhäuser|HAL"],
  ["Berenberg", "Joh. Berenberg"],
  ["M.M. Warburg", "Warburg"],
  ["Metzler", "Bankhaus Metzler"],
  ["ODDO BHF", "BHF Bank|Oddo"],
];

// Bekannte Kurzformen regionaler Institute
const REGIONAL_VARIANTEN = {
  "Hamburger Sparkasse": "Haspa",
  "Frankfurter Sparkasse": "Fraspa",
  "Stadtsparkasse München": "SSKM|Sparkasse München",
  "Kreissparkasse Köln": "KSK Köln",
  "BSK 1818 - Berliner Sparkasse": "Berliner Sparkasse",
};

const UML = { ä: "ae", ö: "oe", ü: "ue", ß: "ss", é: "e", è: "e", ı: "i", ş: "s", ğ: "g", ç: "c", š: "s", "&": "und", "+": "plus" };

/** Grundform für den Vergleich: "Post-Bank AG" → "post". */
export function norm(s) {
  let t = String(s || "").toLowerCase().normalize("NFC").replace(/[äöüßéèışğçš&+]/g, (c) => UML[c]);
  t = t.normalize("NFD").replace(/[̀-ͯ]/g, "");
  t = t.replace(/\b(ag|gmbh|se|eg|kgaa|kg|e\.?\s?g\.?|aktiengesellschaft|niederlassung deutschland|deutschland)\b/g, " ");
  t = t.replace(/[^a-z0-9]+/g, "");
  const ohne = t.replace(/bank/g, "");
  return ohne || t;
}

// Verzeichnis aufbauen: Schlüssel → Anzeigename
const ALLE = []; // {n, k: [Schlüssel], r: Rang}
const MAP = new Map();
function rein(n, varianten, r) {
  const ks = [norm(n)].concat(String(varianten || "").split("|").filter(Boolean).map(norm));
  ks.forEach((k) => { if (!MAP.has(k)) MAP.set(k, n); });
  ALLE.push({ n, k: ks, r });
}
BANKEN.forEach(([n, v]) => rein(n, v, 0));
SPARKASSEN.concat(GENOBANKEN).forEach((n) => {
  if (MAP.has(norm(n))) return; // schon handgepflegt
  rein(n, REGIONAL_VARIANTEN[n], 1);
});

/** Offizieller Anzeigename, falls die Bank bekannt ist, sonst null. */
export function bankKnown(s) {
  return MAP.get(norm(s)) || null;
}

/** Name zum Speichern: bekannter Name oder die Eingabe ohne überflüssige Leerzeichen. */
export function bankName(s) {
  return bankKnown(s) || String(s || "").trim().replace(/\s+/g, " ");
}

/** Vergleichsschlüssel: gleiche Bank → gleicher Schlüssel, egal wie geschrieben. */
export function bankKey(s) {
  const n = bankKnown(s);
  return n ? norm(n) : norm(s);
}

function lev(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let p = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const c = [i];
    let lo = i;
    for (let j = 1; j <= b.length; j++) {
      c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (c[j] < lo) lo = c[j];
    }
    if (lo > max) return max + 1;
    p = c;
  }
  return p[b.length];
}

/** Vorschläge beim Tippen. Liefert {n, fuzzy} – fuzzy = "Meintest du …?". */
export function bankSearch(q, limit = 6) {
  const raw = String(q || "").trim().toLowerCase();
  const k = norm(q);
  if (raw.length < 2 || !k) return [];
  const worte = raw.split(/[\s\-/]+/).filter(Boolean);
  const hits = [];
  ALLE.forEach((b) => {
    let s = 99;
    if (b.k.some((x) => x === k)) s = 0;
    else if (b.k.some((x) => x.startsWith(k))) s = 1;
    else {
      const nl = b.n.toLowerCase();
      if (worte.every((w) => nl.split(/[\s\-/]+/).some((x) => x.startsWith(w)))) s = 2;
      else if (k.length >= 3 && b.k.some((x) => x.includes(k))) s = 3;
    }
    if (s < 99) hits.push({ n: b.n, s: s * 2 + b.r });
  });
  if (hits.length) {
    // Gibt es Treffer am Wortanfang, keine Treffer mitten im Wort zeigen ("Ing" soll nicht "Dettinger Bank" bringen)
    const best = Math.min(...hits.map((h) => h.s));
    if (best < 6) for (let i = hits.length - 1; i >= 0; i--) if (hits[i].s >= 6) hits.splice(i, 1);
    hits.sort((a, b) => a.s - b.s || a.n.length - b.n.length || a.n.localeCompare(b.n, "de"));
    return hits.slice(0, limit).map((h) => ({ n: h.n, fuzzy: false }));
  }
  // Tippfehler: ähnlichster Name
  if (k.length < 3) return [];
  const max = k.length <= 5 ? 1 : 2;
  const fz = [];
  ALLE.forEach((b) => {
    let d = max + 1;
    b.k.forEach((x) => { d = Math.min(d, lev(k, x, max), x.length > k.length ? lev(k, x.slice(0, k.length), max) + 1 : max + 1); });
    if (d <= max) fz.push({ n: b.n, d: d * 2 + b.r });
  });
  fz.sort((a, b) => a.d - b.d || a.n.length - b.n.length);
  return fz.slice(0, 3).map((h) => ({ n: h.n, fuzzy: true }));
}

/** Anzahl der Einträge (für Tests und Hinweise). */
export const BANK_COUNT = ALLE.length;

/* Bankgruppen: Banken, die zum selben Unternehmen gehören (Marke, Niederlassung, Tochter).
   Ob Kunden der anderen Banken einer Gruppe bei einer Aktion ausgeschlossen sind, steht in den
   Bedingungen der Aktion (offers.lock_group). Hier nur die Zugehörigkeit, und nur mit Beleg:
   Neue Gruppen nur mit Quelle (Impressum der Bank) eintragen, siehe docs/ANGEBOTE.md. */
const GRUPPEN = [
  // comdirect.de/cms/ueber-uns-impressum.html: „comdirect – eine Marke der Commerzbank AG“ (Stand 05.12.2026)
  // comdirect.de/cms/faq-ovb.html: „Seit 2020 ist die onvista bank eine Marke der Commerzbank AG.“ (Geschäftsbetrieb
  // zum 31.08.2025 eingestellt; zählt aber für frühere Kunden) (Stand 07.12.2026)
  { name: "Commerzbank", banken: ["Commerzbank", "comdirect", "onvista bank"] },
  // postbank.de/impressum: „Postbank – eine Niederlassung der Deutsche Bank AG“;
  // norisbank.de Impressum: „norisbank ist ein Unternehmen der Deutsche Bank Gruppe“ (Stand 05.12.2026);
  // deutsche-bank.de/pfb/data/docs/ser_Informationsbogen_Einleger_AG.pdf: „Die Deutsche Bank AG ist auch unter den
  // Namen Postbank …, DSL Bank …, FYRST und maxblue tätig.“ (Stand 07.12.2026)
  { name: "Deutsche Bank", banken: ["Deutsche Bank", "Postbank", "norisbank", "maxblue"] },
  // consorsbank.de/web/Service/Impressum: „Consorsbank ist eine eingetragene Marke der BNP Paribas S.A. Niederlassung
  // Deutschland“; dasselbe Impressum nennt DAB BNP Paribas mit BIC DABBDEMMXXX (Stand 07.12.2026)
  { name: "BNP Paribas", banken: ["Consorsbank", "DAB BNP Paribas"] },
];

/** Gruppe einer Bank ({name, banken}) oder null. */
export function bankGroup(s) {
  const k = bankKey(s);
  if (!k) return null;
  return GRUPPEN.find((g) => g.banken.some((b) => bankKey(b) === k)) || null;
}

/** Die anderen Banken derselben Gruppe (leer, wenn keine Gruppe bekannt ist). */
export function siblings(s) {
  const g = bankGroup(s), k = bankKey(s);
  return g ? g.banken.filter((b) => bankKey(b) !== k) : [];
}
