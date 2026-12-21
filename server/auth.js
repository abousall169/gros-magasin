// Authentification par code PIN + sessions (cookie httpOnly).
import crypto from 'node:crypto';
import { q } from './db.js';
import { HttpError, nowLocal } from './util.js';
import { permsFor } from './settings.js';

const COOKIE = 'gm_session';
const SESSION_DAYS = 30;

export function hashPin(pin) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(String(pin), salt, 32);
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

export function verifyPin(pin, stored) {
  const [algo, saltHex, hashHex] = String(stored || '').split('$');
  if (algo !== 'scrypt' || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = crypto.scryptSync(String(pin), Buffer.from(saltHex, 'hex'), expected.length);
  return crypto.timingSafeEqual(expected, actual);
}

/** Identifiant de connexion : 2 à 40 caractères (lettres, chiffres, point, tiret, souligné, @). */
export function cleanLogin(value) {
  const s = String(value ?? '').trim();
  if (!/^[\p{L}\p{N}][\p{L}\p{N} ._@-]{0,38}[\p{L}\p{N}]$/u.test(s)) {
    throw new HttpError(400, "Identifiant invalide : 2 à 40 caractères (lettres, chiffres, point, tiret, souligné ou @).");
  }
  return s;
}

/** Un autre compte actif utilise-t-il déjà cet identifiant ? */
export function loginTaken(login, exceptId = 0) {
  return !!q.get('SELECT id FROM users WHERE login = ? COLLATE NOCASE AND active = 1 AND id <> ?', login, exceptId);
}

/** Nom affiché : prénom + nom. */
export const fullName = (first, last) => [first, last].map((x) => String(x || '').trim()).filter(Boolean).join(' ');

/**
 * Accord d'un responsable (gestionnaire ou administrateur) donné sur l'appareil d'un autre employé :
 * le responsable tape son identifiant et son code PIN. Renvoie le compte du responsable.
 */
export function verifyApprover(login, pin, device = '') {
  const id = String(login ?? '').trim();
  if (!id || !pin) throw new HttpError(403, "L'accord d'un gestionnaire ou de l'administrateur est nécessaire (identifiant et code PIN).");
  const key = `approval:${id.toLowerCase()}`;
  const deviceKey = `approval-device:${device}`;
  checkLoginAllowed(key);
  checkLoginAllowed(deviceKey);
  const user = q.get('SELECT * FROM users WHERE login = ? COLLATE NOCASE AND active = 1', id);
  if (!user) burnTime(String(pin));
  if (!user || !verifyPin(String(pin), user.pin_hash)) {
    loginFailed(key);
    loginFailed(deviceKey, 20);
    throw new HttpError(401, 'Identifiant ou code PIN du responsable incorrect.');
  }
  if (!permsFor(user).has('sales.cancel')) {
    throw new HttpError(403, "Ce compte ne peut pas donner son accord : il faut un gestionnaire ou l'administrateur.");
  }
  loginSucceeded(key);
  return user;
}

export function validPin(pin) {
  return typeof pin === 'string' && /^\d{4,8}$/.test(pin);
}

export const LANGS = ['fr', 'ar'];

// Faux hachage : une connexion avec un nom inconnu prend le même temps qu'avec un nom connu.
const DUMMY_HASH = hashPin('00000000');
export function burnTime(pin) {
  verifyPin(pin, DUMMY_HASH);
}

// --- Limitation des tentatives de connexion (en mémoire) --------------------
// La clé est un nom d'employé (en minuscules) ou une adresse d'appareil : un nom qui n'existe pas est limité aussi.
const attempts = new Map(); // clé -> { count, until }
export function checkLoginAllowed(key) {
  const a = attempts.get(key);
  if (a && a.until > Date.now()) {
    const s = Math.ceil((a.until - Date.now()) / 1000);
    throw new HttpError(429, `Trop d'essais. Réessayez dans ${s} secondes.`);
  }
}
export function loginFailed(key, limit = 5) {
  const a = attempts.get(key) || { count: 0, until: 0 };
  a.count++;
  if (a.count >= limit) {
    a.until = Date.now() + 60_000;
    a.count = 0;
  }
  attempts.set(key, a);
  if (attempts.size > 5000) attempts.clear();
}
export function loginSucceeded(key) {
  attempts.delete(key);
}

// --- Sessions ----------------------------------------------------------------
export function createSession(res, userId, device) {
  const token = crypto.randomBytes(32).toString('base64url');
  const now = nowLocal();
  q.run(
    'INSERT INTO sessions (token, user_id, device, created_at, last_seen) VALUES (?, ?, ?, ?, ?)',
    token,
    userId,
    String(device || '').slice(0, 200),
    now,
    now,
  );
  res.setHeader(
    'Set-Cookie',
    `${COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_DAYS * 86400}`,
  );
  return token;
}

export function destroySession(req, res) {
  const token = readCookie(req, COOKIE);
  if (token) q.run('DELETE FROM sessions WHERE token = ?', token);
  res.setHeader('Set-Cookie', `${COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`);
}

export function destroyUserSessions(userId, exceptToken = null) {
  q.run('DELETE FROM sessions WHERE user_id = ? AND token IS NOT ?', userId, exceptToken);
}

function readCookie(req, name) {
  const header = req.headers.cookie || '';
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    if (part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
}

export function currentToken(req) {
  return readCookie(req, COOKIE);
}

const lastTouch = new Map();

/**
 * Middleware : charge req.user si la session est valide.
 * Une vente faite hors ligne est renvoyée plus tard avec l'en-tête X-Session de l'employé qui l'a faite,
 * même si un autre employé s'est connecté entre-temps sur l'appareil.
 */
export function loadUser(req, _res, next) {
  const header = req.headers['x-session'];
  const token = (typeof header === 'string' && header) || readCookie(req, COOKIE);
  if (token) {
    const row = q.get(
      `SELECT s.token, s.last_seen, u.id, u.name, u.first_name, u.last_name, u.login, u.role, u.active, u.lang, u.sell_scope
         FROM sessions s JOIN users u ON u.id = s.user_id
        WHERE s.token = ?`,
      token,
    );
    if (row && row.active) {
      const limit = nowLocal(new Date(Date.now() - SESSION_DAYS * 86400_000));
      if (row.last_seen < limit) {
        q.run('DELETE FROM sessions WHERE token = ?', token);
      } else {
        // Le type de vente ne limite que les vendeurs ; les autres rôles ont toujours « all ».
        req.user = { id: row.id, name: row.name, first_name: row.first_name, last_name: row.last_name, login: row.login, role: row.role, lang: LANGS.includes(row.lang) ? row.lang : 'fr', sell_scope: row.role === 'seller' && row.sell_scope === 'retail' ? 'retail' : 'all' };
        req.perms = permsFor(req.user);
        // Mise à jour de last_seen au plus une fois par minute
        const t = lastTouch.get(token) || 0;
        if (Date.now() - t > 60_000) {
          lastTouch.set(token, Date.now());
          q.run('UPDATE sessions SET last_seen = ? WHERE token = ?', nowLocal(), token);
        }
      }
    }
  }
  next();
}

export function requireAuth(req, _res, next) {
  if (!req.user) return next(new HttpError(401, 'Session expirée. Veuillez vous reconnecter.'));
  next();
}

/** Middleware : exige au moins une des permissions données. */
export function requirePerm(...perms) {
  return (req, _res, next) => {
    if (!req.user) return next(new HttpError(401, 'Session expirée. Veuillez vous reconnecter.'));
    if (!perms.some((p) => req.perms.has(p))) {
      return next(new HttpError(403, "Vous n'avez pas l'autorisation d'effectuer cette action."));
    }
    next();
  };
}
