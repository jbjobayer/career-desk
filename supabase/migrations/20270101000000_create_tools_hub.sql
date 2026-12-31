-- Career Desk — Supabase Migration: টুলস হাব (Tools Hub User Preferences, Favorites, Recent Tools & Career Organizers)
-- Apply this script in Supabase Dashboard -> SQL Editor -> New query -> Run.
-- Safe and idempotent: stores user-scoped Favorites, Recent Tools, Admit Card Organizer entries, and Exam Countdowns.

CREATE TABLE IF NOT EXISTS public.tool_preferences (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  favorites jsonb NOT NULL DEFAULT '[]'::jsonb,
  recent_tools jsonb NOT NULL DEFAULT '[]'::jsonb,
  admit_cards jsonb NOT NULL DEFAULT '[]'::jsonb,
  countdowns jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now())
);

CREATE OR REPLACE FUNCTION public.handle_tool_preferences_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := timezone('utc', now());
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_tool_preferences_updated_at ON public.tool_preferences;
CREATE TRIGGER trg_tool_preferences_updated_at
  BEFORE UPDATE ON public.tool_preferences
  FOR EACH ROW EXECUTE FUNCTION public.handle_tool_preferences_updated_at();

REVOKE ALL ON TABLE public.tool_preferences FROM anon;
REVOKE ALL ON TABLE public.tool_preferences FROM public;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.tool_preferences TO authenticated;

ALTER TABLE public.tool_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tool_preferences FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own tool preferences" ON public.tool_preferences;
CREATE POLICY "Users manage own tool preferences"
  ON public.tool_preferences FOR ALL TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);
