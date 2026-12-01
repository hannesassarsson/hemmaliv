-- Aktivitetslogg: fylls av triggers när varor/uppgifter läggs till eller bockas av.
CREATE TABLE IF NOT EXISTS public.hemma_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor text NOT NULL,
  kind text NOT NULL,
  text text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  notified_at timestamptz
);
CREATE INDEX IF NOT EXISTS hemma_events_created_idx ON public.hemma_events (created_at DESC);
ALTER TABLE public.hemma_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.hemma_events FROM anon;
GRANT SELECT ON public.hemma_events TO authenticated;
GRANT ALL ON public.hemma_events TO service_role;
DROP POLICY IF EXISTS "hemma medlemmar" ON public.hemma_events;
CREATE POLICY "hemma medlemmar" ON public.hemma_events
  FOR SELECT TO authenticated USING ((SELECT public.hemma_ar_medlem()));

CREATE OR REPLACE FUNCTION public.log_hemma_event()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  list text := CASE WHEN TG_TABLE_NAME = 'shopping_items' THEN 'shopping' ELSE 'todo' END;
BEGIN
  -- Återställda rader (ångra) behåller sitt gamla created_at och loggas inte som nya.
  IF TG_OP = 'INSERT' AND NEW.added_by IS NOT NULL AND NEW.created_at > now() - interval '1 minute' THEN
    INSERT INTO public.hemma_events (actor, kind, text) VALUES (NEW.added_by, list || '_added', NEW.text);
  ELSIF TG_OP = 'UPDATE' AND NEW.done AND NOT OLD.done AND NEW.completed_by IS NOT NULL THEN
    INSERT INTO public.hemma_events (actor, kind, text) VALUES (NEW.completed_by, list || '_done', NEW.text);
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.log_hemma_event() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS log_hemma_event ON public.shopping_items;
CREATE TRIGGER log_hemma_event AFTER INSERT OR UPDATE OF done ON public.shopping_items
  FOR EACH ROW EXECUTE FUNCTION public.log_hemma_event();
DROP TRIGGER IF EXISTS log_hemma_event ON public.todo_items;
CREATE TRIGGER log_hemma_event AFTER INSERT OR UPDATE OF done ON public.todo_items
  FOR EACH ROW EXECUTE FUNCTION public.log_hemma_event();

-- Personliga inställningar: notiser om den andras aktivitet och nyckel för Siri-genvägen.
CREATE TABLE IF NOT EXISTS public.hemma_settings (
  person text PRIMARY KEY CHECK (person IN ('Hannes', 'Elvira')),
  notify_activity boolean NOT NULL DEFAULT false,
  quick_add_token text UNIQUE
);
INSERT INTO public.hemma_settings (person) VALUES ('Hannes'), ('Elvira') ON CONFLICT DO NOTHING;
ALTER TABLE public.hemma_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.hemma_settings FROM anon;
GRANT SELECT, UPDATE ON public.hemma_settings TO authenticated;
GRANT ALL ON public.hemma_settings TO service_role;
DROP POLICY IF EXISTS "egna inställningar" ON public.hemma_settings;
CREATE POLICY "egna inställningar" ON public.hemma_settings
  FOR ALL TO authenticated
  USING (person = (SELECT public.hemma_person()))
  WITH CHECK (person = (SELECT public.hemma_person()));

-- Återkommande uppgifter med intervall
ALTER TABLE public.todo_items
  ADD COLUMN IF NOT EXISTS repeat_interval text
  CHECK (repeat_interval IN ('day', 'week', '2weeks', 'month'));

-- Garantier/försäkringar som går ut
ALTER TABLE public.documents
  ADD COLUMN IF NOT EXISTS expires_on date,
  ADD COLUMN IF NOT EXISTS expiry_notified_at timestamptz;
