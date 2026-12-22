// « Wi-Fi de la caisse » : l'ordinateur serveur crée son propre Wi-Fi (point d'accès mobile de Windows).
// Les appareils s'y connectent directement : la caisse est toujours à la même adresse (192.168.137.1)
// et la box du magasin ne peut plus les empêcher de se voir (isolation Wi-Fi, réseau invité, adresse qui change).
// Quand le réglage est activé, le serveur allume ce Wi-Fi au démarrage et le rallume s'il s'éteint.
import { execFile } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getSettings } from './settings.js';

/** Adresse fixe de l'ordinateur sur son propre Wi-Fi (réglage par défaut de Windows). */
export const HOTSPOT_IP = '192.168.137.1';
export const hotspotSupported = process.platform === 'win32';

const SCRIPT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'wifi-caisse.ps1');
const WATCH_EVERY_MS = 60_000;

const MESSAGES = {
  unsupported: "Cet ordinateur ne peut pas créer de Wi-Fi (Windows 10 ou 11 avec une carte Wi-Fi est nécessaire).",
  'no-network':
    "Connectez d'abord cet ordinateur à la box (câble ou Wi-Fi) : Windows ne crée son Wi-Fi que s'il a une connexion à partager.",
  capability: "La carte Wi-Fi de cet ordinateur ne permet pas de créer un Wi-Fi, ou c'est bloqué par l'administrateur de l'ordinateur.",
  'wifi-off': 'Le Wi-Fi de cet ordinateur est éteint : allumez-le (et désactivez le mode Avion).',
  'start-failed': "Windows n'a pas pu allumer le Wi-Fi de la caisse.",
  'stop-failed': "Windows n'a pas pu éteindre le Wi-Fi de la caisse.",
  timeout: 'Windows ne répond pas. Réessayez dans un instant.',
  error: 'Erreur inattendue en pilotant le Wi-Fi de Windows.',
};
export const hotspotMessage = (r) => (r?.ok ? '' : MESSAGES[r?.code] || MESSAGES.error);

// Un seul appel à Windows à la fois (la surveillance et la page Paramètres peuvent tomber en même temps).
let chain = Promise.resolve();
function run(action, env = {}) {
  if (!hotspotSupported) return Promise.resolve({ ok: false, code: 'unsupported' });
  const job = () =>
    new Promise((resolve) => {
      execFile(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', SCRIPT, '-Action', action],
        { timeout: 90_000, windowsHide: true, encoding: 'utf8', env: { ...process.env, ...env } },
        (err, stdout) => {
          const line = String(stdout || '').trim().split(/\r?\n/).pop() || '';
          try {
            resolve(JSON.parse(line));
          } catch {
            resolve({ ok: false, code: err?.killed ? 'timeout' : 'error', detail: String(err?.message || line).slice(0, 300) });
          }
        },
      );
    });
  const p = chain.then(job, job);
  chain = p.catch(() => {});
  return p;
}

const withMessage = (r) => ({ ...r, on: r.ok && r.state === 'On', message: hotspotMessage(r) });

export const hotspotStatus = async () => withMessage(await run('status'));
export const hotspotStart = async () => withMessage(await run('start'));
export const hotspotStop = async () => withMessage(await run('stop'));
export const hotspotConfigure = async (ssid, passphrase) =>
  withMessage(await run('configure', { GM_HS_SSID: ssid || '', GM_HS_PASS: passphrase || '' }));

/** Dernier problème de la surveillance automatique (affiché dans Paramètres › Connecter un appareil). */
export const hotspotWatch = { lastError: '', lastRestart: null };

let timer = null;
let busy = false;
async function check() {
  if (busy || !getSettings().wifi_hotspot) return;
  busy = true;
  try {
    const st = await run('status');
    if (st.ok && st.state === 'On') {
      hotspotWatch.lastError = '';
      return;
    }
    const r = st.ok ? await run('start') : st;
    const msg = hotspotMessage(r);
    if (r.ok) {
      hotspotWatch.lastError = '';
      hotspotWatch.lastRestart = new Date().toISOString();
      console.log(`  Wi-Fi de la caisse allumé (« ${r.ssid} ») : les appareils trouvent la caisse sur ${HOTSPOT_IP}.`);
    } else if (msg !== hotspotWatch.lastError) {
      console.warn(`  Wi-Fi de la caisse : ${msg}${r.detail ? ` (${r.detail})` : ''}`);
    }
    hotspotWatch.lastError = msg;
  } finally {
    busy = false;
  }
}

/** Allume le Wi-Fi de la caisse au démarrage (si activé) puis vérifie chaque minute qu'il est toujours allumé. */
export function startHotspotWatch() {
  if (!hotspotSupported || timer) return;
  setTimeout(check, 2000);
  timer = setInterval(check, WATCH_EVERY_MS);
  timer.unref?.();
}

/** Texte du QR code « rejoindre le Wi-Fi » (format reconnu par l'appareil photo d'Android et d'iPhone). */
export function wifiQrText(ssid, passphrase) {
  const esc = (s) => String(s).replace(/([\\;,:"])/g, '\\$1');
  return `WIFI:T:WPA;S:${esc(ssid)};P:${esc(passphrase)};;`;
}
