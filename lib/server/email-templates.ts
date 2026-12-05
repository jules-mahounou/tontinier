/**
 * Modèles d'e-mails Tontinier (HTML compatible messageries : tableaux et styles
 * en ligne) + version texte. Sobres : blanc, noir et l'orange du logo.
 */

const SITE = (process.env.NEXT_PUBLIC_SITE_URL || 'https://tontine.momoly.site').replace(/\/$/, '');
const ORANGE = '#F15A24';

export interface Mail {
  subject: string;
  html: string;
  text: string;
}

export const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

function layout(title: string, body: string): string {
  return `<!doctype html>
<html lang="fr">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><title>${escapeHtml(title)}</title></head>
<body style="margin:0;padding:0;background:#f4f4f4;font-family:Arial,Helvetica,sans-serif;color:#0a0a0a;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f4;padding:24px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:18px;overflow:hidden;">
        <tr><td style="background:${ORANGE};padding:22px 28px;">
          <table role="presentation" cellpadding="0" cellspacing="0"><tr>
            <td style="padding-right:10px;"><img src="${SITE}/brand/logo-white.png" height="34" alt="" style="display:block;height:34px;width:auto;"></td>
            <td style="font-size:20px;font-weight:bold;color:#ffffff;">Tontinier</td>
          </tr></table>
        </td></tr>
        <tr><td style="padding:30px 28px;font-size:15px;line-height:1.6;">${body}</td></tr>
        <tr><td style="padding:18px 28px;background:#fafafa;font-size:12px;color:#737373;">
          Tontinier — le carnet digital des collecteurs de tontine · <a href="${SITE}" style="color:${ORANGE};">tontine.momoly.site</a>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

const button = (href: string, label: string) =>
  `<p style="margin:26px 0;"><a href="${escapeHtml(href)}" style="display:inline-block;background:${ORANGE};color:#ffffff;text-decoration:none;font-weight:bold;padding:14px 24px;border-radius:12px;">${escapeHtml(label)}</a></p>`;

function accountEmail(opts: {
  subject: string;
  heading: string;
  /** Texte sûr : les valeurs saisies doivent déjà être échappées */
  intro: string;
  link?: string;
  cta?: string;
  code?: string;
  note: string;
}): Mail {
  const html = layout(
    opts.subject,
    `<p style="margin:0 0 12px;font-size:19px;font-weight:bold;">${escapeHtml(opts.heading)}</p>
     <p style="margin:0 0 12px;">${opts.intro}</p>
     ${opts.link && opts.cta ? button(opts.link, opts.cta) : ''}
     ${opts.code ? `<p style="margin:26px 0;font-size:30px;font-weight:bold;letter-spacing:6px;">${escapeHtml(opts.code)}</p>` : ''}
     <p style="margin:0;color:#525252;font-size:13px;">${escapeHtml(opts.note)}</p>
     ${
       opts.link
         ? `<p style="margin:16px 0 0;color:#a3a3a3;font-size:12px;word-break:break-all;">Si le bouton ne marche pas, copiez ce lien dans votre navigateur :<br>${escapeHtml(opts.link)}</p>`
         : ''
     }`
  );
  const strip = (s: string) =>
    s
      .replace(/<[^>]+>/g, '')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&amp;/g, '&');
  const text = [
    opts.heading,
    '',
    strip(opts.intro),
    '',
    opts.link ? `${opts.cta} : ${opts.link}` : '',
    opts.code ? `Code : ${opts.code}` : '',
    '',
    opts.note,
    '— Tontinier',
  ]
    .filter((l, i, a) => l !== '' || a[i - 1] !== '')
    .join('\n');
  return { subject: opts.subject, html, text };
}

export function confirmSignupEmail(link: string, email: string): Mail {
  return accountEmail({
    subject: 'Confirmez votre compte Tontinier',
    heading: 'Plus qu’une étape',
    intro: `Confirmez l’adresse <b>${escapeHtml(email)}</b> pour activer votre compte et ouvrir votre carnet.`,
    link,
    cta: 'Confirmer mon compte',
    note: 'Ouvrez ce lien sur le téléphone où vous vous êtes inscrit. Si vous n’avez pas créé de compte Tontinier, ignorez cet e-mail.',
  });
}

export function resetPasswordEmail(link: string, email: string): Mail {
  return accountEmail({
    subject: 'Choisissez un nouveau mot de passe Tontinier',
    heading: 'Mot de passe oublié ?',
    intro: `Vous avez demandé à changer le mot de passe du compte <b>${escapeHtml(email)}</b>. Touchez le bouton pour en choisir un nouveau.`,
    link,
    cta: 'Choisir un nouveau mot de passe',
    note: 'Ce lien ne fonctionne qu’une fois et expire rapidement. Si vous n’êtes pas à l’origine de cette demande, ignorez cet e-mail : votre mot de passe actuel reste valable.',
  });
}

export function emailChangeEmail(link: string, newEmail: string): Mail {
  return accountEmail({
    subject: 'Confirmez votre nouvelle adresse e-mail',
    heading: 'Changement d’adresse e-mail',
    intro: `Confirmez que <b>${escapeHtml(newEmail)}</b> devient l’adresse de votre compte Tontinier.`,
    link,
    cta: 'Confirmer cette adresse',
    note: 'Si vous n’avez pas demandé ce changement, ignorez cet e-mail et changez votre mot de passe.',
  });
}

export function magicLinkEmail(link: string): Mail {
  return accountEmail({
    subject: 'Votre lien de connexion Tontinier',
    heading: 'Connexion à Tontinier',
    intro: 'Touchez le bouton pour vous connecter à votre carnet.',
    link,
    cta: 'Me connecter',
    note: 'Ce lien ne fonctionne qu’une fois. Si vous n’avez rien demandé, ignorez cet e-mail.',
  });
}

export function verificationCodeEmail(code: string): Mail {
  return accountEmail({
    subject: 'Votre code de vérification Tontinier',
    heading: 'Code de vérification',
    intro: 'Saisissez ce code dans Tontinier pour confirmer votre action :',
    code,
    note: 'Ne communiquez ce code à personne. Si vous n’avez rien demandé, ignorez cet e-mail.',
  });
}
