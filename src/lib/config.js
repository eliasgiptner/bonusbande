/* Öffentliche Verbindungsdaten zu Supabase. Beide Werte sind absichtlich öffentlich:
   Was jemand sehen oder ändern darf, regeln die Zugriffsregeln in der Datenbank
   (supabase/migrations). Der geheime service_role-Schlüssel gehört NIE hierher. */
export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || "https://hykncuqwyactxyailrbi.supabase.co";
export const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || "sb_publishable_LHWh72Y9TFcpiLvG88noKw_p93f7CDY";
