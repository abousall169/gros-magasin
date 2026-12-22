// Paramètres : magasin, ventes et paiements, utilisateurs, appareils (QR code), sauvegardes, mon compte.
import { ref, computed, watch, onMounted } from '../vue.js';
import { api } from '../api.js';
import { store, can, toast, toastError, ask, loadMe, loadProducts } from '../store.js';
import { when, initials } from '../format.js';
import { route, setQuery } from '../router.js';
import { t } from '../i18n.js';
import { sendTestTicket } from '../printer.js';
import { Icon, Sheet, Skeleton } from '../components/ui.js';
import MyAccount from '../components/MyAccount.js';

const ROLE_HELP = {
  admin: 'Accès complet : prix, bénéfices, réglages, employés.',
  manager: 'Gère produits, stock, clients et rapports. Ne touche pas aux réglages ni aux employés.',
  cashier: 'Ne voit que la liste des ventes envoyées par les vendeurs. Il en choisit une et l’encaisse, sans pouvoir la modifier. Il ne vend pas lui-même. Il note ses dépenses et termine sa journée (ticket imprimé, totaux remis à zéro).',
  seller: 'Ne voit que la caisse. Prépare le panier du client et l’envoie à la caisse : il n’encaisse pas. Peut vendre plus cher que le prix fixé, jamais moins cher.',
};

const StoreSettings = {
  components: { Icon },
  setup() {
    const f = ref({ ...store.settings, payment_methods: [...(store.settings.payment_methods || [])] });
    const newMethod = ref('');
    const busy = ref(false);
    const save = async () => {
      busy.value = true;
      try {
        const { printer, auto_print, printer_cut, cash_drawer, ...rest } = f.value; // réglés dans l'onglet Imprimante
        await api.put('/settings', rest);
        await loadMe();
        toast('Paramètres enregistrés.', 'success');
      } catch (e) {
        toastError(e);
      } finally {
        busy.value = false;
      }
    };
    const addMethod = () => {
      const m = newMethod.value.trim();
      if (m && !f.value.payment_methods.includes(m) && m.toLowerCase() !== 'espèces') f.value.payment_methods.push(m);
      newMethod.value = '';
    };
    return { f, newMethod, busy, save, addMethod };
  },
  template: `
    <form class="stack loose" @submit.prevent="save" style="max-width:820px">
      <section class="panel">
        <div class="panel-head"><h2>Le magasin</h2></div>
        <div class="form-grid">
          <div class="field span-2"><label for="st-name">Nom du magasin</label><input id="st-name" class="input" v-model="f.store_name" required maxlength="80" /></div>
          <div class="field"><label for="st-phone">Téléphone</label><input id="st-phone" class="input" v-model="f.store_phone" maxlength="80" /></div>
          <div class="field"><label for="st-tax">NINEA / RCCM / NIF</label><input id="st-tax" class="input" v-model="f.store_tax_id" maxlength="120" placeholder="Facultatif, imprimé sur les factures" /></div>
          <div class="field span-2"><label for="st-addr">Adresse</label><input id="st-addr" class="input" v-model="f.store_address" maxlength="200" /></div>
          <div class="field"><label for="st-cur">Devise</label><input id="st-cur" class="input" v-model="f.currency" maxlength="10" list="currencies" /><datalist id="currencies"><option>FCFA</option><option>GNF</option><option>€</option><option>CDF</option><option>MAD</option></datalist></div>
          <div class="field"><label for="st-dec">Centimes</label><select id="st-dec" class="select" v-model.number="f.currency_decimals"><option :value="0">Sans centimes (FCFA, GNF…)</option><option :value="2">Avec centimes (€…)</option></select></div>
          <div class="field"><label for="st-cc">Indicatif téléphonique pour WhatsApp</label><input id="st-cc" class="input" v-model="f.phone_country_code" inputmode="numeric" maxlength="4" placeholder="Ex. : 221, 225, 223, 224" /><span class="hint">Ajouté devant les numéros des clients pour l’envoi des reçus.</span></div>
        </div>
      </section>
      <section class="panel">
        <div class="panel-head"><h2>Tickets et factures</h2></div>
        <div class="form-grid">
          <div class="field"><label for="st-w">Largeur du papier du ticket</label><select id="st-w" class="select" v-model="f.receipt_width"><option value="80">80 mm (standard)</option><option value="58">58 mm (petite imprimante)</option></select></div>
          <div class="field span-2"><label for="st-foot">Message en bas du ticket</label><input id="st-foot" class="input" v-model="f.receipt_footer" maxlength="300" /></div>
        </div>
        <label class="check"><input type="checkbox" v-model="f.receipt_show_balance" /><span>Afficher le solde du client sur le ticket<small>Le client voit ce qu'il doit encore au total.</small></span></label>
      </section>
      <section class="panel">
        <div class="panel-head"><h2>Règles de vente</h2></div>
        <div class="stack">
          <p class="small muted">Vendeurs et caissiers ne voient que la caisse. Plusieurs <b>vendeurs</b> préparent chacun le panier de leur client et l'envoient à la caisse ; ils peuvent changer le prix d'un article pour vendre <b>plus cher</b> que le prix fixé ici, jamais moins cher, et ne peuvent pas faire de remise. Le <b>caissier</b> voit la liste des ventes envoyées, en choisit une et l'encaisse <b>sans pouvoir la modifier</b> ; il ne vend pas lui-même. Les gestionnaires et l'administrateur peuvent vendre directement, baisser un prix et accorder des remises.</p>
          <label class="check"><input type="checkbox" v-model="f.managers_cash_directly" /><span>Le gérant et l’administrateur peuvent encaisser eux-mêmes<small>Désactivé : ils envoient leurs ventes à la caisse comme un vendeur, et c’est le caissier qui les encaisse (elles s’ajoutent à son total). Activé : ils encaissent directement, et la vente compte dans leur propre caisse, pas dans celle du caissier.</small></span></label>
          <label class="check"><input type="checkbox" v-model="f.cashier_can_sell_on_credit" /><span>Les caissiers peuvent encaisser à crédit<small>Le plafond de crédit de chaque client reste appliqué.</small></span></label>
          <label class="check"><input type="checkbox" v-model="f.allow_negative_stock" /><span>Autoriser la vente quand le stock est à zéro<small>Utile si tous les produits n’ont pas encore été comptés. Le stock deviendra négatif.</small></span></label>        </div>
      </section>
      <section class="panel">
        <div class="panel-head"><h2>TVA</h2></div>
        <div class="stack">
          <label class="check"><input type="checkbox" v-model="f.tax_enabled" /><span>Afficher la TVA sur les tickets et factures<small>Les prix de vente restent TTC (TVA comprise) : le logiciel calcule la part de TVA de chaque vente et la TVA collectée dans les rapports.</small></span></label>
          <div class="field" v-if="f.tax_enabled" style="max-width:240px"><label for="st-tax">Taux de TVA du magasin (%)</label><input id="st-tax" class="input num" v-model.number="f.tax_rate" inputmode="decimal" /><span class="hint">Un produit peut avoir son propre taux dans sa fiche (0 = exonéré).</span></div>
        </div>
      </section>
      <section class="panel">
        <div class="panel-head"><h2>Moyens de paiement</h2></div>
        <p class="small muted" style="margin-bottom:12px">« Espèces » est toujours proposé. Ajoutez vos services de paiement mobile un par un pour les suivre séparément (Orange Money, Wave, MTN MoMo, Moov Money…).</p>
        <div class="chips" style="flex-wrap:wrap;margin-bottom:12px">
          <span class="chip on">Espèces</span>
          <button v-for="(m, i) in f.payment_methods" :key="m" type="button" class="chip" @click="f.payment_methods.splice(i, 1)" :aria-label="'Retirer ' + m" style="display:inline-flex;align-items:center;gap:6px">{{ m }}<Icon name="x" size="sm" /></button>
        </div>
        <div class="row"><input class="input" v-model="newMethod" placeholder="Ex. : Orange Money" maxlength="40" @keydown.enter.prevent="addMethod" /><button type="button" class="btn" @click="addMethod" :disabled="!newMethod.trim()">Ajouter</button></div>
      </section>
      <div><button class="btn primary lg" :class="{ loading: busy }" :disabled="busy">Enregistrer les paramètres</button></div>
    </form>`,
};

