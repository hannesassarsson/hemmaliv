-- Vad en vara handlas till, t.ex. "Nyårsefterrätt" eller "Tacokväll". Valfritt.
ALTER TABLE public.shopping_items ADD COLUMN IF NOT EXISTS purpose text;
