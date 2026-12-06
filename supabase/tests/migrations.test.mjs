// Rejoue les migrations sur un Postgres local (PGlite) et vérifie la sécurité.
// Lancer : npm run test:sql
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const MIG = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'migrations');
const db = new PGlite();

// Ce que Supabase fournit : schéma auth, auth.uid(), rôles anon/authenticated
await db.exec(`
  CREATE SCHEMA auth;
  CREATE TABLE auth.users (id uuid PRIMARY KEY, email text, raw_user_meta_data jsonb);
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
    $$ SELECT nullif(current_setting('test.uid', true), '')::uuid $$;
  CREATE ROLE authenticated; CREATE ROLE anon;
  GRANT USAGE ON SCHEMA auth TO authenticated, anon;
  GRANT EXECUTE ON FUNCTION auth.uid() TO authenticated, anon;
  -- Supabase accorde par défaut tous les droits sur public : la migration doit les reprendre
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated;
  GRANT USAGE ON SCHEMA public TO authenticated, anon;
`);

for (const f of fs.readdirSync(MIG).sort()) {
  try { await db.exec(fs.readFileSync(path.join(MIG, f), 'utf8')); console.log('✓ migration', f); }
  catch (e) { console.error('✗ migration', f, e.message); process.exit(1); }
}

const U1 = '11111111-1111-4111-8111-111111111111';
const U2 = '22222222-2222-4222-8222-222222222222';
await db.exec(`INSERT INTO auth.users VALUES ('${U1}','a@x.test','{"full_name":"Collecteur Un"}'),
                                            ('${U2}','b@x.test','{"full_name":"Collecteur Deux"}')`);
assert.equal((await db.query(`SELECT count(*)::int c FROM profiles`)).rows[0].c, 2);
console.log('✓ profils créés à l\'inscription');

const asRole = async (role, uid, sql, params = []) => {
  await db.exec(`SET ROLE ${role}; SELECT set_config('test.uid', '${uid ?? ''}', false);`);
  try { return await db.query(sql, params); } finally { await db.exec(`RESET ROLE;`); }
};
const as = (uid, sql, params) => asRole('authenticated', uid, sql, params);
const anon = (sql, params) => asRole('anon', null, sql, params);
const count = async (uid, table) => (await as(uid, `SELECT count(*)::int c FROM ${table}`)).rows[0].c;

// --- Données du collecteur 1
const C1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const P1 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
await as(U1, `INSERT INTO clients (id, full_name, phone, daily_amount, cycle_start) VALUES ($1,'Awa','0197000000',500,'2026-12-01')`, [C1]);
await as(U1, `INSERT INTO payments (id, client_id, amount, paid_on) VALUES ($1,$2,500,'2026-12-01')`, [P1, C1]);
assert.equal((await as(U1, `SELECT collector_id FROM clients WHERE id=$1`, [C1])).rows[0].collector_id, U1);
console.log('✓ collector_id rempli automatiquement');

// --- Isolation
assert.equal(await count(U2, 'clients'), 0);
assert.equal(await count(U2, 'payments'), 0);
assert.equal(await count(U2, 'audit_log'), 0);
assert.equal(await count(U2, 'profiles'), 1);
await assert.rejects(as(U2, `INSERT INTO clients (collector_id, full_name, daily_amount, cycle_start) VALUES ($1,'X',100,'2026-12-01')`, [U1]));
const upd = await as(U2, `UPDATE payments SET amount = 1 WHERE id = $1`, [P1]);
assert.equal(upd.affectedRows, 0);
console.log('✓ RLS : un collecteur ne voit ni ne modifie rien d\'un autre');

// Versement du collecteur 2 sur le client du collecteur 1 : refusé (clé composite)
await assert.rejects(as(U2, `INSERT INTO payments (client_id, amount, paid_on) VALUES ($1,100,'2026-12-01')`, [C1]));
console.log('✓ impossible de rattacher un versement au client d\'un autre');

// Upsert sur l'id d'une ligne d'un autre : refusé (pas de prise de contrôle)
await assert.rejects(as(U2, `INSERT INTO clients (id, full_name, daily_amount, cycle_start) VALUES ($1,'Pirate',1,'2026-12-01')
  ON CONFLICT (id) DO UPDATE SET full_name = excluded.full_name`, [C1]));
assert.equal((await db.query(`SELECT full_name FROM clients WHERE id=$1`, [C1])).rows[0].full_name, 'Awa');
console.log('✓ upsert sur la ligne d\'un autre refusé');

