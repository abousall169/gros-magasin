// Première installation + connexion par code PIN.
import { ref } from '../vue.js';
import { api, sessionToken } from '../api.js';
import { store, loadStatus, toastError } from '../store.js';
import { t } from '../i18n.js';
import { Icon } from '../components/ui.js';

const Setup = {
  components: { Icon },
  emits: ['done'],
  setup(_, { emit }) {
    const f = ref({
      store_name: '',
      store_phone: '',
      store_address: '',
      currency: 'FCFA',
      first_name: '',
      last_name: '',
      login: '',
      pin: '',
      pin2: '',
      demo: true,
    });
    const busy = ref(false);
    const error = ref('');
    const submit = async () => {
      error.value = '';
      const v = f.value;
      if (!/^\d{4,8}$/.test(v.pin)) return (error.value = 'Le code PIN doit contenir 4 à 8 chiffres.');
      if (v.pin !== v.pin2) return (error.value = 'Les deux codes PIN ne sont pas identiques.');
      busy.value = true;
      try {
        const r = await api.post('/auth/setup', { ...v, currency_decimals: v.currency === '€' ? 2 : 0 });
        sessionToken.set(r.token);
        emit('done');
      } catch (e) {
        error.value = e.message;
      } finally {
        busy.value = false;
      }
    };
    return { f, busy, error, submit };
  },
  template: `
    <div class="login">
      <div class="login-head">
        <h1>Bienvenue</h1>
        <p>Configurons votre magasin. Cela prend une minute.</p>
      </div>
      <form class="login-card stack loose" @submit.prevent="submit">
        <div class="form-section">
          <h3>Le magasin</h3>
          <div class="field"><label for="s-name">Nom du magasin</label><input id="s-name" class="input" v-model="f.store_name" required maxlength="80" placeholder="Ex. : Grand Magasin Barry & Fils" autofocus /></div>
          <div class="form-grid">
            <div class="field"><label for="s-phone">Téléphone</label><input id="s-phone" class="input" v-model="f.store_phone" inputmode="tel" placeholder="Facultatif" /></div>
            <div class="field"><label for="s-cur">Devise</label>
              <select id="s-cur" class="select" v-model="f.currency"><option>FCFA</option><option>GNF</option><option>€</option></select>
            </div>
            <div class="field span-2"><label for="s-addr">Adresse</label><input id="s-addr" class="input" v-model="f.store_address" placeholder="Facultatif — apparaît sur les tickets" /></div>
          </div>
        </div>
        <div class="form-section">
          <h3>Votre compte administrateur</h3>
          <div class="form-grid">
            <div class="field"><label for="a-first">Prénom</label><input id="a-first" class="input" v-model="f.first_name" required maxlength="60" placeholder="Ex. : Ibrahima" /></div>
            <div class="field"><label for="a-last">Nom</label><input id="a-last" class="input" v-model="f.last_name" required maxlength="60" placeholder="Ex. : Barry" /></div>
          </div>
          <div class="field"><label for="a-login">Identifiant de connexion</label><input id="a-login" class="input" v-model="f.login" required maxlength="40" autocomplete="username" placeholder="Ex. : ibrahima" /><span class="hint">C'est ce que vous taperez pour vous connecter, avec votre code PIN. Vous pourrez le changer plus tard.</span></div>
          <div class="form-grid">
            <div class="field"><label for="a-pin">Code PIN (4 à 8 chiffres)</label><input id="a-pin" class="input" v-model="f.pin" type="password" inputmode="numeric" autocomplete="new-password" maxlength="8" required /></div>
            <div class="field"><label for="a-pin2">Confirmez le code PIN</label><input id="a-pin2" class="input" v-model="f.pin2" type="password" inputmode="numeric" autocomplete="new-password" maxlength="8" required /></div>
          </div>
          <p class="xsmall faint">Ce code protège l'accès aux prix d'achat, aux bénéfices et aux réglages. Ne le donnez pas aux vendeurs : vous leur créerez leur propre compte.</p>
        </div>
        <label class="check"><input type="checkbox" v-model="f.demo" /><span>Ajouter des produits, clients et ventes de démonstration<small>Pratique pour essayer. Vous pourrez les modifier ou les archiver ensuite.</small></span></label>
        <div v-if="error" class="alert danger"><Icon name="alert" /><span>{{ error }}</span></div>
        <button class="btn primary lg block" :class="{ loading: busy }" :disabled="busy">Créer le magasin</button>
      </form>
    </div>`,
};

const PinLogin = {
  components: { Icon },
  emits: ['done'],
  setup(_, { emit }) {
    const login = ref('');
    const pin = ref('');
    const error = ref('');
    const shake = ref(false);
    const busy = ref(false);
    const submit = async () => {
      if (busy.value) return;
      error.value = '';
      if (!login.value.trim()) return (error.value = t('Indiquez votre identifiant.'));
      if (!/^\d{4,8}$/.test(pin.value)) return (error.value = t('Le code PIN contient 4 à 8 chiffres.'));
      busy.value = true;
      try {
        const r = await api.post('/auth/login', { login: login.value.trim(), pin: pin.value });
        sessionToken.set(r.token);
        emit('done');
      } catch (e) {
        error.value = e.status === 0 ? t('Connexion impossible : l’ordinateur du magasin est injoignable.') : t(e.message);
        pin.value = '';
        shake.value = true;
        setTimeout(() => (shake.value = false), 400);
      } finally {
        busy.value = false;
      }
    };
    return { store, login, pin, error, shake, busy, submit };
  },
  template: `
    <div class="login">
      <div class="login-head">
        <h1>{{ store.status?.store_name }}</h1>
        <p>{{ t('Connectez-vous pour utiliser la caisse') }}</p>
      </div>
      <div v-if="store.status?.offline" class="login-card narrow"><div class="alert danger"><Icon name="wifi" /><span>{{ t('Connexion impossible : l’ordinateur du magasin est injoignable. Vérifiez le Wi-Fi.') }}</span></div></div>
      <form class="login-card narrow stack loose" @submit.prevent="submit">
        <div class="field"><label for="l-login">{{ t('Identifiant') }}</label><input id="l-login" class="input" v-model="login" required maxlength="60" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" autofocus /></div>
        <div class="field"><label for="l-pin">{{ t('Code PIN') }}</label><input id="l-pin" class="input lg" class="input" :class="{ shake }" v-model="pin" type="password" inputmode="numeric" autocomplete="current-password" maxlength="8" required dir="ltr" /></div>
        <p class="pin-error" role="alert">{{ error }}</p>
        <button class="btn primary lg block" :class="{ loading: busy }" :disabled="busy">{{ t('Se connecter') }}</button>
      </form>
    </div>`,
};

export default {
  components: { Setup, PinLogin },
  emits: ['logged'],
  setup(_, { emit }) {
    const done = async () => {
      try {
        await loadStatus();
      } catch (e) {
        toastError(e);
      }
      emit('logged');
    };
    return { store, done };
  },
  template: `
    <Setup v-if="store.status?.needsSetup" @done="done" />
    <PinLogin v-else @done="done" />`,
};
