#!/usr/bin/env node
// Vagas coladas como texto: alertas do LinkedIn, vagas do Agrobase ou de
// qualquer site. Nenhum site é acessado: o texto vem de você (copiar e colar)
// e os links são só guardados, nunca abertos pelo sistema.
//
//   npm run colar -- arquivo.txt     (lista ou alerta colado num arquivo)
//   painel → botão "Colar vaga"
//
// O resultado entra no mesmo fluxo da Gupy: filtros → nota → pipeline/tracker.

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { normalizar } from './texto.mjs';
import { UF_POR_ESTADO } from './filtros.mjs';
import { carregarConfig, CAMINHOS } from './config.mjs';
import { carregarCvs, dataLocal, registrarVagas, gravarRelatorioDoDia } from './varredura.mjs';
import { isMainModule } from '../lib/is-main-module.mjs';

const NOMES_ESTADOS = ['Acre', 'Alagoas', 'Amapá', 'Amazonas', 'Bahia', 'Ceará', 'Distrito Federal', 'Espírito Santo', 'Goiás',
  'Maranhão', 'Mato Grosso', 'Mato Grosso do Sul', 'Minas Gerais', 'Pará', 'Paraíba', 'Paraná', 'Pernambuco', 'Piauí',
  'Rio de Janeiro', 'Rio Grande do Norte', 'Rio Grande do Sul', 'Rondônia', 'Roraima', 'Santa Catarina', 'São Paulo',
  'Sergipe', 'Tocantins'];
const ESTADO_POR_UF = Object.fromEntries(NOMES_ESTADOS.map((nome) => [UF_POR_ESTADO[normalizar(nome)], nome]));
const LIMITE_DESCRICAO = 40_000;

/** Só http(s); LinkedIn vira o link canônico, sem os parâmetros de rastreio do e-mail. */
export function limparUrl(bruta) {
  const texto = String(bruta || '').trim();
  if (!texto) return '';
  let u;
  try { u = new URL(texto); } catch { return ''; }
  if (!/^https?:$/.test(u.protocol)) return '';
  const li = idLinkedin(u.href);
  if (li) return `https://www.linkedin.com/jobs/view/${li}/`;
  return u.href;
}

