// Utilitários de texto em pt-BR: normalização sem acento, limpeza de HTML e
// busca de termos por palavra inteira.

const ENTIDADES = {
  nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'",
  ndash: '–', mdash: '—', hellip: '…', bull: '•', middot: '·',
};

/** Minúsculas, sem acento e com espaços colapsados. */
export function normalizar(texto) {
  return String(texto ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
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

/** Termos de `lista` presentes em `textoNormalizado`, na ordem da lista, sem repetição. */
export function termosPresentes(textoNormalizado, lista) {
  const vistos = new Set();
  const out = [];
  for (const termo of lista || []) {
    const n = normalizar(termo);
    if (vistos.has(n)) continue;
    vistos.add(n);
    if (contemTermo(textoNormalizado, n)) out.push(termo);
  }
  return out;
}
