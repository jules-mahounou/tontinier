/*
# Profils manquants

Les comptes créés avant l'installation du schéma (ou du trigger d'inscription)
n'ont pas de ligne dans `profiles`. Sans elle, leurs clients ne peuvent pas être
enregistrés (clé étrangère). On les crée une fois, avec le nom et le téléphone
de l'inscription s'ils sont valides. Sans effet sur les profils existants.
*/

INSERT INTO public.profiles (id, full_name, phone)
SELECT
  u.id,
  left(btrim(coalesce(u.raw_user_meta_data ->> 'full_name', '')), 80),
  CASE
    WHEN btrim(coalesce(u.raw_user_meta_data ->> 'phone', '')) ~ '^\+?[0-9 ]{6,20}$'
      THEN btrim(u.raw_user_meta_data ->> 'phone')
  END
FROM auth.users u
ON CONFLICT (id) DO NOTHING;