const Users = {
  components: { Icon, Sheet, Skeleton },
  setup() {
    const rows = ref(null);
    const form = ref(null);
    const load = async () => {
      try {
        rows.value = await api.get('/users');
      } catch (e) {
        toastError(e);
      }
    };
    onMounted(load);
    const edit = (u) => {
      form.value = u
        ? { id: u.id, first_name: u.first_name, last_name: u.last_name, login: u.login || u.name, role: u.role, active: !!u.active, pin: '', sell_scope: u.sell_scope || 'all', lang: u.lang || 'fr' }
        : { first_name: '', last_name: '', login: '', role: 'cashier', active: true, pin: '', sell_scope: 'all', lang: 'fr' };
    };
    const save = async () => {
      const f = form.value;
      if (!f.id && !/^\d{4,8}$/.test(f.pin)) return toast('Le code PIN doit contenir 4 à 8 chiffres.', 'error');
      if (f.pin && !/^\d{4,8}$/.test(f.pin)) return toast('Le code PIN doit contenir 4 à 8 chiffres.', 'error');
      try {
        if (f.id) await api.put(`/users/${f.id}`, { first_name: f.first_name, last_name: f.last_name, login: f.login, role: f.role, active: f.active, pin: f.pin || undefined, sell_scope: f.sell_scope, lang: f.lang });
        else await api.post('/users', { first_name: f.first_name, last_name: f.last_name, login: f.login, role: f.role, pin: f.pin, sell_scope: f.sell_scope, lang: f.lang });
        toast('Utilisateur enregistré.', 'success');
        form.value = null;
        load();
      } catch (e) {
        toastError(e);
      }
    };
    return { rows, form, edit, save, store, when, initials, ROLE_HELP };
  },
  template: `
    <div class="stack" style="max-width:820px">
      <div class="row between"><p class="small muted">Chaque employé a son propre nom et son code PIN : on sait qui a fait chaque vente.</p><button type="button" class="btn primary" @click="edit(null)"><Icon name="plus" />Ajouter un employé</button></div>
      <Skeleton v-if="!rows" :rows="3" />
      <div v-else class="list">
        <button v-for="u in rows" :key="u.id" type="button" class="list-row" @click="edit(u)" :style="{ opacity: u.active ? 1 : 0.55 }">
          <span class="avatar">{{ initials(u.name) }}</span>
          <div class="main-col"><div class="title">{{ u.name }}<span v-if="!u.active" class="badge" style="margin-left:6px">Désactivé</span></div><div class="sub">{{ store.roles[u.role] }} · identifiant : {{ u.login || u.name }}<template v-if="u.lang === 'ar'"> · عربي</template><template v-if="u.role === 'seller'"> · {{ u.sell_scope === 'retail' ? 'détail uniquement' : 'détail et gros' }}</template><template v-if="u.last_seen"> · actif {{ when(u.last_seen) }}</template><template v-if="u.devices"> · {{ u.devices }} appareil(s) connecté(s)</template></div></div>
          <Icon name="chevronRight" size="sm" />
        </button>
      </div>
      <Sheet v-if="form" :title="form.id ? 'Modifier ' + form.first_name + ' ' + form.last_name : 'Nouvel employé'" size="narrow" @close="form = null">
        <form id="user-form" class="stack" @submit.prevent="save">
          <div class="form-grid">
            <div class="field"><label for="u-first">Prénom</label><input id="u-first" class="input" v-model="form.first_name" required maxlength="60" /></div>
            <div class="field"><label for="u-last">Nom</label><input id="u-last" class="input" v-model="form.last_name" :required="!form.id" maxlength="60" /></div>
          </div>
          <div class="field"><label for="u-login">Identifiant de connexion</label><input id="u-login" class="input" v-model="form.login" required maxlength="40" autocomplete="off" autocapitalize="none" /><span class="hint">L'employé se connecte avec cet identifiant et son code PIN. Il pourra changer lui-même son identifiant et son code PIN, mais pas son prénom ni son nom.</span></div>
          <div class="field"><span class="label">Langue de l’employé</span>
            <div class="seg block" role="group" aria-label="Langue de l’employé">
              <button type="button" :class="{ on: form.lang === 'fr' }" @click="form.lang = 'fr'">Français</button>
              <button type="button" :class="{ on: form.lang === 'ar' }" @click="form.lang = 'ar'">العربية</button>
            </div>
            <span class="hint">Langue de la caisse et des tickets de cet employé. Il pourra la changer lui-même depuis l’icône Paramètres.</span>
          </div>
          <div class="field"><span class="label">Rôle</span>
            <div class="list" style="border:1px solid var(--line)">
              <label v-for="(label, key) in store.roles" :key="key" class="list-row click" style="cursor:pointer">
                <input type="radio" :value="key" v-model="form.role" style="width:20px;height:20px;accent-color:var(--rail)" />
                <div class="main-col"><div class="title">{{ label }}</div><div class="sub" style="white-space:normal">{{ ROLE_HELP[key] }}</div></div>
              </label>
            </div>
          </div>
          <div class="field" v-if="form.role === 'seller'"><span class="label">Type de vente</span>
            <div class="list" style="border:1px solid var(--line)">
              <label class="list-row click" style="cursor:pointer">
                <input type="radio" value="all" v-model="form.sell_scope" style="width:20px;height:20px;accent-color:var(--rail)" />
                <div class="main-col"><div class="title">Vendeur détail et gros</div><div class="sub" style="white-space:normal">Vend au détail et en gros (et en demi-gros si le produit en a un), comme avant.</div></div>
              </label>
              <label class="list-row click" style="cursor:pointer">
                <input type="radio" value="retail" v-model="form.sell_scope" style="width:20px;height:20px;accent-color:var(--rail)" />
                <div class="main-col"><div class="title">Vendeur détail uniquement</div><div class="sub" style="white-space:normal">Ne voit que les prix de détail. Ne peut vendre ni en demi-gros ni en gros.</div></div>
              </label>
            </div>
          </div>
          <div class="field"><label for="u-pin">{{ form.id ? 'Nouveau code PIN (laisser vide pour ne pas changer)' : 'Code PIN (4 à 8 chiffres)' }}</label><input id="u-pin" class="input" v-model="form.pin" type="password" inputmode="numeric" maxlength="8" autocomplete="new-password" :required="!form.id" /></div>
          <label class="check" v-if="form.id"><input type="checkbox" v-model="form.active" /><span>Compte actif<small>Un compte désactivé ne peut plus se connecter ; son historique est conservé.</small></span></label>
        </form>
        <template #foot><button type="button" class="btn" @click="form = null">Annuler</button><button type="submit" form="user-form" class="btn primary">Enregistrer</button></template>
      </Sheet>
    </div>`,
};

