import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Webhook } from 'standardwebhooks';

// Pas d'envoi réel : on capture les e-mails
const sent: { to: string; subject: string; html: string; text: string }[] = [];
vi.mock('@/lib/server/email', () => ({
  sendEmail: vi.fn(async (m: { to: string; subject: string; html: string; text: string }) => {
    sent.push(m);
  }),
}));

const SECRET_B64 = Buffer.from('secret-de-test-tontinier-32-oct!').toString('base64');
process.env.SEND_EMAIL_HOOK_SECRET = `v1,whsec_${SECRET_B64}`;
process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://projet.supabase.co';
process.env.NEXT_PUBLIC_SITE_URL = 'https://tontine.momoly.site';

const { POST } = await import('./route');

function signedRequest(body: unknown, secret = SECRET_B64, at = new Date()) {
  const raw = JSON.stringify(body);
  const id = 'msg_test';
  const signature = new Webhook(secret).sign(id, at, raw);
  return new Request('https://tontine.momoly.site/api/auth/send-email', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'webhook-id': id,
      'webhook-timestamp': String(Math.floor(at.getTime() / 1000)),
      'webhook-signature': signature,
    },
    body: raw,
  });
}

const payload = (type: string, redirect = 'https://tontine.momoly.site/nouveau-mot-de-passe', email = 'collecteur@example.com') => ({
  user: { email },
  email_data: {
    token: '123456',
    token_hash: 'pkce_hash-abc',
    redirect_to: redirect,
    email_action_type: type,
    site_url: 'https://tontine.momoly.site',
  },
});

describe('Send Email Hook', () => {
  beforeEach(() => {
    sent.length = 0;
  });

  it('refuse un appel non signé', async () => {
    const res = await POST(new Request('https://tontine.momoly.site/api/auth/send-email', { method: 'POST', body: '{}' }));
    expect(res.status).toBe(401);
    expect(sent).toHaveLength(0);
  });

  it('refuse un appel signé avec un autre secret', async () => {
    const other = Buffer.from('un-autre-secret-de-32-octets-xx!').toString('base64');
    expect((await POST(signedRequest(payload('recovery'), other))).status).toBe(401);
    expect(sent).toHaveLength(0);
  });

  it('refuse un appel rejoué (signature trop ancienne)', async () => {
    const old = new Date(Date.now() - 60 * 60 * 1000);
    expect((await POST(signedRequest(payload('recovery'), SECRET_B64, old))).status).toBe(401);
  });

  it('mot de passe oublié : notre e-mail, avec le lien de vérification Supabase', async () => {
    const res = await POST(signedRequest(payload('recovery')));
    expect(res.status).toBe(200);
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe('collecteur@example.com');
    expect(sent[0].subject).toBe('Choisissez un nouveau mot de passe Tontinier');
    expect(sent[0].html).toContain(
      'https://projet.supabase.co/auth/v1/verify?token=pkce_hash-abc&amp;type=recovery&amp;redirect_to=https%3A%2F%2Ftontine.momoly.site%2Fnouveau-mot-de-passe'
    );
    expect(sent[0].text).toContain('https://projet.supabase.co/auth/v1/verify?token=pkce_hash-abc&type=recovery');
  });

  it('un lien de retour vers un autre site est remplacé par /start', async () => {
    await POST(signedRequest(payload('recovery', 'https://pirate.example/vol')));
    expect(sent[0].html).not.toContain('pirate.example');
    expect(sent[0].html).toContain('redirect_to=https%3A%2F%2Ftontine.momoly.site%2Fstart');
  });

  it("confirmation d'inscription", async () => {
    await POST(signedRequest(payload('signup', 'https://tontine.momoly.site/start')));
    expect(sent[0].subject).toBe('Confirmez votre compte Tontinier');
    expect(sent[0].html).toContain('type=signup');
  });

  it("échappe l'adresse e-mail dans le HTML", async () => {
    await POST(signedRequest(payload('signup', undefined, '"<b>x</b>"@example.com')));
    expect(sent[0].html).not.toContain('<b>x</b>');
  });

  it('code de vérification (réauthentification)', async () => {
    await POST(signedRequest(payload('reauthentication')));
    expect(sent[0].subject).toBe('Votre code de vérification Tontinier');
    expect(sent[0].html).toContain('123456');
  });

  it('refuse un type inconnu', async () => {
    expect((await POST(signedRequest(payload('autre_chose')))).status).toBe(400);
    expect(sent).toHaveLength(0);
  });
});