// --- Anonyme : rien
for (const t of ['profiles', 'clients', 'payments', 'payouts', 'audit_log']) {
  await assert.rejects(anon(`SELECT 1 FROM ${t} LIMIT 1`), undefined, `anon lit ${t}`);
}
await assert.rejects(anon(`INSERT INTO clients (full_name, daily_amount, cycle_start) VALUES ('X',1,'2026-12-01')`));
console.log('✓ anon : aucun accès');

// --- Pas de suppression physique
await assert.rejects(as(U1, `DELETE FROM payments WHERE id=$1`, [P1]));
await assert.rejects(as(U1, `DELETE FROM clients WHERE id=$1`, [C1]));
console.log('✓ DELETE interdit (suppression logique seulement)');

// --- Champs non modifiables
await assert.rejects(as(U1, `UPDATE payments SET collector_id=$1 WHERE id=$2`, [U2, P1]));
await assert.rejects(as(U1, `UPDATE payments SET client_id=$1 WHERE id=$2`, ['cccccccc-cccc-4ccc-8ccc-cccccccccccc', P1]));
const created = (await as(U1, `SELECT created_at FROM payments WHERE id=$1`, [P1])).rows[0].created_at;
await as(U1, `UPDATE payments SET created_at = '2000-01-01', updated_at = now() + interval '1 second' WHERE id=$1`, [P1]);
assert.equal((await as(U1, `SELECT created_at FROM payments WHERE id=$1`, [P1])).rows[0].created_at.getTime(), created.getTime());
console.log('✓ collector_id, client_id, created_at non modifiables');

// --- Contraintes
const bad = [
  [`INSERT INTO payments (client_id, amount, paid_on) VALUES ($1, 0, '2026-12-01')`, [C1]],
  [`INSERT INTO payments (client_id, amount, paid_on) VALUES ($1, -500, '2026-12-01')`, [C1]],
  [`INSERT INTO clients (full_name, daily_amount, cycle_start) VALUES ('   ', 100, '2026-12-01')`, []],
  [`INSERT INTO clients (full_name, daily_amount, cycle_start) VALUES (repeat('a', 81), 100, '2026-12-01')`, []],
  [`INSERT INTO clients (full_name, phone, daily_amount, cycle_start) VALUES ('B', '<script>', 100, '2026-12-01')`, []],
  [`INSERT INTO clients (full_name, daily_amount, cycle_days, cycle_start) VALUES ('B', 100, 0, '2026-12-01')`, []],
];
for (const [sql, p] of bad) await assert.rejects(as(U1, sql, p), undefined, sql);
console.log('✓ contraintes (montants, longueurs, téléphone, cycle)');

// --- La plus récente gagne
await as(U1, `UPDATE payments SET amount = 600, updated_at = now() + interval '2 seconds' WHERE id=$1`, [P1]);
await as(U1, `UPDATE payments SET amount = 1, updated_at = now() - interval '1 hour' WHERE id=$1`, [P1]);
assert.equal(Number((await as(U1, `SELECT amount FROM payments WHERE id=$1`, [P1])).rows[0].amount), 600);
console.log('✓ « la plus récente gagne »');

// --- Horloge du téléphone dans le futur : ramenée à maintenant
const P2 = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
await as(U1, `INSERT INTO payments (id, client_id, amount, paid_on, updated_at) VALUES ($1,$2,500,'2026-12-02', now() + interval '10 years')`, [P2, C1]);
const future = (await as(U1, `SELECT updated_at > now() + interval '1 hour' AS f FROM payments WHERE id=$1`, [P2])).rows[0].f;
assert.equal(future, false);
console.log('✓ date future ramenée à maintenant');

// --- Audit : rempli automatiquement, en lecture seule
const audits = (await as(U1, `SELECT table_name, action FROM audit_log ORDER BY id`)).rows;
assert.ok(audits.length >= 4, JSON.stringify(audits));
assert.ok(audits.some((a) => a.table_name === 'payments' && a.action === 'UPDATE'));
await assert.rejects(as(U1, `INSERT INTO audit_log (collector_id, table_name, row_id, action, new_row) VALUES ($1,'payments',$2,'INSERT','{}')`, [U1, P1]));
await assert.rejects(as(U1, `UPDATE audit_log SET new_row = '{}'`));
await assert.rejects(as(U1, `DELETE FROM audit_log`));
console.log('✓ journal d\'audit : automatique, ni modifiable ni effaçable');

