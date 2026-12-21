import { Router } from 'express';
import { q, tx } from '../db.js';
import { hashPin, validPin, destroyUserSessions, currentToken, requirePerm, LANGS, cleanLogin, loginTaken, fullName } from '../auth.js';
import { ROLES, getSettings, updateSettings } from '../settings.js';
import { bad, notFound, str, int, bool, nowLocal } from '../util.js';
import { broadcast } from '../events.js';

const r = Router();

// ---- Paramètres -------------------------------------------------------------
r.get('/settings', (req, res) => res.json(getSettings()));

r.put('/settings', requirePerm('settings.manage'), (req, res) => {
  const s = updateSettings(req.body || {});
  broadcast('settings');
  res.json(s);
});

// ---- Utilisateurs -----------------------------------------------------------
r.get('/users', requirePerm('users.manage'), (req, res) => {
  res.json(
    q.all(
      `SELECT u.id, u.name, u.first_name, u.last_name, u.login, u.role, u.active, u.created_at, u.lang, u.sell_scope,
              (SELECT MAX(last_seen) FROM sessions s WHERE s.user_id = u.id) AS last_seen,
              (SELECT COUNT(*) FROM sessions s WHERE s.user_id = u.id) AS devices
         FROM users u
        ORDER BY u.active DESC, u.name COLLATE NOCASE`,
    ),
  );
});

/** Liste des noms pour les filtres (rapports, ventes). Réservée aux comptes connectés qui consultent les ventes. */
r.get('/users/names', requirePerm('sales.all', 'reports.view', 'cash.all'), (req, res) => {
  res.json(q.all('SELECT id, name, role FROM users WHERE active = 1 ORDER BY name COLLATE NOCASE'));
});

function checkRole(role) {
  if (!ROLES[role]) bad('Rôle invalide.');
  return role;
}

// Type de vente : « all » (détail, demi-gros, gros) ou « retail » (détail uniquement). Ne s'applique qu'aux vendeurs.
function checkScope(role, scope) {
  if (role !== 'seller') return 'all';
  if (scope !== 'all' && scope !== 'retail') bad('Type de vente invalide.');
  return scope;
}

function checkLang(lang) {
  if (!LANGS.includes(lang)) bad('Langue inconnue.');
  return lang;
}

function activeAdmins(exceptId) {
  return q.val("SELECT COUNT(*) FROM users WHERE role = 'admin' AND active = 1 AND id <> ?", exceptId);
}

r.post('/users', requirePerm('users.manage'), (req, res) => {
  const b = req.body || {};
  const firstName = str(b.first_name ?? b.name, 60) || bad('Le prénom est obligatoire.');
  const lastName = str(b.last_name, 60) || bad('Le nom est obligatoire.');
  const name = fullName(firstName, lastName);
  const login = cleanLogin(b.login);
  const role = checkRole(b.role || 'cashier');
  const pin = String(b.pin || '');
  if (!validPin(pin)) bad('Le code PIN doit contenir 4 à 8 chiffres.');
  if (loginTaken(login)) bad('Cet identifiant est déjà utilisé par un autre employé.');
  const scope = checkScope(role, b.sell_scope ?? 'all');
  const lang = checkLang(b.lang ?? 'fr');
  const u = q.run(
    'INSERT INTO users (name, first_name, last_name, login, role, pin_hash, active, created_at, sell_scope, lang) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?)',
    name,
    firstName,
    lastName,
    login,
    role,
    hashPin(pin),
    nowLocal(),
    scope,
    lang,
  );
  broadcast('users');
  res.json({ id: u.id });
});

r.put('/users/:id', requirePerm('users.manage'), (req, res) => {
  const id = int(req.params.id);
  const b = req.body || {};
  tx(() => {
    const u = q.get('SELECT * FROM users WHERE id = ?', id);
    if (!u) notFound('Utilisateur introuvable.');
    const firstName = b.first_name !== undefined ? str(b.first_name, 60) || bad('Le prénom est obligatoire.') : u.first_name;
    const lastName = b.last_name !== undefined ? str(b.last_name, 60) || '' : u.last_name;
    const name = fullName(firstName, lastName) || u.name;
    const login = b.login !== undefined ? cleanLogin(b.login) : u.login || u.name;
    const role = b.role !== undefined ? checkRole(b.role) : u.role;
    const active = b.active !== undefined ? (bool(b.active) ? 1 : 0) : u.active;
    if (u.role === 'admin' && (role !== 'admin' || !active) && activeAdmins(id) === 0) {
      bad('Il doit rester au moins un administrateur actif.');
    }
    if (active && loginTaken(login, id)) bad('Cet identifiant est déjà utilisé par un autre employé.');
    const scope = checkScope(role, b.sell_scope ?? u.sell_scope);
    const lang = b.lang !== undefined ? checkLang(b.lang) : LANGS.includes(u.lang) ? u.lang : 'fr';
    q.run(
      'UPDATE users SET name = ?, first_name = ?, last_name = ?, login = ?, role = ?, active = ?, sell_scope = ?, lang = ? WHERE id = ?',
      name,
      firstName,
      lastName,
      login,
      role,
      active,
      scope,
      lang,
      id,
    );
    if (b.pin) {
      if (!validPin(String(b.pin))) bad('Le code PIN doit contenir 4 à 8 chiffres.');
      q.run('UPDATE users SET pin_hash = ? WHERE id = ?', hashPin(String(b.pin)), id);
    }
    // Déconnexion des autres appareils si le compte est désactivé ou si le code PIN change
    if (!active || b.pin) destroyUserSessions(id, id === req.user.id ? currentToken(req) : null);
  });
  broadcast('users');
  res.json({ ok: true });
});

export default r;
