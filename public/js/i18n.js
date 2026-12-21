// Langues de l'interface : français (par défaut) et arabe (de droite à gauche).
// Les textes sont écrits en français dans le code : t('Encaisser') renvoie la traduction si elle existe.
import { store, local } from './store.js';
import { api } from './api.js';
import { AR } from './i18n-dict.js';
import { arabicName } from './translit.js';

export const LANGS = [
  { id: 'fr', label: 'Français', short: 'FR' },
  { id: 'ar', label: 'العربية', short: 'عربي' },
];
const DICT = { ar: AR };

/** t('Il reste {n} articles', { n: 3 }) */
export function t(fr, params) {
  const d = DICT[store.lang];
  let s = (d && d[fr]) || fr;
  if (params) s = s.replace(/\{(\w+)\}/g, (m, k) => (params[k] ?? m));
  return s;
}

export function applyLang(lang) {
  const l = LANGS.some((x) => x.id === lang) ? lang : 'fr';
  store.lang = l;
  document.documentElement.lang = l;
  document.documentElement.dir = l === 'ar' ? 'rtl' : 'ltr';
  local.set('lang', l);
}

/** Langue de l'appareil au démarrage (avant la connexion). */
export function initLang() {
  applyLang(local.get('lang', 'fr'));
}

/** Change la langue et la retient pour l'employé connecté (il la règle lui-même depuis « Mon compte »). */
export function setLang(lang) {
  applyLang(lang);
  if (store.me) {
    store.me.lang = store.lang;
    api.put('/auth/lang', { lang: store.lang }).catch(() => {});
  }
}

/** En arabe : le nom arabe saisi, sinon le nom français écrit phonétiquement en lettres arabes (canette → كانيت). */
export const pname = (p) => (store.lang === 'ar' ? arabicName(p?.name || '', p?.name_ar) : p?.name || '');

/** Libellé d'un moyen de paiement (les moyens ajoutés par le gérant restent tels quels). */
export const payLabel = (m) => (m === 'Espèces' || m === 'Compte client' || m === 'Réglé avant la mise à jour' ? t(m) : m);
