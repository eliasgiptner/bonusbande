-- Prämio · Zeitplan für Push-Benachrichtigungen
-- Erst ausführen, wenn 0005_push.sql gelaufen ist und die Edge Function "push" veröffentlicht ist.
-- Ausführen: Supabase → SQL Editor → einfügen → Run. Kann gefahrlos mehrfach laufen.
--
-- Braucht die Erweiterungen pg_cron (Zeitpläne) und pg_net (Web-Aufrufe aus der Datenbank).

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Jede Minute: Wenn Nachrichten warten (oder die Schlüssel noch fehlen), die Function anstoßen.
-- Das Kennwort kommt direkt aus der Datenbank und steht nirgends sonst.
select cron.schedule('praemio-push-senden', '* * * * *', $job$
  select net.http_post(
    url := 'https://hykncuqwyactxyailrbi.supabase.co/functions/v1/push',
    headers := jsonb_build_object('Content-Type', 'application/json',
                                  'x-cron-key', (select cron_key from public.push_config where id = 1)),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000)
  where exists (select 1 from public.push_queue where sent_at is null and created_at > now() - interval '1 day')
     or (select public_key from public.push_config where id = 1) is null;
$job$);

-- Jeden Morgen um 7:00 Uhr (UTC, also 8:00 Uhr im Winter und 9:00 Uhr im Sommer in Deutschland):
-- Fristen von heute und morgen einreihen und alte Einträge aufräumen.
select cron.schedule('praemio-push-fristen', '0 7 * * *', $job$
  select public.push_due_reminders();
  select public.push_cleanup();
$job$);

-- Kontrolle: beide Zeilen sollten erscheinen
select jobname, schedule, active from cron.job where jobname like 'praemio-push-%';