export function idLinkedin(url) {
  const m = String(url).match(/linkedin\.com\/(?:comm\/)?jobs\/view\/(?:[^/?#]*-)?(\d{6,})/i)
    || String(url).match(/linkedin\.com\/.*[?&]currentJobId=(\d{6,})/i);
  return m ? m[1] : null;
}

/** Nome do site, para o painel ("Abrir vaga no LinkedIn"). */
export function siteDaUrl(url) {
  if (!url) return null;
  const host = new URL(url).hostname.replace(/^www\./, '');
  if (/(^|\.)linkedin\.com$/.test(host)) return 'LinkedIn';
  if (/(^|\.)agrobase\.com\.br$/.test(host)) return 'Agrobase';
  if (/(^|\.)gupy\.io$/.test(host)) return 'Gupy';
  if (/(^|\.)indeed\.com/.test(host)) return 'Indeed';
  return host;
}

function idDaVaga({ url, titulo, empresa }) {
  const li = url && idLinkedin(url);
  if (li) return `linkedin-${li}`;
  const agro = url && url.match(/agrobase\.com\.br\/(?:oportunidades\/\d{4}\/\d{2}|vaga)\/([a-z0-9-]+)/i);
  if (agro) return `agrobase-${agro[1].toLowerCase()}`;
  const base = url || `${normalizar(titulo)}|${normalizar(empresa)}`;
  return createHash('sha1').update(base).digest('hex').slice(0, 12);
}

/**
 * Lê "Pelotas, RS (Híbrido)", "Porto Alegre, Rio Grande do Sul, Brasil (Remoto)",
 * "Pelotas/RS", "Remoto". O modelo também é procurado no título e no texto.
 */
export function lerLocal(local, contexto = '') {
  const bruto = String(local || '').trim();
  const n = normalizar(`${bruto} ${contexto}`);
  let modelo = 'presencial';
  let modeloInformado = false;
  if (/\b(remoto|remota|home office|100% remoto|remote|trabalho remoto)\b/.test(normalizar(bruto))) { modelo = 'remoto'; modeloInformado = true; }
  else if (/\b(hibrido|hybrid)\b/.test(normalizar(bruto))) { modelo = 'híbrido'; modeloInformado = true; }
  else if (/\b(presencial|on-site|on site)\b/.test(normalizar(bruto))) { modeloInformado = true; }
  else if (/\b(vaga remota|100% remoto|trabalho remoto|home office|modelo remoto|regime remoto)\b/.test(n)) { modelo = 'remoto'; modeloInformado = true; }
  else if (/\b(modelo hibrido|regime hibrido|trabalho hibrido)\b/.test(n)) { modelo = 'híbrido'; modeloInformado = true; }

  const semModelo = bruto.replace(/\((remoto|remota|híbrido|hibrido|presencial|remote|hybrid|on-site)\)/gi, '')
    .replace(/\b(remoto|remota|home office|remote)\b/gi, '').trim();
  const partes = semModelo.split(/\s*[,/–-]\s*|\s+e regi[aã]o\b/i).map((p) => p.trim()).filter(Boolean)
    .filter((p) => !/^(brasil|brazil)$/i.test(p));
  let cidade = partes[0] || '';
  let estado = '';
  for (const p of partes.slice(1)) {
    const uf = p.toUpperCase();
    if (ESTADO_POR_UF[uf]) { estado = ESTADO_POR_UF[uf]; break; }
    if (UF_POR_ESTADO[normalizar(p)]) { estado = ESTADO_POR_UF[UF_POR_ESTADO[normalizar(p)]]; break; }
  }
  // "RS" ou "Rio Grande do Sul" sozinho não é cidade.
  if (ESTADO_POR_UF[cidade.toUpperCase()] || UF_POR_ESTADO[normalizar(cidade)]) {
    estado = estado || ESTADO_POR_UF[cidade.toUpperCase()] || ESTADO_POR_UF[UF_POR_ESTADO[normalizar(cidade)]];
    cidade = '';
  }
  return { modelo, modeloInformado, cidade, estado };
}

/** Uma vaga colada → formato normalizado (o mesmo de br/gupy/parser.mjs). */
export function vagaColada({ titulo, empresa, local, url, texto } = {}, hoje = dataLocal()) {
  const t = String(titulo || '').replace(/\s+/g, ' ').trim();
  if (!t) throw new Error('informe o título da vaga');
  const link = limparUrl(url);
  const descricao = String(texto || '').trim().slice(0, LIMITE_DESCRICAO);
  const emp = String(empresa || '').replace(/\s+/g, ' ').trim() || 'Empresa não informada';
  const loc = lerLocal(local, `${t}\n${descricao.slice(0, 3000)}`);
  return {
    fonte: 'colado',
    id: idDaVaga({ url: link, titulo: t, empresa: emp }),
    titulo: t,
    empresa: emp,
    url: link,
    site: siteDaUrl(link) || 'colada',
    cidade: loc.cidade,
    estado: loc.estado,
    modelo: loc.modelo,
    modeloInformado: loc.modeloInformado,
    tipo: null,
    publicadaEm: hoje,
    prazo: null,
    descricao,
    semDescricao: descricao.length < 80,
    afirmativa: /afirmativa|exclusiva|\bpcd\b/i.test(t),
    frentesBusca: [],
  };
}

// ── Lista / alerta colado ───────────────────────────────────────────────────

const RE_URL = /https?:\/\/[^\s<>"')\]]+/g;
const RUIDO = [
  /^(ver vaga|view job|ver todas as vagas|see all jobs|candidatura simplificada|easy apply|candidate-se|candidatar-se|apply)\b/,
  /^(promovida|promoted|novo|nova|new|em destaque|featured|patrocinad[ao])$/,
  /^\d+\s+(candidatos?|candidaturas?|applicants?)\b/,
  /^(ha|há)\s+\d+|^\d+\s+(dias?|horas?|semanas?|minutos?)\s+atras|ago$/,
  /^(recrutando ativamente|actively recruiting|seja um dos primeiros|be an early applicant)/,
  /conex(ao|oes)|connections?\b|ex-alunos?|alumni|trabalham? aqui|work here/,
  /^(sua notificacao|seu alerta|your job alert|alerta de vaga|novas vagas|new jobs|vagas que correspondem|jobs matching)/,
  /^(cancelar inscricao|unsubscribe|gerenciar alertas|manage alerts|linkedin corporation|©)/,
  /^[-–=_•·*\s]+$/,
];
const ehRuido = (linha) => RUIDO.some((re) => re.test(normalizar(linha)));

/** Linhas "Título | Empresa | Local | link" (formato livre que você mesmo pode digitar). */
function listaComBarras(linhas) {
  const out = [];
  for (const l of linhas) {
    const partes = l.split('|').map((p) => p.trim());
    if (partes.length < 2 || !partes[0]) continue;
    const url = partes.find((p) => /^https?:\/\//.test(p)) || '';
    const resto = partes.filter((p) => p !== url);
    out.push({ titulo: resto[0], empresa: resto[1] || '', local: resto[2] || '', url });
  }
  return out;
}

/** Bloco de linhas de uma vaga → título, empresa e local ("Empresa · Local" também vale). */
function vagaDoBloco(linhas) {
  const uteis = linhas.map((l) => l.replace(RE_URL, '').replace(/[:\s]+$/, '').trim()).filter((l) => l && !ehRuido(l));
  if (!uteis.length) return null;
  const ultimas = uteis.slice(-3);
  const expandidas = ultimas.flatMap((l) => l.split(/\s+[·•]\s+/));
  const [titulo, empresa = '', local = ''] = expandidas.length > 3 ? expandidas.slice(-3) : expandidas;
  return { titulo, empresa, local };
}

/**
 * Lê um alerta ou uma lista colada. Três formatos, nesta ordem:
 *  1. linhas "Título | Empresa | Local | link";
 *  2. texto com links de vaga (e-mail de alerta copiado com os links): cada link
 *     fecha uma vaga, e as linhas antes dele dão título, empresa e local;
 *  3. sem links: blocos separados por linha em branco.
 */
export function lerListaColada(texto) {
  const linhas = String(texto || '').split(/\r?\n/).map((l) => l.trim());
  const comBarras = listaComBarras(linhas.filter((l) => (l.match(/\|/g) || []).length >= 2));
  if (comBarras.length) return comBarras;

  const ehLinkDeVaga = (u) => idLinkedin(u) || /agrobase\.com\.br\/(oportunidades\/\d{4}|vaga\/)|\/(vaga|vagas|job|jobs)\//i.test(u);
  const temLinks = linhas.some((l) => (l.match(RE_URL) || []).some(ehLinkDeVaga));
  const vagas = [];
  if (temLinks) {
    let bloco = [];
    for (const l of linhas) {
      const url = (l.match(RE_URL) || []).find(ehLinkDeVaga);
      if (!url) { if (l) bloco.push(l); continue; }
      bloco.push(l);
      const v = vagaDoBloco(bloco);
      if (v) vagas.push({ ...v, url });
      bloco = [];
    }
  } else {
    let bloco = [];
    for (const l of [...linhas, '']) {
      if (l) { bloco.push(l); continue; }
      const uteis = bloco.filter((x) => !ehRuido(x));
      if (uteis.length >= 2 && uteis.length <= 6) {
        const expandidas = uteis.slice(0, 3).flatMap((x) => x.split(/\s+[·•]\s+/));
        const [titulo, empresa = '', local = ''] = expandidas;
        vagas.push({ titulo, empresa, local, url: '' });
      }
      bloco = [];
    }
  }
  // Mesmo link repetido no e-mail (título e botão) vira uma vaga só.
  const vistos = new Set();
  return vagas.filter((v) => {
    const k = limparUrl(v.url) || normalizar(`${v.titulo}|${v.empresa}`);
    if (vistos.has(k)) return false;
    vistos.add(k);
    return true;
  });
}

/** Reavalia uma vaga colada já vista quando chega o texto completo dela. */
export function substituirColada(vaga, atual) {
  if (vaga.fonte !== 'colado' || atual.status !== 'avaliada') return false;
  return vaga.descricao.length > (atual.vaga?.descricao?.length || 0) + 100;
}

/** Registra vagas coladas (já normalizadas) e atualiza o relatório do dia. */
export function registrarColadas({ vagas, cfg, cvs, caminhos = CAMINHOS, hoje = dataLocal() }) {
  const reg = registrarVagas({ vagas, cfg, cvs, caminhos, hoje, substituir: substituirColada });
  gravarRelatorioDoDia({
    cfg, caminhos, hoje,
    execucao: {
      fonte: 'colagem', encontradas: vagas.length, novas: reg.novas, descartadas: reg.descartadas,
      requisicoes: 0, doCache: 0, erros: [], config: 'vagas coladas',
    },
  });
  return reg;
}

if (isMainModule(import.meta.url)) {
  const arq = process.argv[2];
  if (!arq) {
    console.error('Uso: npm run colar -- <arquivo.txt>   (alerta do LinkedIn, lista de vagas etc.)');
    process.exit(1);
  }
  const { cfg } = carregarConfig();
  const cvs = carregarCvs(cfg);
  const hoje = dataLocal();
  const lidas = lerListaColada(readFileSync(arq, 'utf8'));
  if (!lidas.length) {
    console.error('✗ Nenhuma vaga reconhecida. Use uma vaga por linha: Título | Empresa | Local | link');
    process.exit(1);
  }
  const reg = registrarColadas({ vagas: lidas.map((v) => vagaColada(v, hoje)), cfg, cvs, hoje });
  console.log(`✓ ${lidas.length} vagas lidas · ${reg.avaliadas.length} avaliadas · ${reg.atualizadas.length} reavaliadas · ${reg.descartadas.length} descartadas · ${reg.repetidas.length} já vistas · ${reg.noTracker} no tracker`);
  for (const { vaga, aval } of [...reg.avaliadas, ...reg.atualizadas]) console.log(`  ${aval.nota}% ${vaga.titulo} · ${vaga.empresa}${vaga.semDescricao ? ' (sem descrição: cole o texto completo no painel para a nota final)' : ''}`);
  for (const { motivo, vaga } of reg.descartadas) console.log(`  ✗ ${vaga.titulo} · ${vaga.empresa}: ${motivo}`);
}
