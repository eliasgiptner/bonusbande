// Spielt supabase/ausfuehren.sql zweimal als EINE Abfrage ein, wie der Supabase SQL Editor.
import fs from "node:fs";
import pg from "pg";
const c = new pg.Client({ database: process.argv[2] });
await c.connect();
const sql = fs.readFileSync("supabase/ausfuehren.sql", "utf8");
try {
  await c.query(sql);
  await c.query(sql);
  console.log("ok: Sammeldatei läuft in einem Rutsch, auch zweimal");
} catch (e) {
  console.log("FEHLER: Sammeldatei: " + e.message);
} finally {
  await c.end();
}