// ---- Imprimante de tickets thermique (ESC/POS) et tiroir-caisse ---------------------------
const PrinterSettings = {
  components: { Icon, Skeleton },
  setup() {
    const s = store.settings;
    const printers = ref(null);
    const listError = ref('');
    const cur = s.printer || '';
    const mode = ref(cur.startsWith('tcp:') ? 'tcp' : cur); // '' | 'usb:<nom>' | 'tcp'
    const ip = ref(cur.startsWith('tcp:') ? cur.slice(4) : '');
    const f = ref({ receipt_width: s.receipt_width, auto_print: !!s.auto_print, printer_cut: s.printer_cut !== false, cash_drawer: !!s.cash_drawer });
    const busy = ref('');
    onMounted(async () => {
      try {
        const r = await api.get('/system/printers');
        printers.value = r.printers || [];
        listError.value = r.error || '';
      } catch (e) {
        printers.value = [];
        listError.value = e.message;
      }
    });
    const value = computed(() => (mode.value === 'tcp' ? (ip.value.trim() ? `tcp:${ip.value.trim()}` : '') : mode.value));
    const persist = async () => {
      await api.put('/settings', {
        printer: value.value,
        receipt_width: f.value.receipt_width,
        auto_print: f.value.auto_print && !!value.value,
        printer_cut: f.value.printer_cut,
        cash_drawer: f.value.cash_drawer && !!value.value,
      });
      await loadMe();
    };
    const run = async (label, fn, ok) => {
      busy.value = label;
      try {
        await fn();
        if (ok) toast(ok, 'success');
      } catch (e) {
        toastError(e);
      } finally {
        busy.value = '';
      }
    };
    const save = () => run('save', persist, 'Réglages de l’imprimante enregistrés.');
    const test = () => run('test', async () => {
      await persist();
      await sendTestTicket();
    }, 'Ticket d’essai envoyé à l’imprimante.');
    const drawer = () => run('drawer', async () => {
      await persist();
      await api.post('/system/drawer');
    }, 'Tiroir-caisse ouvert.');
    return { printers, listError, mode, ip, f, value, busy, save, test, drawer };
  },
  template: `
    <div class="stack loose" style="max-width:820px">
      <section class="panel">
        <div class="panel-head"><h2>Imprimante de tickets</h2></div>
        <div class="stack">
          <p class="small muted">Branchée à l'ordinateur serveur (USB) ou au réseau (Ethernet / Wi-Fi). Le ticket est dessiné par l'appareil qui vend (français et arabe corrects) puis envoyé directement à l'imprimante, sans fenêtre d'impression — même depuis un téléphone.</p>
          <div class="field"><label for="pr-mode">Imprimante</label>
            <select id="pr-mode" class="select" v-model="mode">
              <option value="">Aucune : impression par le navigateur</option>
              <option v-for="p in printers || []" :key="p.name" :value="'usb:' + p.name">{{ p.name }} (USB / Windows)</option>
              <option value="tcp">Imprimante réseau (adresse IP)</option>
              <option v-if="mode.startsWith('usb:') && printers && !printers.some(p => 'usb:' + p.name === mode)" :value="mode">{{ mode.slice(4) }} (introuvable)</option>
            </select>
            <span class="hint" v-if="printers && !printers.length">Aucune imprimante trouvée dans Windows{{ listError ? ' (' + listError + ')' : '' }}. Installez son pilote (ou « Generic / Text Only »), ou utilisez une imprimante réseau.</span>
          </div>
          <div class="field" v-if="mode === 'tcp'"><label for="pr-ip">Adresse IP de l'imprimante</label><input id="pr-ip" class="input" v-model="ip" dir="ltr" placeholder="192.168.1.50 ou 192.168.1.50:9100" /><span class="hint">Port 9100 par défaut. L'adresse s'imprime souvent en maintenant le bouton FEED à l'allumage.</span></div>
          <div class="field"><span class="label">Largeur du papier</span>
            <div class="seg"><button type="button" :class="{ on: f.receipt_width === '80' }" @click="f.receipt_width = '80'">80 mm</button><button type="button" :class="{ on: f.receipt_width === '58' }" @click="f.receipt_width = '58'">58 mm</button></div>
          </div>
          <label class="check"><input type="checkbox" v-model="f.auto_print" :disabled="!value" /><span>Imprimer le ticket automatiquement après chaque vente</span></label>
          <label class="check"><input type="checkbox" v-model="f.printer_cut" /><span>Couper le papier après chaque ticket<small>Si l'imprimante a un massicot.</small></span></label>
          <label class="check"><input type="checkbox" v-model="f.cash_drawer" :disabled="!value" /><span>Ouvrir le tiroir-caisse à chaque vente payée en espèces<small>Tiroir branché sur la prise RJ11 de l'imprimante.</small></span></label>
          <div class="row wrap">
            <button type="button" class="btn primary" :class="{ loading: busy === 'save' }" :disabled="!!busy" @click="save">Enregistrer</button>
            <button type="button" class="btn" :class="{ loading: busy === 'test' }" :disabled="!!busy || !value" @click="test"><Icon name="printer" />Imprimer un ticket d'essai</button>
            <button v-if="f.cash_drawer" type="button" class="btn" :class="{ loading: busy === 'drawer' }" :disabled="!!busy || !value" @click="drawer"><Icon name="coins" />Ouvrir le tiroir</button>
          </div>
          <p class="xsmall faint">Sans imprimante réglée, le bouton « Ticket » ouvre la fenêtre d'impression du navigateur (marges : aucune).</p>
          <p class="xsmall faint">Si la caisse démarre avec Windows sous le compte système, une imprimante installée seulement pour votre utilisateur peut ne pas apparaître : voir le guide d'installation.</p>
        </div>
      </section>
    </div>`,
};

