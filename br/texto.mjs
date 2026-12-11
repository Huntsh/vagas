// Utilitários de texto em pt-BR: normalização sem acento, limpeza de HTML e
// busca de termos por palavra inteira.

const ENTIDADES = {
  nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'",
  ndash: '–', mdash: '—', hellip: '…', bull: '•', middot: '·',
};

/** Minúsculas, sem acento e com espaços colapsados. */
const ACENTOS = { á: 'a', à: 'a', â: 'a', ã: 'a', ä: 'a', é: 'e', è: 'e', ê: 'e', ë: 'e', í: 'i', ì: 'i', î: 'i', ï: 'i',
  ó: 'o', ò: 'o', ô: 'o', õ: 'o', ö: 'o', ú: 'u', ù: 'u', û: 'u', ü: 'u', ç: 'c', ñ: 'n' };
// No celular (Hermes) String.prototype.normalize pode faltar ou não decompor acentos.
const TEM_NFD = (() => { try { return 'á'.normalize('NFD').length === 2; } catch { return false; } })();
const semAcento = TEM_NFD
  ? (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '')
  : (s) => s.toLowerCase().replace(/[áàâãäéèêëíìîïóòôõöúùûüçñ]/g, (c) => ACENTOS[c]);

export function normalizar(texto) {
  return semAcento(String(texto ?? ''))
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Converte a descrição da Gupy (HTML, com &nbsp; e títulos colados no texto)
 * em texto corrido legível.
 */
export function limparHtml(html) {
  return String(html ?? '')
    .replace(/<\s*(br|\/p|\/li|\/h\d|\/div)\s*\/?>/gi, '\n')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (m, ent) => {
      const e = ent.toLowerCase();
      if (e.startsWith('#x')) return String.fromCodePoint(parseInt(e.slice(2), 16));
      if (e.startsWith('#')) return String.fromCodePoint(parseInt(e.slice(1), 10));
      return ENTIDADES[e] ?? m;
    })
    .replace(/[ \t ]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .trim();
}

function escaparRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const cacheRegex = new Map();

/**
 * Regex que encontra `termo` como palavra inteira dentro de texto já normalizado.
 * "pl" casa com "QA Pl" e "Jr/Pl", mas não com "aplicação".
 */
export function regexTermo(termo) {
  const t = normalizar(termo);
  if (!cacheRegex.has(t)) {
    // Fronteira: início/fim ou qualquer coisa que não seja letra ou número.
    cacheRegex.set(t, new RegExp(`(?:^|[^a-z0-9])${escaparRegex(t)}(?=$|[^a-z0-9])`));
  }
  return cacheRegex.get(t);
}

/** `textoNormalizado` contém `termo` como palavra inteira? */
export function contemTermo(textoNormalizado, termo) {
  return regexTermo(termo).test(textoNormalizado);
}

/**
 * Um termo pode ter variações separadas por "|": "produtor rural|produtores rurais".
 * O primeiro é o nome exibido; qualquer variação conta como presença.
 */
export function nomeTermo(termo) {
  return String(termo).split('|')[0].trim();
}

/** `textoNormalizado` contém o termo ou alguma das variações dele? */
export function contemAlgum(textoNormalizado, termo) {
  return String(termo).split('|').some((v) => v.trim() && contemTermo(textoNormalizado, v.trim()));
}

/** Termos de `lista` presentes em `textoNormalizado` (nomes exibidos, na ordem, sem repetição). */
export function termosPresentes(textoNormalizado, lista) {
  const vistos = new Set();
  const out = [];
  for (const termo of lista || []) {
    const nome = nomeTermo(termo);
    const chave = normalizar(nome);
    if (vistos.has(chave)) continue;
    vistos.add(chave);
    if (contemAlgum(textoNormalizado, termo)) out.push(nome);
  }
  return out;
}
