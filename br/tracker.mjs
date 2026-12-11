// Armazenamento local: deduplicação (data/vagas.json), caixa de entrada
// (data/pipeline.md) e acompanhamento das candidaturas (data/applications.md).
//
// data/applications.md é a fonte da verdade dos status: a varredura só ANEXA
// linhas novas e nunca reescreve as existentes, então o que você editar à mão
// (ou via `npm run status`) é preservado.

import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync, renameSync } from 'node:fs';
import { dirname } from 'node:path';

export const STATUS = ['nova', 'avaliada', 'aplicada', 'entrevista', 'recusada'];

export const CABECALHO_TRACKER = [
  '# Candidaturas',
  '',
  `Status possíveis: ${STATUS.join(', ')}. Edite a coluna Status à mão ou use \`npm run status -- <#> <status>\`.`,
  '',
  '| # | Data | Empresa | Vaga | Frente | Nota | Status | ID | Link | Notas |',
  '|---|------|---------|------|--------|------|--------|----|------|-------|',
].join('\n');

/** Chave de deduplicação: fonte + ID da vaga na fonte. */
export function chaveVaga(vaga) {
  return `${vaga.fonte}:${vaga.id}`;
}

// ── data/vagas.json ─────────────────────────────────────────────────────────

export function lerStore(caminho) {
  if (!existsSync(caminho)) return { versao: 1, vagas: {} };
  const store = JSON.parse(readFileSync(caminho, 'utf8'));
  if (!store || typeof store.vagas !== 'object') throw new Error(`${caminho} está em formato inesperado`);
  return store;
}

/** Grava de forma atômica (arquivo temporário + rename). */
export function gravarStore(caminho, store) {
  mkdirSync(dirname(caminho), { recursive: true });
  const tmp = `${caminho}.tmp`;
  writeFileSync(tmp, JSON.stringify(store, null, 1));
  renameSync(tmp, caminho);
}

/** Vagas ainda não vistas (por fonte:ID), sem repetição dentro da própria lista. */
export function separarNovas(vagas, store) {
  const vistas = new Set(Object.keys(store.vagas));
  const novas = [];
  for (const v of vagas) {
    const chave = chaveVaga(v);
    if (vistas.has(chave)) continue;
    vistas.add(chave);
    novas.push(v);
  }
  return novas;
}

// ── Markdown ────────────────────────────────────────────────────────────────

/** Célula de tabela/linha segura: sem quebra de linha e sem "|". */
export function celula(texto) {
  return String(texto ?? '').replace(/\s+/g, ' ').replace(/\|/g, '/').trim();
}

export function localTexto(vaga) {
  if (vaga.modelo === 'remoto') return 'Remoto';
  return [vaga.modelo, vaga.cidade].filter(Boolean).join(', ');
}

// ── data/pipeline.md (formato do career-ops: lib/pipeline-md.mjs) ──────────────

export function linhaPipeline(vaga, aval) {
  const partes = [vaga.url, vaga.empresa, vaga.titulo, localTexto(vaga)].map(celula);
  if (vaga.publicadaEm) partes.push(`posted: ${vaga.publicadaEm}`);
  partes.push(`note: ${celula(`${chaveVaga(vaga)} · ${aval.frente} · ${aval.nota}%`)}`);
  return `- [x] ${partes.join(' | ')}`;
}

export function anexarPipeline(caminho, linhas, data) {
  if (!linhas.length) return;
  mkdirSync(dirname(caminho), { recursive: true });
  const novo = !existsSync(caminho);
  const topo = novo ? '# Pipeline\n\nVagas novas encontradas pela varredura (marcadas [x] = já avaliadas).\n' : '';
  appendFileSync(caminho, `${topo}\n## Varredura ${data}\n\n${linhas.join('\n')}\n`);
}

// ── data/applications.md ────────────────────────────────────────────────────

/** Lê as linhas da tabela do tracker. */
export function parseTracker(md) {
  const linhas = [];
  for (const linha of String(md).split(/\r?\n/)) {
    const m = linha.match(/^\|\s*(\d+)\s*\|/);
    if (!m) continue;
    const c = linha.split('|').slice(1, -1).map((s) => s.trim());
    linhas.push({ num: Number(c[0]), data: c[1], empresa: c[2], vaga: c[3], frente: c[4], nota: c[5], status: c[6], id: c[7], link: c[8], notas: c[9] });
  }
  return { linhas, maxNum: linhas.reduce((m, l) => Math.max(m, l.num), 0) };
}

export function linhaTracker(num, data, vaga, aval) {
  const notas = [aval.recomendacao, ...aval.marcacoes].join('; ');
  const cells = [num, data, vaga.empresa, vaga.titulo, aval.frente, `${aval.nota}%`, 'avaliada', chaveVaga(vaga), `[abrir](${vaga.url})`, notas];
  return `| ${cells.map(celula).join(' | ')} |`;
}

/**
 * Anexa ao tracker as avaliações ainda não registradas (pelo ID).
 * @param {{vaga: any, aval: any}[]} itens
 * @returns {number} quantas linhas foram anexadas
 */
export function anexarTracker(caminho, itens, data) {
  mkdirSync(dirname(caminho), { recursive: true });
  const md = existsSync(caminho) ? readFileSync(caminho, 'utf8') : '';
  const { linhas, maxNum } = parseTracker(md);
  const ids = new Set(linhas.map((l) => l.id));
  let num = maxNum;
  const novas = [];
  for (const { vaga, aval } of itens) {
    if (ids.has(chaveVaga(vaga))) continue;
    ids.add(chaveVaga(vaga));
    novas.push(linhaTracker(++num, data, vaga, aval));
  }
  if (!novas.length) return 0;
  const base = md.trim() ? md.replace(/\s*$/, '\n') : `${CABECALHO_TRACKER}\n`;
  writeFileSync(caminho, base + novas.join('\n') + '\n');
  return novas.length;
}

/**
 * Troca o status de uma linha (pelo # ou pelo ID "gupy:123") e devolve o novo markdown.
 * Só a célula Status muda; o resto da linha fica como está.
 */
export function atualizarStatus(md, alvo, status) {
  const s = String(status).trim().toLowerCase();
  if (!STATUS.includes(s)) throw new Error(`status inválido "${status}"; use um de: ${STATUS.join(', ')}`);
  const alvoTxt = String(alvo).trim();
  let achou = false;
  const saida = String(md).split(/(\r?\n)/).map((linha) => {
    if (!/^\|\s*\d+\s*\|/.test(linha)) return linha;
    const c = linha.split('|');
    // c[0] vazio, c[1] = #, c[7] = Status, c[8] = ID
    if (c[1].trim() !== alvoTxt && c[8]?.trim() !== alvoTxt) return linha;
    achou = true;
    c[7] = ` ${s} `;
    return c.join('|');
  }).join('');
  if (!achou) throw new Error(`nenhuma linha com # ou ID "${alvoTxt}" no tracker`);
  return saida;
}
