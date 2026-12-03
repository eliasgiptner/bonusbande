"""Erzeugt src/lib/banken-regional.js: alle Sparkassen und Genossenschaftsbanken
(Volks-, Raiffeisen-, Sparda-, PSD-Banken usw.) aus dem Bankleitzahlenverzeichnis der Bundesbank.

Quelle: die Bundesbank-Daten, wie sie das Python-Paket "schwifty" mitliefert
(schwifty/bank_registry/generated_de.json). Aufruf:
    pip download --no-deps schwifty -d /tmp/sw && unzip -o /tmp/sw/schwifty-*.whl -d /tmp/sw/x
    python3 scripts/banken-regional.py /tmp/sw/x/schwifty/bank_registry/generated_de.json
"""
import json, re, sys

src = sys.argv[1]
data = json.load(open(src, encoding="utf-8"))
# Nebenstellen, Geschäftsfelder, aufgelöste Institute und Zentralinstitute weglassen
skip = re.compile(r"-alt-|\(alt\)|\bG[Ff]\b|\(G[Ff]|GAA|Zndl|Zw\.?\s|Zweig|\bNdl\b|Niederlassung|Filiale|\bFil\b|Bauspar|"
                  r"^DZ |VR VerbundBank|Clearing|Sonder|Service|ITGK|Gf\.|Spar- u Kreditbank d Bundes", re.I)
out = {}
for x in data:
    if not x.get("primary"):
        continue
    n = re.sub(r"\s+", " ", x["name"]).strip()
    if skip.search(n):
        continue
    if re.search(r"sparkasse", n, re.I):
        g = "s"
    elif x.get("bic", "").startswith("GENO") or re.search(
            r"volksbank|raiffeisen|sparda|\bPSD\b|\bVR[ -]|VR-?Bank|Volks- und|genossenschaft|darlehnskasse", n, re.I):
        g = "g"
    else:
        continue
    out[n] = g
names = sorted(out, key=lambda s: s.lower())
s = [n for n in names if out[n] == "s"]
g = [n for n in names if out[n] == "g"]
js = ("/* Automatisch erzeugt mit scripts/banken-regional.py aus dem Bankleitzahlenverzeichnis der Bundesbank.\n"
      "   Nicht von Hand ändern. S: Sparkassen, G: Genossenschaftsbanken (Volks-, Raiffeisen-, Sparda-, PSD-Banken …). */\n"
      "export const SPARKASSEN = " + json.dumps(s, ensure_ascii=False) + ";\n"
      "export const GENOBANKEN = " + json.dumps(g, ensure_ascii=False) + ";\n")
open("src/lib/banken-regional.js", "w", encoding="utf-8").write(js)
print(len(s), "Sparkassen,", len(g), "Genossenschaftsbanken,", len(js), "Zeichen")
