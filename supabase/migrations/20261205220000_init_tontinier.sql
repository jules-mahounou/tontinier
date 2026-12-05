/*
# Tontinier — schéma initial

Un collecteur (tontinier) gère ses clients, enregistre leurs versements et les
remises de fin de cycle. L'app écrit d'abord sur le téléphone (IndexedDB), puis
envoie ici dès qu'il y a du réseau.

## Sécurité
- RLS activée ET forcée sur toutes les tables : un collecteur ne voit et ne
  modifie que SES lignes (`collector_id = auth.uid()`).
- Rôle `anon` (non connecté) : aucun droit sur aucune table.
- Aucune suppression physique possible depuis l'app (pas de droit DELETE) :
  on « supprime » avec `deleted_at`, l'historique reste.
- Clé étrangère composite (client_id, collector_id) : impossible de rattacher
  un versement au client d'un autre collecteur, même en forgeant la requête.
- `id`, `collector_id`, `created_at` (et `client_id` d'un versement) ne peuvent
  plus changer après création.
- Montants entiers en FCFA, bornés ; textes bornés en longueur.
- Journal d'audit en ajout seul : chaque création/modification de client,
  versement ou remise y est copiée. Personne ne peut le modifier ni l'effacer
  depuis l'app — c'est la preuve en cas de litige.
- Horloge du téléphone : une date `updated_at` dans le futur est ramenée à
  maintenant (sinon un téléphone mal réglé bloquerait toute correction).

## Synchronisation
« La modification la plus récente gagne » : une mise à jour plus ancienne que
la ligne stockée est ignorée (trigger keep_newest_row).

## Modèle provisoire (à valider avec le tontinier)
Mise fixe par jour (`daily_amount`), cycle de 31 jours par défaut
(`cycle_days`), la commission du collecteur est enregistrée à la remise.
*/

-- ============================================================
-- Fonctions communes
-- ============================================================

CREATE OR REPLACE FUNCTION public.keep_newest_row()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.updated_at < OLD.updated_at THEN
    RETURN OLD; -- écriture périmée venant d'un autre appareil : on garde l'actuelle
  END IF;
  RETURN NEW;
END;
$$;

-- Bornes de la date envoyée par le téléphone + champs non modifiables
CREATE OR REPLACE FUNCTION public.guard_row()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.updated_at IS NULL OR NEW.updated_at > now() + interval '5 minutes' THEN
    NEW.updated_at := now();
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.created_at IS NULL OR NEW.created_at > now() + interval '5 minutes' THEN
      NEW.created_at := now();
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'id non modifiable' USING ERRCODE = '42501';
  END IF;
  IF NEW.collector_id IS DISTINCT FROM OLD.collector_id THEN
    RAISE EXCEPTION 'collector_id non modifiable' USING ERRCODE = '42501';
  END IF;
  NEW.created_at := OLD.created_at;
  RETURN NEW;
END;
$$;

-- ============================================================
-- Profils collecteurs (1 par compte)
-- ============================================================

CREATE TABLE public.profiles (
  id          uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  full_name   text NOT NULL DEFAULT '' CHECK (char_length(full_name) <= 80),
  phone       text CHECK (phone IS NULL OR phone ~ '^\+?[0-9 ]{6,20}$'),
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION public.guard_profile()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.updated_at IS NULL OR NEW.updated_at > now() + interval '5 minutes' THEN
    NEW.updated_at := now();
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF NEW.id IS DISTINCT FROM OLD.id THEN
      RAISE EXCEPTION 'id non modifiable' USING ERRCODE = '42501';
    END IF;
    NEW.created_at := OLD.created_at;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER profiles_guard BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.guard_profile();
CREATE TRIGGER profiles_keep_newest BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.keep_newest_row();

-- Profil créé automatiquement à l'inscription
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name)
  VALUES (NEW.id, left(coalesce(NEW.raw_user_meta_data ->> 'full_name', ''), 80))
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================================
-- Clients (épargnants)
-- ============================================================

CREATE TABLE public.clients (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  collector_id  uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles (id) ON DELETE CASCADE,
  full_name     text NOT NULL CHECK (char_length(btrim(full_name)) BETWEEN 1 AND 80),
  phone         text CHECK (phone IS NULL OR phone ~ '^\+?[0-9 ]{6,20}$'),
  daily_amount  bigint NOT NULL CHECK (daily_amount > 0 AND daily_amount <= 10000000),
  cycle_days    smallint NOT NULL DEFAULT 31 CHECK (cycle_days BETWEEN 1 AND 366),
  cycle_start   date NOT NULL,
  note          text NOT NULL DEFAULT '' CHECK (char_length(note) <= 500),
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  deleted_at    timestamptz,
  UNIQUE (id, collector_id)
);

