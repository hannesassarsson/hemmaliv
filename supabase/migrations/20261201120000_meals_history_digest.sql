-- Recept och anteckningar per rätt
ALTER TABLE public.meal_ideas
  ADD COLUMN IF NOT EXISTS recipe_url text,
  ADD COLUMN IF NOT EXISTS notes text;

-- Köphistorik: uppdateras av en trigger när en vara bockas av, används för förslag i handlarlistan.
CREATE TABLE IF NOT EXISTS public.shopping_history (
  key text PRIMARY KEY,
  text text NOT NULL,
  times integer NOT NULL DEFAULT 1,
  last_bought timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.shopping_history ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.shopping_history FROM anon;
GRANT SELECT, DELETE ON public.shopping_history TO authenticated;
GRANT ALL ON public.shopping_history TO service_role;
DROP POLICY IF EXISTS "hemma medlemmar" ON public.shopping_history;
CREATE POLICY "hemma medlemmar" ON public.shopping_history
  FOR ALL TO authenticated
  USING ((SELECT public.hemma_ar_medlem()))
  WITH CHECK ((SELECT public.hemma_ar_medlem()));

CREATE OR REPLACE FUNCTION public.record_shopping_history()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.done AND NOT COALESCE(OLD.done, false) AND btrim(NEW.text) <> '' THEN
    INSERT INTO public.shopping_history AS h (key, text, times, last_bought)
    VALUES (lower(btrim(NEW.text)), btrim(NEW.text), 1, now())
    ON CONFLICT (key) DO UPDATE
      SET times = h.times + 1, last_bought = now(), text = EXCLUDED.text;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.record_shopping_history() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS record_shopping_history ON public.shopping_items;
CREATE TRIGGER record_shopping_history
  AFTER UPDATE OF done ON public.shopping_items
  FOR EACH ROW EXECUTE FUNCTION public.record_shopping_history();

-- Startdata från det som redan finns på listan
INSERT INTO public.shopping_history (key, text, times, last_bought)
SELECT lower(btrim(text)), min(btrim(text)), count(*), max(created_at)
FROM public.shopping_items
WHERE btrim(text) <> ''
GROUP BY lower(btrim(text))
ON CONFLICT (key) DO NOTHING;

-- Söndagssummeringen skickas en gång per vecka
CREATE TABLE IF NOT EXISTS public.hemma_digest (
  week_start date PRIMARY KEY,
  sent_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.hemma_digest ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.hemma_digest FROM anon, authenticated;
GRANT ALL ON public.hemma_digest TO service_role;
