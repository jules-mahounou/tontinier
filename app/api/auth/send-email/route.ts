import { Webhook } from 'standardwebhooks';
import { sendEmail } from '@/lib/server/email';
import {
  confirmSignupEmail,
  emailChangeEmail,
  magicLinkEmail,
  resetPasswordEmail,
  verificationCodeEmail,
  type Mail,
} from '@/lib/server/email-templates';

/**
 * « Send Email Hook » de Supabase Auth : Supabase n'envoie AUCUN e-mail lui-même.
 * Il appelle cette adresse et c'est Tontinier qui envoie, depuis tontinier@momoly.site,
 * avec ses propres modèles.
 *
 * Sécurité :
 * - chaque appel est signé par Supabase (Standard Webhooks, SEND_EMAIL_HOOK_SECRET) ;
 *   un appel non signé, falsifié ou rejoué trop tard est refusé ;
 * - le lien de retour ne peut pointer que vers ce site (sinon : page de démarrage) ;
 * - corps limité en taille.
 */
export const dynamic = 'force-dynamic';

const MAX_BODY = 64 * 1024;

interface HookPayload {
  user: { email: string; new_email?: string };
  email_data: {
    token: string;
    token_hash: string;
    redirect_to: string;
    email_action_type: string;
    site_url: string;
    token_new?: string;
    token_hash_new?: string;
  };
}

/** Réponse d'erreur au format attendu par Supabase. */
const fail = (status: number, message: string) => Response.json({ error: { http_code: status, message } }, { status });

function siteOrigin(): string {
  return new URL(process.env.NEXT_PUBLIC_SITE_URL || 'https://tontine.momoly.site').origin;
}

/** Retour vers l'app seulement : toute autre destination est remplacée par /start. */
function safeRedirect(redirectTo: string | undefined): string {
  const origin = siteOrigin();
  try {
    const u = new URL(redirectTo || '');
    if (u.origin === origin) return u.toString();
  } catch {
    /* adresse invalide */
  }
  return `${origin}/start`;
}

/** Lien de vérification Supabase : valide le jeton puis renvoie vers l'app. */
function verifyLink(tokenHash: string, type: string, redirectTo: string) {
  const url = new URL(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/verify`);
  url.searchParams.set('token', tokenHash);
  url.searchParams.set('type', type);
  url.searchParams.set('redirect_to', redirectTo);
  return url.toString();
}

export async function POST(request: Request) {
  const secret = process.env.SEND_EMAIL_HOOK_SECRET;
  if (!secret || !process.env.NEXT_PUBLIC_SUPABASE_URL) return fail(500, 'Hook non configuré');

  const raw = await request.text();
  if (raw.length > MAX_BODY) return fail(413, 'Requête trop grande');

  let payload: HookPayload;
  try {
    const wh = new Webhook(secret.replace(/^v1,whsec_/, ''));
    payload = wh.verify(raw, Object.fromEntries(request.headers)) as HookPayload;
  } catch {
    return fail(401, 'Signature invalide');
  }

  const { user, email_data: d } = payload ?? ({} as HookPayload);
  if (!user?.email || !d?.email_action_type) return fail(400, 'Contenu invalide');

  const redirectTo = safeRedirect(d.redirect_to || d.site_url);
  const type = d.email_action_type;
  const messages: { to: string; mail: Mail }[] = [];

  switch (type) {
    case 'signup':
      messages.push({ to: user.email, mail: confirmSignupEmail(verifyLink(d.token_hash, 'signup', redirectTo), user.email) });
      break;
    case 'recovery':
      messages.push({ to: user.email, mail: resetPasswordEmail(verifyLink(d.token_hash, 'recovery', redirectTo), user.email) });
      break;
    case 'email_change': {
      // Nouvelle adresse à confirmer (et l'ancienne aussi si le changement sécurisé est actif)
      const newEmail = user.new_email || user.email;
      messages.push({
        to: newEmail,
        mail: emailChangeEmail(verifyLink(d.token_hash_new || d.token_hash, 'email_change', redirectTo), newEmail),
      });
      if (d.token_hash_new && user.new_email) {
        messages.push({ to: user.email, mail: emailChangeEmail(verifyLink(d.token_hash, 'email_change', redirectTo), user.new_email) });
      }
      break;
    }
    case 'reauthentication':
      messages.push({ to: user.email, mail: verificationCodeEmail(d.token) });
      break;
    case 'magiclink':
    case 'invite':
    case 'email':
      messages.push({ to: user.email, mail: magicLinkEmail(verifyLink(d.token_hash, type, redirectTo)) });
      break;
    default:
      return fail(400, 'Type d’e-mail non pris en charge');
  }

  try {
    for (const m of messages) await sendEmail({ to: m.to, ...m.mail });
  } catch (e) {
    console.error(`[send-email] Échec de l'envoi (${type})`, e instanceof Error ? e.message : e);
    return fail(500, 'Échec de l’envoi de l’e-mail');
  }
  return Response.json({});
}