CREATE INDEX clients_collector_updated ON public.clients (collector_id, updated_at);

-- ============================================================
-- Versements (cotisations reçues)
-- ============================================================

CREATE TABLE public.payments (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  collector_id  uuid NOT NULL DEFAULT auth.uid(),
  client_id     uuid NOT NULL,
  amount        bigint NOT NULL CHECK (amount > 0 AND amount <= 100000000),
  paid_on       date NOT NULL,
  note          text NOT NULL DEFAULT '' CHECK (char_length(note) <= 500),
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  deleted_at    timestamptz,
  FOREIGN KEY (client_id, collector_id) REFERENCES public.clients (id, collector_id) ON DELETE CASCADE
);

CREATE INDEX payments_collector_updated ON public.payments (collector_id, updated_at);
CREATE INDEX payments_collector_day ON public.payments (collector_id, paid_on);
CREATE INDEX payments_client ON public.payments (client_id);

-- ============================================================
-- Remises (le client récupère son épargne en fin de cycle)
-- ============================================================

CREATE TABLE public.payouts (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  collector_id  uuid NOT NULL DEFAULT auth.uid(),
  client_id     uuid NOT NULL,
  amount        bigint NOT NULL CHECK (amount > 0 AND amount <= 1000000000),
  commission    bigint NOT NULL DEFAULT 0 CHECK (commission >= 0 AND commission <= 1000000000),
  paid_on       date NOT NULL,
  cycle_start   date NOT NULL,
  note          text NOT NULL DEFAULT '' CHECK (char_length(note) <= 500),
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  deleted_at    timestamptz,
  FOREIGN KEY (client_id, collector_id) REFERENCES public.clients (id, collector_id) ON DELETE CASCADE
);

CREATE INDEX payouts_collector_updated ON public.payouts (collector_id, updated_at);
CREATE INDEX payouts_client ON public.payouts (client_id);

-- Le client d'un versement / d'une remise ne change jamais
CREATE OR REPLACE FUNCTION public.guard_client_link()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.client_id IS DISTINCT FROM OLD.client_id THEN
    RAISE EXCEPTION 'client_id non modifiable' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

