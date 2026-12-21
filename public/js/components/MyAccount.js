// Mon compte : chaque employé peut changer sa langue, son identifiant de connexion et son code PIN.
// Le prénom et le nom ne se modifient pas ici : seul l'administrateur peut les changer.
import { ref, computed } from '../vue.js';
import { api } from '../api.js';
import { store, local, toast, toastError, ask } from '../store.js';
import { t, LANGS, setLang } from '../i18n.js';

const ROLE = { admin: 'Administrateur', manager: 'Gestionnaire', cashier: 'Caissier', seller: 'Vendeur' };

export default {
  setup() {
    const f = ref({ login: store.me.login || store.me.name, pin: '', pin2: '', current: '' });
    const busy = ref(false);
    const fullName = computed(() => [store.me.first_name, store.me.last_name].filter(Boolean).join(' ') || store.me.name);
    const loginChanged = computed(() => f.value.login.trim() !== (store.me.login || store.me.name));
    const pinChanged = computed(() => !!f.value.pin);

    const save = async () => {
      const v = f.value;
      if (!loginChanged.value && !pinChanged.value) return toast(t('Aucune modification à enregistrer.'), 'error');
      if (pinChanged.value) {
        if (!/^\d{4,8}$/.test(v.pin)) return toast(t('Le code PIN contient 4 à 8 chiffres.'), 'error');
        if (v.pin !== v.pin2) return toast(t('Les deux nouveaux codes ne sont pas identiques.'), 'error');
      }
      if (!v.login.trim()) return toast(t('Indiquez votre identifiant.'), 'error');
      const what = [loginChanged.value && t('votre identifiant (« {a} » devient « {b} »)', { a: store.me.login || store.me.name, b: v.login.trim() }), pinChanged.value && t('votre code PIN')]
        .filter(Boolean)
        .join(` ${t('et')} `);
      const ok = await ask({
        title: t('Confirmer le changement ?'),
        message: t('Vous allez changer {w}. Vous devrez utiliser les nouvelles informations à votre prochaine connexion.', { w: what }),
        confirm: t('Confirmer le changement'),
        cancel: t('Annuler'),
      });
      if (!ok) return;
      busy.value = true;
      try {
        const r = await api.post('/auth/credentials', {
          current: v.current,
          login: loginChanged.value ? v.login.trim() : undefined,
          pin: pinChanged.value ? v.pin : undefined,
        });
        store.me.login = r.login;
        local.remove('me');
        f.value = { login: r.login, pin: '', pin2: '', current: '' };
        toast(t('Vos informations de connexion ont été modifiées.'), 'success');
      } catch (e) {
        toastError(e);
      } finally {
        busy.value = false;
      }
    };
    return { f, busy, save, store, LANGS, setLang, ROLE, fullName, loginChanged, pinChanged, t };
  },
  template: `
    <div class="stack loose" style="max-width:520px">
      <section class="panel">
        <div class="panel-head"><h2>{{ t('Mon identité') }}</h2></div>
        <div class="stack">
          <div class="form-grid">
            <div class="field"><label for="a-first">{{ t('Prénom') }}</label><input id="a-first" class="input" :value="store.me.first_name || fullName" readonly disabled /></div>
            <div class="field"><label for="a-last">{{ t('Nom') }}</label><input id="a-last" class="input" :value="store.me.last_name" readonly disabled /></div>
          </div>
          <p class="xsmall faint">{{ t('Connecté en tant que {u} ({r}).', { u: fullName, r: t(ROLE[store.me.role]) }) }} {{ t('Le prénom et le nom ne peuvent être changés que par l’administrateur.') }}</p>
        </div>
      </section>
      <section class="panel">
        <div class="panel-head"><h2>{{ t('Langue de la caisse') }}</h2></div>
        <div class="seg block" role="group" :aria-label="t('Langue')">
          <button v-for="l in LANGS" :key="l.id" type="button" :class="{ on: store.lang === l.id }" @click="setLang(l.id)">{{ l.label }}</button>
        </div>
        <p class="xsmall faint" style="margin-top:8px">{{ t('Retenue pour votre compte. Les tickets sortent dans cette langue.') }}</p>
      </section>
      <section class="panel">
        <div class="panel-head"><h2>{{ t('Mes informations de connexion') }}</h2></div>
        <form class="stack" @submit.prevent="save">
          <div class="field"><label for="a-login">{{ t('Identifiant') }}</label><input id="a-login" class="input" v-model="f.login" required maxlength="40" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" /></div>
          <div class="field"><label for="a-new">{{ t('Nouveau code PIN (4 à 8 chiffres)') }} <span class="faint">({{ t('facultatif') }})</span></label><input id="a-new" class="input" type="password" inputmode="numeric" maxlength="8" v-model="f.pin" autocomplete="new-password" /></div>
          <div class="field" v-if="f.pin"><label for="a-new2">{{ t('Confirmez le nouveau code') }}</label><input id="a-new2" class="input" type="password" inputmode="numeric" maxlength="8" v-model="f.pin2" required autocomplete="new-password" /></div>
          <div class="field"><label for="a-cur">{{ t('Code PIN actuel') }}</label><input id="a-cur" class="input" type="password" inputmode="numeric" maxlength="8" v-model="f.current" required autocomplete="current-password" /><span class="hint">{{ t('Demandé pour confirmer que c’est bien vous.') }}</span></div>
          <div><button class="btn primary" :class="{ loading: busy }" :disabled="busy || (!loginChanged && !pinChanged)">{{ t('Changer') }}</button></div>
        </form>
      </section>
    </div>`,
};