// « Wi-Fi de la caisse » : l'ordinateur serveur crée son propre Wi-Fi (point d'accès de Windows).
const Hotspot = {
  components: { Icon, Skeleton },
  emits: ['changed'],
  setup(props, { emit }) {
    const hs = ref(null);
    const busy = ref('');
    const editing = ref(false);
    const form = ref({ ssid: '', passphrase: '' });
    const showPass = ref(false);
    const load = async () => {
      try {
        hs.value = await api.get('/system/hotspot');
      } catch (e) {
        toastError(e);
      }
    };
    onMounted(load);
    const toggle = async (on) => {
      if (!on) {
        const ok = await ask({
          title: 'Éteindre le Wi-Fi de la caisse ?',
          message: "Les appareils connectés à ce Wi-Fi perdront la caisse. Ils devront passer par le Wi-Fi de la box.",
          confirm: 'Éteindre',
          danger: true,
        });
        if (!ok) return;
      }
      busy.value = 'toggle';
      try {
        hs.value = await api.put('/system/hotspot', { enabled: on });
        toast(on ? 'Wi-Fi de la caisse allumé' : 'Wi-Fi de la caisse éteint');
        emit('changed');
      } catch (e) {
        toastError(e);
        await load();
      } finally {
        busy.value = '';
      }
    };
    const startEdit = () => {
      form.value = { ssid: hs.value.ssid, passphrase: hs.value.passphrase };
      editing.value = true;
    };
    const save = async () => {
      const ok = await ask({
        title: 'Changer le nom ou le mot de passe ?',
        message: 'Les appareils déjà connectés seront déconnectés : il faudra les reconnecter avec le nouveau mot de passe (ou rescanner le QR code).',
        confirm: 'Changer',
      });
      if (!ok) return;
      busy.value = 'save';
      try {
        hs.value = await api.put('/system/hotspot', form.value);
        editing.value = false;
        toast('Wi-Fi de la caisse modifié');
      } catch (e) {
        toastError(e);
      } finally {
        busy.value = '';
      }
    };
    return { hs, busy, editing, form, showPass, toggle, startEdit, save, load };
  },
  template: `
    <section class="panel">
      <div class="panel-head"><h2>Wi-Fi de la caisse</h2><span class="badge paid">Recommandé</span></div>
      <Skeleton v-if="!hs" :rows="2" />
      <div v-else class="stack">
        <p class="small muted" style="margin:0">Cet ordinateur crée <b>son propre Wi-Fi</b>. Les téléphones et tablettes s'y connectent directement :
          ça marche même quand la box du magasin bloque les appareils entre eux, et l'adresse de la caisse ne change jamais
          (<b dir="ltr">{{ hs.url }}</b>). Le logiciel l'allume au démarrage et le rallume s'il s'éteint.</p>
        <div v-if="!hs.supported" class="alert"><Icon name="wifi" /><span>Disponible uniquement quand le serveur tourne sur un ordinateur Windows.</span></div>
        <template v-else>
          <label class="check"><input type="checkbox" :checked="hs.enabled" :disabled="!!busy" @change="toggle($event.target.checked)" />
            <span>Créer et garder allumé le Wi-Fi de la caisse<small>Limite de Windows : 8 appareils connectés en même temps. L'ordinateur doit rester relié à la box (câble ou Wi-Fi) : il partage sa connexion Internet avec les appareils.</small></span></label>
          <div v-if="busy === 'toggle'" class="xsmall faint">Windows allume ou éteint le Wi-Fi… (quelques secondes)</div>
          <div v-if="hs.message || hs.watchError" class="alert danger"><Icon name="wifi" /><span>{{ hs.message || hs.watchError }}</span></div>
          <div v-if="hs.ok && hs.enabled !== hs.on && !busy" class="xsmall faint">
            {{ hs.on ? 'Le Wi-Fi est allumé (par Windows) mais le logiciel ne le surveille pas.' : 'Le Wi-Fi est éteint : le logiciel le rallume dans la minute.' }}
          </div>
          <template v-if="hs.ok && hs.ssid">
            <div class="qr-card">
              <div class="qr" v-if="hs.wifiQr" v-html="hs.wifiQr"></div>
              <div class="stack">
                <div class="xsmall faint">1. Se connecter au Wi-Fi (scannez avec l'appareil photo)</div>
                <div class="kv">
                  <div><span>Nom du Wi-Fi</span><span dir="ltr">{{ hs.ssid }}</span></div>
                  <div><span>Mot de passe</span><span dir="ltr">{{ showPass ? hs.passphrase : '••••••••' }} <button type="button" class="btn ghost sm" @click="showPass = !showPass">{{ showPass ? 'Masquer' : 'Afficher' }}</button></span></div>
                  <div><span>État</span><span>{{ hs.on ? 'Allumé' : 'Éteint' }}<template v-if="hs.on"> · {{ hs.clients }} appareil(s) connecté(s) sur {{ hs.max }}</template></span></div>
                </div>
                <div><button v-if="!editing" type="button" class="btn sm" @click="startEdit"><Icon name="edit" />Changer le nom ou le mot de passe</button></div>
              </div>
            </div>
            <form v-if="editing" class="stack" @submit.prevent="save">
              <div class="field"><label for="hs-ssid">Nom du Wi-Fi</label><input id="hs-ssid" class="input" v-model.trim="form.ssid" required maxlength="32" dir="ltr" placeholder="Caisse Magasin" /><span class="hint">Le nom que les employés voient dans la liste des Wi-Fi.</span></div>
              <div class="field"><label for="hs-pass">Mot de passe</label><input id="hs-pass" class="input" v-model="form.passphrase" required minlength="8" maxlength="63" dir="ltr" autocomplete="off" /><span class="hint">8 caractères minimum, sans accents. Ne le donnez qu'aux employés.</span></div>
              <div class="row"><button type="submit" class="btn primary" :class="{ loading: busy === 'save' }" :disabled="!!busy">Enregistrer</button><button type="button" class="btn ghost" @click="editing = false">Annuler</button></div>
            </form>
            <div class="qr-card">
              <div class="qr" v-html="hs.appQr"></div>
              <div class="stack">
                <div class="xsmall faint">2. Une fois connecté à ce Wi-Fi, ouvrir la caisse</div>
                <div class="url-big" dir="ltr">{{ hs.installUrl || hs.url }}</div>
                <div v-if="hs.installUrl" class="xsmall faint">Première fois sur l'appareil : installation du certificat, puis <span dir="ltr">{{ hs.url }}</span>. Un appareil déjà installé via la box n'a rien à refaire : seule l'adresse change.</div>
              </div>
            </div>
          </template>
        </template>
      </div>
    </section>`,
};