-- Triggers (l'ordre alphabétique compte : a_guard avant b_keep_newest)
CREATE TRIGGER a_guard BEFORE INSERT OR UPDATE ON public.clients  FOR EACH ROW EXECUTE FUNCTION public.guard_row();
CREATE TRIGGER a_guard BEFORE INSERT OR UPDATE ON public.payments FOR EACH ROW EXECUTE FUNCTION public.guard_row();
CREATE TRIGGER a_guard BEFORE INSERT OR UPDATE ON public.payouts  FOR EACH ROW EXECUTE FUNCTION public.guard_row();
CREATE TRIGGER a_link  BEFORE UPDATE ON public.payments FOR EACH ROW EXECUTE FUNCTION public.guard_client_link();
CREATE TRIGGER a_link  BEFORE UPDATE ON public.payouts  FOR EACH ROW EXECUTE FUNCTION public.guard_client_link();
CREATE TRIGGER b_keep_newest BEFORE UPDATE ON public.clients  FOR EACH ROW EXECUTE FUNCTION public.keep_newest_row();
CREATE TRIGGER b_keep_newest BEFORE UPDATE ON public.payments FOR EACH ROW EXECUTE FUNCTION public.keep_newest_row();
CREATE TRIGGER b_keep_newest BEFORE UPDATE ON public.payouts  FOR EACH ROW EXECUTE FUNCTION public.keep_newest_row();

-- ============================================================
-- Journal d'audit (ajout seul)
-- ============================================================

CREATE TABLE public.audit_log (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  collector_id  uuid NOT NULL,
  table_name    text NOT NULL,
  row_id        uuid NOT NULL,
  action        text NOT NULL CHECK (action IN ('INSERT', 'UPDATE')),
  actor         uuid,
  old_row       jsonb,
  new_row       jsonb NOT NULL,
  at            timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX audit_log_collector_at ON public.audit_log (collector_id, at);
CREATE INDEX audit_log_row ON public.audit_log (row_id);

CREATE OR REPLACE FUNCTION public.write_audit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  -- Mise à jour ignorée par keep_newest (rien n'a changé) : pas d'entrée
  IF TG_OP = 'UPDATE' AND to_jsonb(NEW) = to_jsonb(OLD) THEN
    RETURN NULL;
  END IF;
  INSERT INTO public.audit_log (collector_id, table_name, row_id, action, actor, old_row, new_row)
  VALUES (
    NEW.collector_id, TG_TABLE_NAME, NEW.id, TG_OP, auth.uid(),
    CASE WHEN TG_OP = 'UPDATE' THEN to_jsonb(OLD) END,
    to_jsonb(NEW)
  );
  RETURN NULL;
END;
$$;

CREATE TRIGGER z_audit AFTER INSERT OR UPDATE ON public.clients  FOR EACH ROW EXECUTE FUNCTION public.write_audit();
CREATE TRIGGER z_audit AFTER INSERT OR UPDATE ON public.payments FOR EACH ROW EXECUTE FUNCTION public.write_audit();
CREATE TRIGGER z_audit AFTER INSERT OR UPDATE ON public.payouts  FOR EACH ROW EXECUTE FUNCTION public.write_audit();

-- ============================================================
-- Droits : rien pour anon, le strict nécessaire pour authenticated
-- ============================================================

REVOKE ALL ON public.profiles, public.clients, public.payments, public.payouts, public.audit_log FROM PUBLIC, anon, authenticated;

GRANT SELECT, INSERT, UPDATE ON public.profiles, public.clients, public.payments, public.payouts TO authenticated;
GRANT SELECT ON public.audit_log TO authenticated;

REVOKE EXECUTE ON FUNCTION public.handle_new_user(), public.write_audit() FROM PUBLIC, anon, authenticated;

-- ============================================================
-- RLS
-- ============================================================

ALTER TABLE public.profiles  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clients   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payouts   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;
-- FORCE : même le propriétaire des tables passe par les règles. Pas sur profiles
-- ni audit_log, qu'écrivent les fonctions SECURITY DEFINER (inscription, audit).
ALTER TABLE public.clients   FORCE ROW LEVEL SECURITY;
ALTER TABLE public.payments  FORCE ROW LEVEL SECURITY;
ALTER TABLE public.payouts   FORCE ROW LEVEL SECURITY;

-- Profil : le sien uniquement (créé par le trigger, donc pas d'INSERT côté app
-- sauf rattrapage pour un compte créé avant le trigger)
CREATE POLICY profiles_select ON public.profiles FOR SELECT TO authenticated
  USING (id = (SELECT auth.uid()));
CREATE POLICY profiles_insert ON public.profiles FOR INSERT TO authenticated
  WITH CHECK (id = (SELECT auth.uid()));
CREATE POLICY profiles_update ON public.profiles FOR UPDATE TO authenticated
  USING (id = (SELECT auth.uid())) WITH CHECK (id = (SELECT auth.uid()));

-- Clients, versements, remises : ceux du collecteur connecté uniquement
CREATE POLICY clients_select ON public.clients FOR SELECT TO authenticated
  USING (collector_id = (SELECT auth.uid()));
CREATE POLICY clients_insert ON public.clients FOR INSERT TO authenticated
  WITH CHECK (collector_id = (SELECT auth.uid()));
CREATE POLICY clients_update ON public.clients FOR UPDATE TO authenticated
  USING (collector_id = (SELECT auth.uid())) WITH CHECK (collector_id = (SELECT auth.uid()));

CREATE POLICY payments_select ON public.payments FOR SELECT TO authenticated
  USING (collector_id = (SELECT auth.uid()));
CREATE POLICY payments_insert ON public.payments FOR INSERT TO authenticated
  WITH CHECK (collector_id = (SELECT auth.uid()));
CREATE POLICY payments_update ON public.payments FOR UPDATE TO authenticated
  USING (collector_id = (SELECT auth.uid())) WITH CHECK (collector_id = (SELECT auth.uid()));

CREATE POLICY payouts_select ON public.payouts FOR SELECT TO authenticated
  USING (collector_id = (SELECT auth.uid()));
CREATE POLICY payouts_insert ON public.payouts FOR INSERT TO authenticated
  WITH CHECK (collector_id = (SELECT auth.uid()));
CREATE POLICY payouts_update ON public.payouts FOR UPDATE TO authenticated
  USING (collector_id = (SELECT auth.uid())) WITH CHECK (collector_id = (SELECT auth.uid()));

-- Audit : lecture seule de son propre journal
CREATE POLICY audit_select ON public.audit_log FOR SELECT TO authenticated
  USING (collector_id = (SELECT auth.uid()));