// --- Remise
await as(U1, `INSERT INTO payouts (client_id, amount, commission, paid_on, cycle_start) VALUES ($1, 15000, 500, '2026-12-31', '2026-12-01')`, [C1]);
assert.equal(await count(U1, 'payouts'), 1);
assert.equal(await count(U2, 'payouts'), 0);
console.log('✓ remises isolées par collecteur');

// --- Téléphone de l'inscription copié dans le profil (et ignoré s'il est mal formé)
const U3 = '33333333-3333-4333-8333-333333333333';
const U4 = '44444444-4444-4444-8444-444444444444';
await db.exec(`INSERT INTO auth.users VALUES ('${U3}','c@x.test','{"full_name":"  Awa  ","phone":"+229 01 97 00 00 00"}'),
                                            ('${U4}','d@x.test','{"full_name":"Pirate","phone":"<script>"}')`);
const p3 = (await db.query(`SELECT full_name, phone FROM profiles WHERE id=$1`, [U3])).rows[0];
const p4 = (await db.query(`SELECT phone FROM profiles WHERE id=$1`, [U4])).rows[0];
assert.deepEqual(p3, { full_name: 'Awa', phone: '+229 01 97 00 00 00' });
assert.equal(p4.phone, null);
console.log('✓ inscription : nom et téléphone copiés, téléphone invalide ignoré');

// --- Profils manquants : un compte créé sans trigger reçoit son profil, les autres ne bougent pas
const U5 = '55555555-5555-4555-8555-555555555555';
await db.exec(`ALTER TABLE auth.users DISABLE TRIGGER on_auth_user_created`);
await db.exec(`INSERT INTO auth.users VALUES ('${U5}','e@x.test','{"full_name":"Ancien","phone":"0197000005"}')`);
await db.exec(`ALTER TABLE auth.users ENABLE TRIGGER on_auth_user_created`);
assert.equal((await db.query(`SELECT count(*)::int c FROM profiles WHERE id=$1`, [U5])).rows[0].c, 0);
const backfill = fs.readdirSync(MIG).find((f) => f.includes('backfill_profiles'));
await db.exec(fs.readFileSync(path.join(MIG, backfill), 'utf8'));
assert.deepEqual((await db.query(`SELECT full_name, phone FROM profiles WHERE id=$1`, [U5])).rows[0], { full_name: 'Ancien', phone: '0197000005' });
assert.equal((await db.query(`SELECT full_name FROM profiles WHERE id=$1`, [U3])).rows[0].full_name, 'Awa');
console.log('✓ profils manquants créés, profils existants intacts');

// --- L'app crée elle-même un profil manquant (le sien seulement), sans toucher à un profil existant
const U6 = '66666666-6666-4666-8666-666666666666';
await db.exec(`ALTER TABLE auth.users DISABLE TRIGGER on_auth_user_created`);
await db.exec(`INSERT INTO auth.users VALUES ('${U6}','f@x.test','{}')`);
await db.exec(`ALTER TABLE auth.users ENABLE TRIGGER on_auth_user_created`);
await as(U6, `INSERT INTO profiles (id) VALUES ($1) ON CONFLICT (id) DO NOTHING`, [U6]);
assert.equal((await db.query(`SELECT count(*)::int c FROM profiles WHERE id=$1`, [U6])).rows[0].c, 1);
await as(U1, `INSERT INTO profiles (id) VALUES ($1) ON CONFLICT (id) DO NOTHING`, [U1]);
assert.equal((await db.query(`SELECT full_name FROM profiles WHERE id=$1`, [U1])).rows[0].full_name, 'Collecteur Un');
await assert.rejects(as(U6, `INSERT INTO profiles (id) VALUES ($1) ON CONFLICT (id) DO NOTHING`, ['77777777-7777-4777-8777-777777777777']));
await as(U6, `INSERT INTO clients (full_name, daily_amount, cycle_start) VALUES ('Premier', 500, '2026-12-01')`);
console.log('✓ profil manquant créé par l\'app, puis ses clients acceptés');

