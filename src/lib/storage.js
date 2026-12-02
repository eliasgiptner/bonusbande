/* Speichern im Browser, robust gegen volle Speicher, private Fenster und kaputte Daten. */

export function readJSON(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    console.warn("Gespeicherte Daten nicht lesbar:", key, e);
    return null;
  }
}

/** Gibt true zurück, wenn gespeichert wurde. Bei false sollte die App den Nutzer warnen. */
export function writeJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (e) {
    console.warn("Speichern fehlgeschlagen:", key, e);
    return false;
  }
}

/** Kopie des letzten funktionierenden Stands, bevor eine Migration oder ein Import ihn ändert. */
export function keepBackup(key) {
  try {
    const raw = localStorage.getItem(key);
    if (raw) localStorage.setItem(key + "-backup", raw);
  } catch (e) { /* egal, nur Absicherung */ }
}

/** Prüft grob, ob eine Import-Datei wie ein Bonusbande-Stand aussieht. */
export function validState(s) {
  return !!s && typeof s === "object" && !Array.isArray(s)
    && Array.isArray(s.items) && Array.isArray(s.pool)
    && !!s.profile && typeof s.profile === "object";
}

/** Datei zum Herunterladen anbieten. */
export function downloadJSON(name, data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
