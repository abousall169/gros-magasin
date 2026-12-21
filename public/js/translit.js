// Écriture phonétique du français en lettres arabes (transcription, pas traduction) :
// « canette » → كانيت, « carton » → كارتون. Sert aux noms de produits et aux unités quand l'interface est en arabe.
// Les règles couvrent le vocabulaire courant d'un magasin ; un nom arabe saisi à la main sur la fiche produit
// reste toujours prioritaire.

const VOWELS = 'aeiouyàâäéèêëîïôöùûüœ';
const isV = (c) => !!c && VOWELS.includes(c);
const SOFT = 'eiyéèêë'; // c et g se prononcent « s » et « j » devant ces lettres
const soft = (ch) => !!ch && SOFT.includes(ch);

// Abréviations d'unités, écrites en entier.
const ABBR = {
  kg: 'كغ', g: 'غ', mg: 'ملغ', l: 'ل', dl: 'دل', cl: 'سل', ml: 'مل', cm: 'سم', mm: 'مم', m: 'م', xl: 'اكس ال',
};

function word(w) {
  const n = w.length;
  const out = [];
  // Une voyelle en début de mot s'écrit avec un alif.
  const vowel = (letter) => {
    if (!out.length && letter !== 'ا') out.push('ا');
    out.push(letter);
  };
  let i = 0;
  while (i < n) {
    const c = w[i];
    const c1 = w[i + 1] || '';
    const c2 = w[i + 2] || '';
    const prev = w[i - 1] || '';
    const rest = w.slice(i);

    // --- Groupes de lettres ---
    if (rest.startsWith('eau')) { vowel(out.length ? 'و' : 'او'); i += 3; continue; }
    if (rest.startsWith('ch')) { out.push('ش'); i += 2; continue; }
    if (rest.startsWith('ph')) { out.push('ف'); i += 2; continue; }
    if (rest.startsWith('th')) { out.push('ت'); i += 2; continue; }
    if (rest.startsWith('gn')) { out.push('ني'); i += 2; continue; }
    if (rest.startsWith('qu')) { out.push('ك'); i += 2; continue; }
    if (rest.startsWith('ck')) { out.push('ك'); i += 2; continue; }
    if (c === 'g' && c1 === 'u' && soft(c2)) { out.push('غ'); i += 2; continue; }
    if (rest.startsWith('sc') && soft(c2)) { out.push('س'); i += 2; continue; }
    if (rest.startsWith('oi')) { out.push('و', 'ا'); i += 2; continue; }
    if (rest.startsWith('ou')) { vowel('و'); i += 2; continue; }
    if (rest.startsWith('au') || rest.startsWith('eu')) { vowel('و'); i += 2; continue; }
    if (rest.startsWith('ai') || rest.startsWith('ei') || rest.startsWith('ay') || rest.startsWith('ey')) { vowel('ي'); i += 2; continue; }
    if (rest === 'ent' && prev === 'm') { out.push('ا', 'ن'); break; } // -ment

    // --- Lettres muettes en fin de mot ---
    if (n > 2 && i === n - 1) {
      if (c === 'e' || c === 's' || c === 'x') { i++; continue; }
      if ((c === 't' || c === 'd' || c === 'z') && isV(prev)) { i++; continue; }
    }
    if (n > 3 && c === 'e' && c1 === 's' && i === n - 2) { i += 2; continue; } // pluriel -es

    // --- Voyelles ---
    if (c === 'a' || c === 'à' || c === 'â' || c === 'ä') { vowel('ا'); i++; continue; }
    if (c === 'é' || c === 'è' || c === 'ê' || c === 'ë') { vowel('ي'); i++; continue; }
    if (c === 'i' || c === 'î' || c === 'ï' || c === 'y') {
      if (c === 'y' && out.length === 0 && isV(c1)) out.push('ي');
      else vowel('ي');
      i++;
      continue;
    }
    if (c === 'o' || c === 'ô' || c === 'ö' || c === 'u' || c === 'ù' || c === 'û' || c === 'ü') { vowel('و'); i++; continue; }
    if (c === 'œ') { vowel('ا'); i++; continue; }
    if (c === 'e') {
      if ((c1 === 'n' || c1 === 'm') && !isV(c2)) { vowel('ا'); out.push(c1 === 'n' ? 'ن' : 'م'); i += 2; continue; }
      if (n <= 2) { out.push('و'); i++; continue; } // de, le, ne, je…
      vowel(out.length ? 'ي' : 'ا');
      i++;
      continue;
    }

    // --- Consonnes ---
    switch (c) {
      case 'b': out.push('ب'); break;
      case 'p': out.push('ب'); break;
      case 'c': out.push(soft(c1) ? 'س' : 'ك'); break;
      case 'ç': out.push('س'); break;
      case 'd': out.push('د'); break;
      case 'f': out.push('ف'); break;
      case 'g': out.push(soft(c1) ? 'ج' : 'غ'); break;
      case 'h': break; // muet
      case 'j': out.push('ج'); break;
      case 'k': out.push('ك'); break;
      case 'q': out.push('ك'); break;
      case 'l': out.push('ل'); break;
      case 'm': out.push('م'); break;
      case 'n': out.push('ن'); break;
      case 'r': out.push('ر'); break;
      case 's': out.push(isV(prev) && isV(c1) ? 'ز' : 'س'); break;
      case 't': out.push('ت'); break;
      case 'v': out.push('ف'); break;
      case 'w': out.push('و'); break;
      case 'x': out.push('ك', 'س'); break;
      case 'z': out.push('ز'); break;
      default: out.push(c);
    }
    i++;
  }
  // Lettre doublée (tt, ll, ss…) : une seule lettre.
  return out.join('').replace(/(.)\1+/gu, '$1');
}

/** Écrit un texte français en lettres arabes (chiffres, ponctuation et texte déjà arabe inchangés). */
export function toArabic(text) {
  return String(text ?? '').replace(/[A-Za-zÀ-ÿŒœ]+/g, (token) => {
    const w = token.toLowerCase();
    return ABBR[w] || word(w);
  });
}

/** Nom d'un produit en arabe : le nom saisi à la main, sinon l'écriture phonétique du nom français. */
export const arabicName = (name, nameAr) => (nameAr && String(nameAr).trim()) || toArabic(name);
