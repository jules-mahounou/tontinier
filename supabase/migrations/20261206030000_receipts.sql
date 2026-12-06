/*
# Reçus QR

Le tontinier montre un QR code ; le client le scanne et voit, sans compte, le
reçu de son versement et l'état de sa carte.

## receipt_links
Un lien secret par client (le jeton est tiré au hasard sur le téléphone du
tontinier : 32 caractères base64url ≈ 192 bits, impossible à deviner). Le
tontinier peut le révoquer (revoked_at) ; un nouveau lien remplace alors l'ancien.
RLS : le collecteur ne voit et ne gère que ses liens. Aucun accès anon à la table.

## get_receipt(token, payment)
SEULE porte d'entrée publique. SECURITY DEFINER, search_path vide :
- refuse tout jeton mal formé ou révoqué (même réponse « introuvable ») ;
- ne renvoie QUE le client du lien : son cycle en cours, ses versements de ce
  cycle, ses 5 dernières remises, et les informations publiques du tontinier ;
- le versement demandé (payment) n'est renvoyé que s'il appartient à ce client ;
- jamais : les autres clients, les identifiants internes du collecteur, l'audit.
*/

CREATE TABLE public.receipt_links (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  collector_id  uuid NOT NULL DEFAULT auth.uid(),
  client_id     uuid NOT NULL,
  token         text NOT NULL UNIQUE CHECK (token ~ '^[A-Za-z0-9_-]{32,64}$'),
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  revoked_at    timestamptz,
  deleted_at    timestamptz,
  FOREIGN KEY (client_id, collector_id) REFERENCES public.clients (id, collector_id) ON DELETE CASCADE
);

CREATE INDEX receipt_links_collector_updated ON public.receipt_links (collector_id, updated_at);
CREATE INDEX receipt_links_client ON public.receipt_links (client_id);

-- Le jeton ne change jamais (un lien partagé reste le même) ; le client non plus
CREATE OR REPLACE FUNCTION public.guard_receipt_link()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.token IS DISTINCT FROM OLD.token OR NEW.client_id IS DISTINCT FROM OLD.client_id THEN
    RAISE EXCEPTION 'jeton et client non modifiables' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER a_guard BEFORE INSERT OR UPDATE ON public.receipt_links FOR EACH ROW EXECUTE FUNCTION public.guard_row();
CREATE TRIGGER a_link BEFORE UPDATE ON public.receipt_links FOR EACH ROW EXECUTE FUNCTION public.guard_receipt_link();
CREATE TRIGGER b_keep_newest BEFORE UPDATE ON public.receipt_links FOR EACH ROW EXECUTE FUNCTION public.keep_newest_row();

REVOKE ALL ON public.receipt_links FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.receipt_links TO authenticated;

ALTER TABLE public.receipt_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.receipt_links FORCE ROW LEVEL SECURITY;

CREATE POLICY receipt_links_select ON public.receipt_links FOR SELECT TO authenticated
  USING (collector_id = (SELECT auth.uid()));
CREATE POLICY receipt_links_insert ON public.receipt_links FOR INSERT TO authenticated
  WITH CHECK (collector_id = (SELECT auth.uid()));
CREATE POLICY receipt_links_update ON public.receipt_links FOR UPDATE TO authenticated
  USING (collector_id = (SELECT auth.uid())) WITH CHECK (collector_id = (SELECT auth.uid()));

-- ============================================================
-- Lecture publique d'un reçu
-- ============================================================

CREATE OR REPLACE FUNCTION public.get_receipt(p_token text, p_payment uuid DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_link    public.receipt_links%ROWTYPE;
  v_client  public.clients%ROWTYPE;
  v_profile public.profiles%ROWTYPE;
  v_payment jsonb;
BEGIN
  IF p_token IS NULL OR p_token !~ '^[A-Za-z0-9_-]{32,64}$' THEN
    RETURN jsonb_build_object('ok', false);
  END IF;

  SELECT * INTO v_link FROM public.receipt_links
   WHERE token = p_token AND revoked_at IS NULL AND deleted_at IS NULL;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false);
  END IF;

  SELECT * INTO v_client FROM public.clients
   WHERE id = v_link.client_id AND collector_id = v_link.collector_id AND deleted_at IS NULL;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false);
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_link.collector_id;

  IF p_payment IS NOT NULL THEN
    SELECT jsonb_build_object('amount', p.amount, 'paid_on', p.paid_on, 'created_at', p.created_at)
      INTO v_payment
      FROM public.payments p
     WHERE p.id = p_payment AND p.client_id = v_client.id AND p.deleted_at IS NULL;
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'today', (now() AT TIME ZONE 'Africa/Porto-Novo')::date,
    'collector', jsonb_build_object(
      'full_name', v_profile.full_name,
      'phone', v_profile.phone,
      'business_name', v_profile.business_name,
      'whatsapp', v_profile.whatsapp,
      'momo_number', v_profile.momo_number,
      'city', v_profile.city,
      'area', v_profile.area,
      'address', v_profile.address,
      'collection_hours', v_profile.collection_hours,
      'receipt_note', v_profile.receipt_note
    ),
    'client', jsonb_build_object(
      'full_name', v_client.full_name,
      'daily_amount', v_client.daily_amount,
      'cycle_days', v_client.cycle_days,
      'cycle_start', v_client.cycle_start
    ),
    'payment', v_payment,
    'payments', coalesce((
      SELECT jsonb_agg(jsonb_build_object('amount', p.amount, 'paid_on', p.paid_on) ORDER BY p.paid_on, p.created_at)
        FROM public.payments p
       WHERE p.client_id = v_client.id AND p.deleted_at IS NULL AND p.paid_on >= v_client.cycle_start
    ), '[]'::jsonb),
    'payouts', coalesce((
      SELECT jsonb_agg(x ORDER BY x->>'paid_on' DESC)
        FROM (
          SELECT jsonb_build_object('amount', o.amount, 'commission', o.commission, 'paid_on', o.paid_on) AS x
            FROM public.payouts o
           WHERE o.client_id = v_client.id AND o.deleted_at IS NULL
           ORDER BY o.paid_on DESC
           LIMIT 5
        ) last_payouts
    ), '[]'::jsonb)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_receipt(text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_receipt(text, uuid) TO anon, authenticated;
