-- The timer: 02:05 and, if that one failed, 03:05 Baku time. Supabase only (pg_cron, pg_net, storage).
INSERT INTO storage.buckets (id, name, public, file_size_limit) VALUES ('backups', 'backups', false, 52428800) ON CONFLICT (id) DO NOTHING;
CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;
-- lucemoon_ops.request('backup') is what the timer calls; request('backup','now') makes one at once;
-- request('restore','db/<file>') puts a copy into the schema lucemoon_restore for checking.
CREATE OR REPLACE FUNCTION lucemoon_ops.request(kind TEXT, arg TEXT DEFAULT NULL) RETURNS BIGINT LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE ticket TEXT := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
BEGIN
  DELETE FROM lucemoon_ops.jobs j WHERE j.created_at < now() - interval '1 day';
  DELETE FROM cron.job_run_details d WHERE d.end_time < now() - interval '30 days';
  INSERT INTO lucemoon_ops.jobs (ticket_hash, kind, arg) VALUES (encode(sha256(convert_to(ticket, 'UTF8')), 'hex'), request.kind, request.arg);
  RETURN net.http_post(url := 'https://hbpxfxssjvrmxoooyouw.supabase.co/functions/v1/api/ops/run', body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-lm-ticket', ticket), timeout_milliseconds := 120000);
END $$;
REVOKE ALL ON FUNCTION lucemoon_ops.request(TEXT, TEXT) FROM PUBLIC;
SELECT cron.schedule('lucemoon-daily-copy', '5 22,23 * * *', $$SELECT lucemoon_ops.request('backup')$$);
