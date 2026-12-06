import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const { senderOf } = await import('./email');

describe('expéditeur', () => {
  it("garde toujours l'adresse du compte SMTP, même si MAIL_FROM en donne une autre", () => {
    expect(senderOf('MoMoLy <contact@momoly.site>', 'tontinier@momoly.site')).toEqual({ name: 'MoMoLy', address: 'tontinier@momoly.site' });
    expect(senderOf('"Tontinier" <tontinier@momoly.site>', 'tontinier@momoly.site')).toEqual({ name: 'Tontinier', address: 'tontinier@momoly.site' });
  });
  it('nom par défaut si MAIL_FROM est vide ou ne contient qu’une adresse', () => {
    expect(senderOf(undefined, 'tontinier@momoly.site').name).toBe('Tontinier');
    expect(senderOf('contact@momoly.site', 'tontinier@momoly.site').name).toBe('Tontinier');
  });
  it('nettoie le nom (pas de retour à la ligne ni de caractères d’en-tête)', () => {
    const { name } = senderOf('Tontinier\r\nX-Test: 1', 'a@b.cd');
    expect(name).not.toMatch(/[\r\n:]/);
    expect(name.startsWith('Tontinier')).toBe(true);
  });
});
