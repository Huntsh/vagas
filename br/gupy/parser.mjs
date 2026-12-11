// Parser da resposta da API pública do portal Gupy.
//
// Usa as regras de segurança do career-ops (providers/gupy.mjs, cópia sem Node em seguranca.mjs) para as
// regras de segurança: descarta vagas confidenciais, sem título, sem empresa
// ou com link fora de https://*.gupy.io. Por cima disso guarda o que a
// adaptação Brasil precisa: o `id` da vaga (chave de deduplicação), cidade,
// estado, modelo de trabalho, tipo de contratação e a descrição em texto.

import { normalizarVagaGupy } from './seguranca.mjs';
import { limparHtml } from '../texto.mjs';

const MODELO = { remote: 'remoto', hybrid: 'híbrido', 'on-site': 'presencial' };

/** Lança erro descritivo se a resposta não tiver o envelope { data: [...] }. */
export function extrairLinhas(json) {
  if (!json || typeof json !== 'object' || !Array.isArray(json.data)) {
    const recebido = json && typeof json === 'object' ? `chaves [${Object.keys(json).join(', ')}]` : typeof json;
    throw new Error(`gupy: resposta inesperada da API (esperado { data: [...] }, veio ${recebido})`);
  }
  return json.data;
}

/**
 * Converte uma linha crua da API numa vaga normalizada, ou null se ela deve
 * ser descartada.
 *
 * @returns {null | {
 *   fonte: 'gupy', id: string, titulo: string, empresa: string, url: string,
 *   cidade: string, estado: string, modelo: string, tipo: string,
 *   publicadaEm: string|null, prazo: string|null, descricao: string,
 *   afirmativa: boolean
 * }}
 */
export function parseVagaGupy(raw) {
  const base = normalizarVagaGupy(raw);
  if (!base) return null;
  const id = raw.id;
  if (!(typeof id === 'number' || (typeof id === 'string' && id.trim()))) return null;

  const texto = (v) => (typeof v === 'string' ? v.trim() : '');
  const data = (v) => {
    const t = texto(v);
    return t && !Number.isNaN(Date.parse(t)) ? t.slice(0, 10) : null;
  };

  return {
    fonte: 'gupy',
    id: String(id).trim(),
    titulo: base.title,
    empresa: base.company,
    url: base.url,
    cidade: texto(raw.city),
    estado: texto(raw.state),
    modelo: MODELO[texto(raw.workplaceType)] || texto(raw.workplaceType) || 'não informado',
    tipo: texto(raw.type),
    publicadaEm: data(raw.publishedDate),
    prazo: data(raw.applicationDeadline),
    descricao: limparHtml(raw.description),
    // Vaga exclusiva/afirmativa (PcD, pessoas negras etc.), pelo título: só sinalizamos.
    // O campo `disabilities` da API quer dizer "aceita PcD", não "exclusiva", e não é usado.
    afirmativa: /afirmativa|exclusiva|\bpcd\b/i.test(base.title),
  };
}

/** Linhas cruas → vagas normalizadas, já sem descartadas e sem IDs repetidos. */
export function parseRespostaGupy(json) {
  const vistas = new Set();
  const out = [];
  for (const raw of extrairLinhas(json)) {
    const vaga = parseVagaGupy(raw);
    if (!vaga || vistas.has(vaga.id)) continue;
    vistas.add(vaga.id);
    out.push(vaga);
  }
  return out;
}
