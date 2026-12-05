# Tontinier

Le carnet digital du collecteur de tontine (« tontinier ») : il enregistre ses clients et
leurs cotisations, et voit en un coup d'œil qui a payé aujourd'hui, qui est en retard,
ce qu'il a encaissé (jour, semaine, mois) et qui doit bientôt récupérer sa cotisation.

PWA Next.js hors ligne d'abord, installable sur iPhone et Android.
Hébergement prévu : **https://tontine.momoly.site**.

> Étape actuelle : page d'accueil, inscription, connexion, mot de passe et code PIN terminés. Le carnet est encore provisoire.

## Fonctionnement

```
Saisie ──► IndexedDB (téléphone) ──► synchro ──► Supabase
              ▲                                     │
              └──────── changements récupérés ◄─────┘
```

- Écriture toujours en local d'abord : instantané, même sans réseau.
- Synchro : à l'ouverture, au retour du réseau, ~1,5 s après chaque saisie, toutes les minutes,
  et quand l'app revient au premier plan (l'iPhone ne synchronise pas en arrière-plan).
- Conflits : la modification la plus récente gagne.

## Modèle de données (provisoire — à valider avec le tontinier)

| Table | Contenu |
|---|---|
| `profiles` | le collecteur |
| `clients` | épargnant : mise journalière, durée du cycle (31 j par défaut), début du cycle |
| `payments` | versements (« marquer payé ») ; un versement peut couvrir plusieurs jours |
| `payouts` | remise de fin de cycle : montant rendu + commission (une mise) |
| `audit_log` | trace automatique de toute création/modification |

Calculs dans `lib/stats.ts` (testés) — à ajuster selon ses vraies règles :
- mise fixe ou variable ?
- cycle de 31 jours, la 31ᵉ mise pour lui ?
- paiement de plusieurs jours d'un coup, rattrapage de retard ?
- avances avant la fin du cycle ?

## Organisation

```
app/            pages : / (accueil), /start (démarrage de l'app), /connexion, /inscription,
                /mot-de-passe-oublie, /nouveau-mot-de-passe, /carnet ; manifest, robots,
                sitemap, image de partage (opengraph-image)
components/     synchro, service worker
lib/
  local-db.ts   base locale (Dexie)
  store.ts      toutes les écritures (validation → base locale)
  sync.ts       envoi / récupération Supabase
  stats.ts      statistiques du carnet
  validation.ts règles de saisie (= contraintes SQL)
  pin.ts        code PIN local
  auth-context  connexion compatible hors ligne
supabase/
  migrations/   schéma + RLS + audit
  tests/        tests SQL (PGlite)
public/         icônes, logos, service worker
```

## Développement

```bash
cp .sample.env .env.local   # renseigner l'URL et la clé anon du projet Supabase
npm install
npm run dev
npm run check               # lint + types + tests + tests SQL
```

## Mise en production

1. **Supabase** : créer un projet dédié. Les migrations sont appliquées par GitHub Actions
   (workflow « Supabase migrations ») : ne PAS les exécuter à la main dans le SQL Editor.
   Faire les réglages listés dans [SECURITY.md](SECURITY.md) (confirmation d'e-mail, mots de passe…).
2. **Vercel** : importer le dépôt, variables (voir `.sample.env`) :
   `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SITE_URL=https://tontine.momoly.site`,
   `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM`, `SEND_EMAIL_HOOK_SECRET`.
   **E-mails** : Supabase n'envoie rien. Supabase → Authentication → Hooks → Send Email → hook **HTTPS**
   vers `https://tontine.momoly.site/api/auth/send-email`, « Generate secret », copier la valeur
   (`v1,whsec_…`) dans `SEND_EMAIL_HOOK_SECRET` sur Vercel, puis redéployer.
3. **Domaine** : Vercel → Settings → Domains → ajouter `tontine.momoly.site`, puis chez le
   registrar de momoly.site, un enregistrement `CNAME tontine → cname.vercel-dns.com`.
4. **GitHub** → Settings → Secrets and variables → Actions → secrets :

   | Secret | Utilisé par | Où le trouver |
   |---|---|---|
   | `SUPABASE_URL` | anti-pause | Project Settings → API |
   | `SUPABASE_ANON_KEY` | anti-pause | Project Settings → API (clé **anon**) |
   | `SUPABASE_ACCESS_TOKEN` | migrations | supabase.com/dashboard/account/tokens |
   | `SUPABASE_PROJECT_ID` | migrations | les 20 caractères de `https://xxxx.supabase.co` |
   | `SUPABASE_DB_PASSWORD` | migrations | mot de passe de la base (Project Settings → Database) |

   Puis Actions → « Supabase migrations » → Run workflow (simulation cochée, puis décochée),
   et « Supabase anti-pause » → Run workflow.
   Les migrations suivantes s'appliquent seules à chaque push sur `main` qui touche `supabase/migrations/`.
5. **Sur l'iPhone** : ouvrir le site dans **Safari** → Partager → « Sur l'écran d'accueil ».

Sécurité : voir [SECURITY.md](SECURITY.md).
