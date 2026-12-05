/*
# Profil : téléphone saisi à l'inscription

L'inscription envoie le nom et le téléphone dans les métadonnées du compte.
Le trigger d'inscription les copie dans `profiles`. Un téléphone mal formé est
ignoré (le profil est quand même créé) ; le nom est coupé à 80 caractères.
*/

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_phone text := btrim(coalesce(NEW.raw_user_meta_data ->> 'phone', ''));
BEGIN
  IF v_phone !~ '^\+?[0-9 ]{6,20}$' THEN
    v_phone := NULL;
  END IF;

  INSERT INTO public.profiles (id, full_name, phone)
  VALUES (
    NEW.id,
    left(btrim(coalesce(NEW.raw_user_meta_data ->> 'full_name', '')), 80),
    v_phone
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
