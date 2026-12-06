import 'server-only';
import nodemailer from 'nodemailer';

/**
 * Envoi d'e-mails (serveur uniquement) via le SMTP de momoly.site chez LWS,
 * comme MoMoLy. Supabase n'envoie rien lui-même : voir app/api/auth/send-email.
 *
 * Variables (Vercel + .env.local, jamais dans le code) :
 *   SMTP_HOST=mail67.lwspanel.com   SMTP_PORT=465   SMTP_USER=tontinier@momoly.site   SMTP_PASSWORD=…
 *   MAIL_FROM="Tontinier <tontinier@momoly.site>"
 */

export interface SendEmailParams {
  to: string;
  subject: string;
  text: string;
  html: string;
}

/** Valeur d'environnement nettoyée (espaces ou guillemets collés par erreur dans Vercel). */
const env = (name: string) => process.env[name]?.trim().replace(/^(["'])([\s\S]*)\1$/, '$2') || undefined;

type Transporter = ReturnType<typeof nodemailer.createTransport>;
let transporter: Transporter | null = null;

function getTransporter(): Transporter {
  if (!transporter) {
    const port = Number(env('SMTP_PORT') || 465);
    transporter = nodemailer.createTransport({
      host: env('SMTP_HOST'),
      port,
      secure: port === 465, // 465 : SSL direct ; 587 : STARTTLS obligatoire
      requireTLS: port !== 465,
      tls: { rejectUnauthorized: true, minVersion: 'TLSv1.2' },
      auth: { user: env('SMTP_USER'), pass: env('SMTP_PASSWORD') },
      // Délais courts : une fonction serverless ne doit pas rester bloquée
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
      // Le contenu est toujours fourni en texte : jamais de lecture de fichier ni d'URL
      disableFileAccess: true,
      disableUrlAccess: true,
    });
  }
  return transporter;
}

/**
 * Expéditeur : l'adresse est TOUJOURS celle du compte SMTP (LWS refuse d'envoyer au nom
 * d'une autre boîte : « Sender address rejected: not owned by user »). MAIL_FROM ne
 * fournit que le nom affiché ; une adresse qu'il contiendrait est ignorée.
 */
export function senderOf(mailFrom: string | undefined, smtpUser: string): { name: string; address: string } {
  const display = (mailFrom ?? '').replace(/<[^>]*>/g, '');
  if (display.includes('@')) return { name: 'Tontinier', address: smtpUser };
  const raw = display.replace(/[^\p{L}\p{N} .'-]/gu, ' ').replace(/\s+/g, ' ').trim();
  const name = raw ? raw.slice(0, 60) : 'Tontinier';
  return { name, address: smtpUser };
}

export function emailConfigured(): boolean {
  return !!(env('SMTP_HOST') && env('SMTP_USER') && env('SMTP_PASSWORD'));
}

export async function sendEmail(params: SendEmailParams): Promise<void> {
  if (!emailConfigured()) throw new Error('SMTP non configuré (SMTP_HOST / SMTP_USER / SMTP_PASSWORD)');
  // Une seule adresse, sans retour à la ligne : pas d'injection d'en-tête
  if (!/^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/.test(params.to) || params.to.length > 254) {
    throw new Error('Adresse de destination invalide');
  }
  await getTransporter().sendMail({
    from: senderOf(env('MAIL_FROM'), env('SMTP_USER')!),
    to: params.to,
    subject: params.subject.replace(/[\r\n]+/g, ' '),
    text: params.text,
    html: params.html,
  });
}
