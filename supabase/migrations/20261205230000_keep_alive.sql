/*
# Anti-pause

Le plan gratuit de Supabase met le projet en pause après 7 jours sans activité.
Une GitHub Action appelle cette fonction tous les 3 jours.

Sécurité : la fonction ne lit AUCUNE table, ne prend aucun paramètre et ne
renvoie que l'heure du serveur. C'est la seule chose qu'un visiteur non
connecté (anon) peut exécuter.
*/

CREATE OR REPLACE FUNCTION public.keep_alive()
RETURNS timestamptz
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$ SELECT now() $$;

REVOKE ALL ON FUNCTION public.keep_alive() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.keep_alive() TO anon, authenticated;