// --- Profil : informations facultatives bornées, modifiables par leur propriétaire seulement
await as(U1, `UPDATE profiles SET business_name='Tontine Espoir', city='Cotonou', area='Gbégamey', whatsapp='+229 01 97 00 00 01', momo_number='0197000002', collection_hours='Lun–Sam', receipt_note='Merci', updated_at = now() + interval '3 seconds' WHERE id=$1`, [U1]);
assert.equal((await as(U1, `SELECT business_name FROM profiles WHERE id=$1`, [U1])).rows[0].business_name, 'Tontine Espoir');
await assert.rejects(as(U1, `UPDATE profiles SET whatsapp='<script>', updated_at = now() + interval '4 seconds' WHERE id=$1`, [U1]));
await assert.rejects(as(U1, `UPDATE profiles SET receipt_note=repeat('a', 201), updated_at = now() + interval '4 seconds' WHERE id=$1`, [U1]));
assert.equal((await as(U2, `UPDATE profiles SET business_name='Pirate' WHERE id=$1`, [U1])).affectedRows, 0);
console.log('✓ profil : champs facultatifs bornés et privés');

// --- Reçus QR : lien secret, lecture publique limitée au client du lien
const TOKEN = 'AbCdEfGhIjKlMnOpQrStUvWxYz012345-_9';
const C2 = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
await as(U1, `INSERT INTO clients (id, full_name, daily_amount, cycle_start) VALUES ($1,'Autre client',800,'2026-12-01')`, [C2]);
await as(U1, `INSERT INTO payments (client_id, amount, paid_on) VALUES ($1, 800, '2026-12-02')`, [C2]);
await as(U1, `INSERT INTO receipt_links (client_id, token) VALUES ($1, $2)`, [C1, TOKEN]);
// Jeton mal formé refusé dès l'écriture
await assert.rejects(as(U1, `INSERT INTO receipt_links (client_id, token) VALUES ($1, 'court')`, [C1]));
// Un collecteur ne peut pas créer de lien vers le client d'un autre
await assert.rejects(as(U2, `INSERT INTO receipt_links (client_id, token) VALUES ($1, $2)`, [C1, 'x'.repeat(40)]));
// anon : aucun accès direct à la table
await assert.rejects(anon(`SELECT * FROM receipt_links`));
// Lecture publique
const rcpt = (await anon(`SELECT public.get_receipt($1, $2) AS r`, [TOKEN, P1])).rows[0].r;
assert.equal(rcpt.ok, true);
assert.equal(rcpt.client.full_name, 'Awa');
assert.equal(rcpt.collector.business_name, 'Tontine Espoir');
assert.ok(rcpt.payment && rcpt.payment.amount > 0, 'le versement du client est renvoyé');
assert.ok(rcpt.payments.length >= 1);
assert.ok(!JSON.stringify(rcpt).includes('Autre client'), 'jamais les autres clients');
assert.ok(!JSON.stringify(rcpt).includes(U1), "jamais l'identifiant du collecteur");
// Versement d'un autre client demandé avec ce jeton : ignoré
const otherPay = (await as(U1, `SELECT id FROM payments WHERE client_id=$1`, [C2])).rows[0].id;
assert.equal((await anon(`SELECT public.get_receipt($1, $2) AS r`, [TOKEN, otherPay])).rows[0].r.payment, null);
// Jetons faux, mal formés, injection : introuvable
for (const t of ['x'.repeat(40), "' OR 1=1 --", '', TOKEN.slice(0, -1) + 'A']) {
  assert.equal((await anon(`SELECT public.get_receipt($1) AS r`, [t])).rows[0].r.ok, false, t);
}
// Révoqué : introuvable ; le jeton lui-même ne peut pas être changé
await assert.rejects(as(U1, `UPDATE receipt_links SET token=$1 WHERE token=$2`, ['y'.repeat(40), TOKEN]));
await as(U1, `UPDATE receipt_links SET revoked_at=now(), updated_at=now() + interval '5 seconds' WHERE token=$1`, [TOKEN]);
assert.equal((await anon(`SELECT public.get_receipt($1) AS r`, [TOKEN])).rows[0].r.ok, false);
// Un autre collecteur ne voit pas les liens
assert.equal(await count(U2, 'receipt_links'), 0);
console.log('✓ reçus QR : lien secret, lecture publique limitée, révocation');

// --- Anti-pause : seule chose permise à anon, et elle ne lit aucune donnée
const alive = (await anon(`SELECT public.keep_alive() AS t`)).rows[0].t;
assert.ok(alive instanceof Date);
console.log('✓ keep_alive appelable sans connexion');

console.log('\nTous les tests SQL passent.');