const Devices = {
  components: { Icon, Skeleton, Hotspot },
  setup() {
    const net = ref(null);
    const load = async () => {
      try {
        net.value = await api.get('/system/network');
      } catch (e) {
        toastError(e);
      }
    };
    onMounted(load);
    const here = location.origin;
    // L'administrateur a déjà l'adresse du Wi-Fi de la caisse dans la carte du haut
    const shownUrls = computed(() => (net.value?.urls || []).filter((u) => !(u.hotspot && can('settings.manage'))));
    return { net, here, can, load, shownUrls };
  },
  template: `
    <div class="stack loose" style="max-width:820px">
      <Hotspot v-if="can('settings.manage')" @changed="load" />
      <Skeleton v-if="!net" :rows="3" />
      <template v-else>
        <div v-if="net.https" class="alert"><Icon name="shield" /><span>Connexion sécurisée (HTTPS) disponible : elle permet la <b>caméra</b> (scan des codes-barres, photos) et la <b>vente sans réseau</b>. À faire une seule fois par appareil : ouvrir l'adresse d'installation, installer le certificat du magasin, puis utiliser l'adresse sécurisée.</span></div>
        <section class="panel" v-for="u in shownUrls" :key="u.url">
          <div class="panel-head" v-if="u.hotspot"><h2>Par le Wi-Fi de la caisse</h2></div>
          <div class="panel-head" v-else-if="net.urls.some((x) => x.hotspot)"><h2>Par le Wi-Fi de la box</h2></div>
          <div class="qr-card">
            <div class="qr" v-html="u.installQr || u.qr"></div>
            <div class="stack">
              <template v-if="u.secureUrl">
                <div class="xsmall faint">1re fois sur un appareil : installation</div>
                <div class="url-big">{{ u.installUrl }}</div>
                <div class="xsmall faint">Ensuite, adresse de la caisse</div>
                <div class="url-big">{{ u.secureUrl }}</div>
                <ol class="steps">
                  <li v-if="u.hotspot">Connectez le téléphone ou la tablette au <b>Wi-Fi de la caisse</b>.</li>
                  <li v-else>Connectez le téléphone ou la tablette au <b>même Wi-Fi</b> que cet ordinateur.</li>
                  <li>Scannez ce code avec l'appareil photo : la page d'installation explique comment installer le certificat (Android, iPhone).</li>
                  <li>Ouvrez ensuite l'adresse sécurisée et choisissez <b>« Ajouter à l'écran d'accueil »</b> dans le menu du navigateur.</li>
                </ol>
              </template>
              <template v-else>
                <div class="xsmall faint">Adresse à ouvrir sur les téléphones et tablettes</div>
                <div class="url-big">{{ u.url }}</div>
                <ol class="steps">
                  <li v-if="u.hotspot">Connectez le téléphone ou la tablette au <b>Wi-Fi de la caisse</b>.</li>
                  <li v-else>Connectez le téléphone ou la tablette au <b>même Wi-Fi</b> que cet ordinateur.</li>
                  <li>Scannez ce code avec l'appareil photo, ou tapez l'adresse dans le navigateur (Chrome, Safari).</li>
                  <li>Dans le menu du navigateur, choisissez <b>« Ajouter à l'écran d'accueil »</b> : l'application s'ouvrira comme une appli.</li>
                </ol>
              </template>
            </div>
          </div>
        </section>
        <div v-if="!net.urls.length" class="alert danger"><Icon name="wifi" /><span>L'ordinateur serveur n'est connecté à aucun réseau. Connectez-le au Wi-Fi du magasin, puis rouvrez cette page.</span></div>
        <section class="panel">
          <div class="kv">
            <div><span>Nom de l'ordinateur serveur</span><span>{{ net.hostname }}</span></div>
            <div><span>Appareils connectés en ce moment</span><span>{{ net.connected }}</span></div>
            <div><span>Adresse utilisée par cet appareil</span><span>{{ here }}{{ net.secure ? ' (sécurisée)' : '' }}</span></div>
          </div>
          <p class="xsmall faint" style="margin-top:12px">Un téléphone n'arrive pas à ouvrir la caisse par le Wi-Fi de la box (« site inaccessible ») ? La box isole souvent les appareils entre eux (Wi-Fi invité, isolation). Utilisez le <b>Wi-Fi de la caisse</b> : son adresse ne change jamais. Avec la box, demandez à votre fournisseur Internet de « réserver » l'adresse IP de l'ordinateur serveur, pour qu'elle ne change pas.</p>
        </section>
      </template>
    </div>`,
};

