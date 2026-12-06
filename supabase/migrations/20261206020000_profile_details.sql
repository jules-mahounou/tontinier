/*
# Profil : informations facultatives du collecteur

Toutes facultatives, à compléter quand il le veut depuis la page Profil.
Elles serviront notamment sur les reçus remis aux clients.
- business_name    : nom de la tontine / de l'activité
- whatsapp         : numéro WhatsApp (si différent du téléphone)
- momo_number      : numéro Mobile Money pour recevoir des versements
- city, area       : ville, quartier ou zone de collecte
- address          : adresse ou repère (marché, boutique…)
- collection_hours : jours et heures de passage (« Lun–Sam, 7 h–12 h »)
- receipt_note     : court message imprimé sur les reçus

Mêmes règles que le reste : longueurs bornées, numéros filtrés. Les droits et
la RLS de la table s'appliquent tels quels (chacun ne voit que son profil).
*/

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS business_name    text CHECK (business_name IS NULL OR char_length(business_name) <= 80),
  ADD COLUMN IF NOT EXISTS whatsapp         text CHECK (whatsapp IS NULL OR whatsapp ~ '^\+?[0-9 ]{6,20}$'),
  ADD COLUMN IF NOT EXISTS momo_number      text CHECK (momo_number IS NULL OR momo_number ~ '^\+?[0-9 ]{6,20}$'),
  ADD COLUMN IF NOT EXISTS city             text CHECK (city IS NULL OR char_length(city) <= 60),
  ADD COLUMN IF NOT EXISTS area             text CHECK (area IS NULL OR char_length(area) <= 80),
  ADD COLUMN IF NOT EXISTS address          text CHECK (address IS NULL OR char_length(address) <= 160),
  ADD COLUMN IF NOT EXISTS collection_hours text CHECK (collection_hours IS NULL OR char_length(collection_hours) <= 80),
  ADD COLUMN IF NOT EXISTS receipt_note     text CHECK (receipt_note IS NULL OR char_length(receipt_note) <= 200);
