/* Hinweis „Benachrichtigungen aktivieren“ für alle, die sie aus haben.
   Höchstens einmal im Monat und insgesamt höchstens PUSH_ASKS-mal, damit es nicht nervt.
   ask = { n: wie oft schon gefragt, last: "JJJJ-MM-TT" der letzten Frage } (im gesicherten Stand: S.pushAsk) */
import { addM, iso } from "./util.js";

export const PUSH_ASKS = 3;

/** Ist der Hinweis heute fällig? */
export function pushAskDue(ask, today) {
  const n = Number((ask || {}).n) || 0, last = (ask || {}).last || "";
  if (n >= PUSH_ASKS) return false;
  if (!last) return true;
  return today >= iso(addM(last, 1));
}

/** Nach dem Zeigen: mitzählen. */
export function pushAskNext(ask, today) {
  return { n: Math.min(PUSH_ASKS, (Number((ask || {}).n) || 0) + 1), last: today };
}