const Backups = {
  components: { Icon, Skeleton },
  setup() {
    const rows = ref(null);
    const busy = ref(false);
    const resetting = ref(false);
    const reset = async () => {
      const word = await ask({
        title: 'Effacer toutes les données ?',
        message: 'Produits, rayons, clients et leurs dettes, fournisseurs, ventes, réceptions, mouvements de stock et dépenses seront effacés. Les employés et les réglages sont conservés.\n\nUne sauvegarde complète est faite juste avant.',
        input: { label: 'Tapez EFFACER pour confirmer', placeholder: 'EFFACER', required: true },
        confirm: 'Tout effacer',
        danger: true,
      });
      if (!word) return;
      resetting.value = true;
      try {
        const r = await api.post('/system/reset', { confirm: word });
        try {
          localStorage.removeItem('gm_cart');
          localStorage.removeItem('gm_held');
        } catch {
          /* stockage indisponible */
        }
        await Promise.all([loadMe(), loadProducts()]);
        toast(`Données effacées. Sauvegarde gardée : ${r.backup}`, 'success', 6000);
        load();
      } catch (e) {
        toastError(e);
      } finally {
        resetting.value = false;
      }
    };
    const dir = ref('');
    const lastCopy = ref(null);
    const fileInput = ref(null);
    const load = async () => {
      try {
        const r = await api.get('/system/backups');
        rows.value = r.files;
        dir.value = r.dir;
        lastCopy.value = r.lastCopy;
      } catch (e) {
        toastError(e);
      }
    };
    onMounted(load);
    const now = async () => {
      busy.value = true;
      try {
        await api.post('/system/backups');
        toast('Sauvegarde créée.', 'success');
        load();
      } catch (e) {
        toastError(e);
      } finally {
        busy.value = false;
      }
    };
    const saveDir = async () => {
      busy.value = true;
      try {
        const r = await api.put('/system/backups/dir', { dir: dir.value });
        lastCopy.value = r.lastCopy;
        toast(dir.value ? 'Dossier enregistré : une copie y a été faite.' : 'Copie externe désactivée.', 'success');
        load();
      } catch (e) {
        toastError(e);
      } finally {
        busy.value = false;
      }
    };
    const restored = (r) => {
      try {
        localStorage.removeItem('gm_cart');
        localStorage.removeItem('gm_held');
      } catch {
        /* stockage indisponible */
      }
      window.alert(`Données restaurées. Une copie de sécurité a été gardée (${r.safety}). Reconnectez-vous.`);
      window.location.reload();
    };
    const confirmRestore = (label) =>
      ask({
        title: 'Restaurer cette sauvegarde ?',
        message: `${label}\n\nToutes les données actuelles (produits, ventes, clients, stock…) seront remplacées par celles de la sauvegarde. Une copie de sécurité est faite juste avant. Tous les appareils devront se reconnecter.`,
        input: { label: 'Tapez RESTAURER pour confirmer', placeholder: 'RESTAURER', required: true },
        confirm: 'Restaurer',
        danger: true,
      }).then((w) => String(w || '').trim().toUpperCase() === 'RESTAURER');
    const restoreName = async (name) => {
      if (!(await confirmRestore(name))) return;
      busy.value = true;
      try {
        restored(await api.post(`/system/backups/${encodeURIComponent(name)}/restore`));
      } catch (e) {
        toastError(e);
      } finally {
        busy.value = false;
      }
    };
    const restoreFile = async (e) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file || !(await confirmRestore(file.name))) return;
      busy.value = true;
      try {
        restored(await api.upload('/system/restore-upload', file));
      } catch (err) {
        toastError(err);
      } finally {
        busy.value = false;
      }
    };
    const size = (b) => `${(b / 1024 / 1024).toFixed(1).replace('.', ',')} Mo`;
    const url = (name) => api.url(`/system/backups/${encodeURIComponent(name)}`);
    return { rows, busy, now, size, url, when, reset, resetting, store, dir, lastCopy, saveDir, restoreName, restoreFile, fileInput };
  },
  template: `
    <div class="stack" style="max-width:820px">
      <div class="alert"><Icon name="database" /><span>Une sauvegarde automatique est faite au démarrage puis toutes les heures, et à chaque fermeture de caisse, dans le dossier <b>backups</b> du logiciel.</span></div>
      <div v-if="rows && !dir" class="alert" role="alert" :style="{ color: 'var(--credit-ink)' }"><Icon name="database" /><span><b>Aucune copie hors de cet ordinateur.</b> Si l'ordinateur serveur tombe en panne, les données et les sauvegardes sont perdues ensemble. Indiquez ci-dessous un dossier synchronisé avec le cloud (Google Drive pour ordinateur…) ou une clé USB.</span></div>
      <section class="panel">
        <div class="panel-head"><h2>Copier aussi les sauvegardes vers…</h2></div>
        <div class="stack">
          <div class="row"><input class="input" v-model="dir" dir="ltr" placeholder="Ex. : E:\\Sauvegardes ou C:\\Users\\Gerant\\Google Drive\\Caisse" /><button type="button" class="btn" :disabled="busy" @click="saveDir">Enregistrer</button></div>
          <p class="xsmall faint">Dossier de l'ordinateur serveur. Chaque sauvegarde (automatique ou manuelle) y est copiée.</p>
          <p v-if="lastCopy" class="small" :style="{ color: lastCopy.ok ? 'var(--paid-ink)' : 'var(--credit-ink)' }">{{ lastCopy.ok ? 'Dernière copie réussie le ' + lastCopy.at : 'Échec de la dernière copie (' + lastCopy.at + ') : ' + lastCopy.error }}</p>
        </div>
      </section>
      <div class="row wrap">
        <button type="button" class="btn primary" :class="{ loading: busy }" :disabled="busy" @click="now"><Icon name="database" />Sauvegarder maintenant</button>
        <button type="button" class="btn" :disabled="busy" @click="fileInput.click()"><Icon name="upload" />Restaurer depuis un fichier…</button>
        <input ref="fileInput" type="file" accept=".db" class="sr-only" @change="restoreFile" />
      </div>
      <Skeleton v-if="!rows" :rows="3" />
      <div v-else-if="rows.length" class="list">
        <div v-for="b in rows.slice(0, 30)" :key="b.name" class="list-row">
          <div class="main-col"><div class="title">{{ b.name }}</div><div class="sub">{{ when(b.date.replace('T', ' ')) }} · {{ size(b.size) }}</div></div>
          <button type="button" class="btn sm" :disabled="busy" @click="restoreName(b.name)"><Icon name="undo" size="sm" />Restaurer</button>
          <a class="btn sm" :href="url(b.name)"><Icon name="download" size="sm" />Télécharger</a>
        </div>
      </div>
      <p v-else class="small muted">Aucune sauvegarde pour l'instant.</p>
      <p class="xsmall faint">La restauration remplace toutes les données sans arrêter le logiciel ; une copie de sécurité « avant-restauration » est faite juste avant.</p>
      <section class="panel" style="margin-top:16px">
        <div class="panel-head"><h2>Repartir à zéro</h2></div>
        <p class="small muted" style="margin-bottom:12px">{{ store.settings.demo_data ? 'Vous utilisez les données de démonstration. ' : '' }}Efface les produits, clients, ventes, stocks et dépenses pour commencer avec vos vraies données. Les employés et les réglages restent.</p>
        <button type="button" class="btn danger" :class="{ loading: resetting }" :disabled="resetting" @click="reset"><Icon name="trash" />Effacer toutes les données…</button>
      </section>
    </div>`,
};

