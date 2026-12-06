# Sécurité — Tontinier

Tontinier gère l'argent de personnes réelles. La règle : **un collecteur ne peut voir
ou modifier que ses propres données, rien ne s'efface sans trace, et aucun secret
n'est dans l'app.**

## Ce qui est en place

### Base de données (Supabase) — `supabase/migrations/`
| Protection | Comment |
|---|---|
| Isolation entre collecteurs | RLS activée (et forcée sur clients/versements/remises) : `collector_id = auth.uid()` |
| Visiteur non connecté | Aucun droit sur aucune table (`anon` révoqué) |
| Versement sur le client d'un autre | Impossible : clé étrangère composite `(client_id, collector_id)` |
| Effacement | Aucun droit `DELETE` : suppression logique (`deleted_at`) uniquement |
| Champs figés | `id`, `collector_id`, `created_at`, `client_id` d'un versement : non modifiables |
| Données aberrantes | Montants entiers bornés, textes bornés, téléphone filtré, cycle 1–366 j |
| Horloge du téléphone faussée | `updated_at` futur ramené à maintenant |
| Traçabilité | `audit_log` : copie automatique de chaque création/modification, lecture seule, ni modifiable ni effaçable depuis l'app |
| Anti-pause | `keep_alive()` : seule fonction appelable sans connexion, ne lit aucune table |
| Fonctions privilégiées | `SECURITY DEFINER` avec `search_path = ''`, exécution retirée aux rôles publics |

Tout cela est vérifié par `npm run test:sql` (14 tests, dont des tentatives d'attaque).

### App (Next.js PWA)
- **Content-Security-Policy** : scripts, styles, images, connexions limités à l'app et au projet
  Supabase ; pas d'iframe, pas de plugin, pas de formulaire vers un autre site.
- **SRI** : empreinte SHA-256 sur chaque fichier JS.
- En-têtes : HSTS (2 ans), `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy: no-referrer`,
  `Permissions-Policy` (caméra pour l'app seule, le reste coupé), COOP/CORP, `noindex`.
- **Code PIN** par téléphone : PBKDF2-SHA256, 210 000 itérations, sel aléatoire, comparaison en
  temps constant ; 5 erreurs → PIN effacé, mot de passe exigé.
- **Service worker** : ne met en cache que les fichiers de l'app (même origine). Les données et
  jetons Supabase ne passent jamais par ce cache.
- **Validation** des saisies avant enregistrement (mêmes règles que la base).
- Message de connexion neutre (ne révèle pas si un e-mail existe).
- Déconnexion avec effacement des données du téléphone, refusée tant que tout n'est pas sauvegardé.
- Aucun `eval`, aucun `dangerouslySetInnerHTML` (interdits par ESLint).

### E-mails (`app/api/auth/send-email`)
- Supabase n'envoie aucun e-mail : il appelle notre hook, qui envoie depuis tontinier@momoly.site.
- Chaque appel est signé (Standard Webhooks) : non signé, falsifié ou trop ancien → refusé.
- Le lien de retour ne peut viser que tontine.momoly.site ; adresses et textes échappés dans le HTML.
- SMTP en TLS vérifié (1.2 minimum), accès fichiers/URL de nodemailer coupés, version sans faille connue.

### Dépôt
- CI : audit des dépendances, lint, types, tests, tests SQL, détection de secrets, build.
- Dependabot : mises à jour hebdomadaires.
- `.env*` ignorés par git.

## Réglages Supabase à faire à la main (tableau de bord)
1. **Projet dédié** à Tontinier (séparé de MoMoLy) : une fuite d'un côté ne touche pas l'autre.
2. Authentication → Sign In / Providers → Email : laisser les inscriptions ouvertes (le tontinier
   s'inscrit lui-même) mais **garder « Confirm email » activé** : pas de compte sans e-mail vérifié.
   Un compte qui s'inscrit ne voit que ses propres données (RLS), il ne peut rien lire d'autre.
3. Authentication → Passwords : longueur minimale **12**, et activer **« Leaked password protection »**
   (si disponible sur le plan).
4. Authentication → Rate limits : laisser les valeurs par défaut ou les baisser.
5. Authentication → URL Configuration : Site URL `https://tontine.momoly.site` ; Redirect URLs :
   `https://tontine.momoly.site/start` et `https://tontine.momoly.site/nouveau-mot-de-passe` uniquement
   (liens de confirmation d'e-mail et de nouveau mot de passe).
6. Ne jamais copier la clé `service_role` dans Vercel ni dans le dépôt.
7. Database → Backups : vérifier les sauvegardes (plan gratuit : pas de restauration à un instant
   précis — exporter régulièrement si l'activité grossit).

## Limites connues (assumées)
- `script-src 'unsafe-inline'` : nécessaire pour les pages statiques mises en cache hors ligne
  (un nonce imposerait un rendu serveur à chaque visite). Compensé par l'absence de tout contenu
  HTML injecté, SRI et une CSP stricte pour le reste.
- Sur le téléphone, les données sont dans IndexedDB, non chiffrées par l'app : la protection
  repose sur le verrouillage du téléphone et le PIN. Le PIN protège l'accès à l'app, pas le
  stockage du navigateur face à quelqu'un qui aurait le téléphone déverrouillé et des outils
  de développement.

## Signaler une faille
Écrire à tontinier@momoly.site (ne pas ouvrir d'issue publique).

## Reçus QR (page publique /recu)

- Chaque client a un lien secret : jeton aléatoire de 192 bits (`crypto.getRandomValues`), impossible à deviner.
- Le visiteur sans compte n'a accès qu'à la fonction `get_receipt` (SECURITY DEFINER, `search_path` vide) ; la table `receipt_links` lui est fermée.
- La fonction ne renvoie que la carte du client lié au jeton (cycle en cours, 5 dernières remises) et les informations publiques du tontinier. Jamais les autres clients, ni les identifiants internes.
- Jeton faux, mal formé ou révoqué : même réponse « introuvable ». « Changer le QR » désactive l'ancien lien.
- La page est `noindex`, exclue de robots.txt et sert `Referrer-Policy: no-referrer` : le jeton ne fuit pas vers d'autres sites.