export default {
  components: { StoreSettings, PrinterSettings, Users, Devices, Backups, Account: MyAccount },
  setup() {
    const tabs = computed(() =>
      [
        { id: 'magasin', label: 'Magasin & ventes', perm: 'settings.manage' },
        { id: 'imprimante', label: 'Imprimante & tiroir', perm: 'settings.manage' },
        { id: 'utilisateurs', label: 'Employés', perm: 'users.manage' },
        { id: 'appareils', label: 'Connecter un appareil' },
        { id: 'sauvegardes', label: 'Sauvegardes', perm: 'backup' },
        { id: 'compte', label: 'Langue et code PIN' },
      ].filter((x) => !x.perm || can(x.perm)),
    );
    const tab = computed(() => (tabs.value.some((x) => x.id === route.query.onglet) ? route.query.onglet : tabs.value[0].id));
    const setTab = (id) => setQuery({ onglet: id });
    return { tabs, tab, setTab, can };
  },
  template: `
    <div class="page">
      <div class="page-head"><h1>{{ can('settings.manage') ? t('Paramètres') : t('Mon compte') }}</h1></div>
      <nav class="tabs"><button v-for="x in tabs" :key="x.id" type="button" :class="{ on: tab === x.id }" @click="setTab(x.id)">{{ t(x.label) }}</button></nav>
      <StoreSettings v-if="tab === 'magasin'" />
      <PrinterSettings v-else-if="tab === 'imprimante'" />
      <Users v-else-if="tab === 'utilisateurs'" />
      <Devices v-else-if="tab === 'appareils'" />
      <Backups v-else-if="tab === 'sauvegardes'" />
      <Account v-else />
    </div>`,
};
