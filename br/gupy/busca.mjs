// Busca na API pública (não oficial) do portal Gupy.
//
//   GET https://portal.gupy.io/api/job-search/jobs
//     ?jobName=<palavra>&city=<cidade>|&workplaceType=remote
//     &limit=<até 100>&offset=<n>
//
// Endpoint e parâmetros conferidos com chamadas reais em 2026-12-11.
// Boas maneiras: poucas requisições, pausa entre elas, user-agent
// identificável, cache local, sem login. `pagination.total` da API não é o
// total de resultados, então o fim da lista é uma página incompleta.

// Sem dependência de Node: usado no PC (cliente.mjs, cache em arquivo) e no app.

import { parseRespostaGupy } from './parser.mjs';

/** Prazo da requisição sem AbortSignal.timeout (não existe no React Native). */
function sinalComPrazo(ms) {
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') return AbortSignal.timeout(ms);
  const ctrl = new AbortController();
  setTimeout(() => ctrl.abort(), ms);
  return ctrl.signal;
}

const HOST_PERMITIDO = 'portal.gupy.io';

export function montarUrl(endpoint, { palavra, cidade, remoto, offset = 0, limite = 100 }) {
  const url = new URL(endpoint);
  if (url.protocol !== 'https:' || url.hostname !== HOST_PERMITIDO) {
    throw new Error(`gupy: endpoint não permitido (${endpoint}); use https://${HOST_PERMITIDO}`);
  }
  url.searchParams.set('jobName', palavra);
  if (cidade) url.searchParams.set('city', cidade);
  if (remoto) url.searchParams.set('workplaceType', 'remote');
  url.searchParams.set('limit', String(limite));
  url.searchParams.set('offset', String(offset));
  return url.toString();
}

/** Monta a lista de consultas: cada palavra de cada frente × (cada cidade, remoto). */
export function montarConsultas(cfg) {
  const consultas = [];
  for (const [frente, f] of Object.entries(cfg.frentes)) {
    for (const palavra of f.palavras_busca || []) {
      for (const cidade of cfg.localizacao.cidades) consultas.push({ frente, palavra, cidade });
      if (cfg.localizacao.remoto) consultas.push({ frente, palavra, remoto: true });
    }
  }
  return consultas;
}

const esperarPadrao = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Executa as consultas e devolve as vagas deduplicadas por ID.
 *
 * Dependências injetáveis: cache ({ ler(url, ttlMs, agora), gravar(url, json, agora) },
 * arquivo no PC, armazenamento do app no celular), fetchFn, esperar, agora, log.
 *
 * @returns {Promise<{ vagas: any[], requisicoes: number, doCache: number, erros: string[] }>}
 */
export async function buscarGupyCom({
  cfg,
  consultas = montarConsultas(cfg),
  cache = null,
  fetchFn = globalThis.fetch,
  esperar = esperarPadrao,
  agora = Date.now,
  log = () => {},
}) {
  const g = cfg.gupy;
  const limite = Math.min(Number(g.por_pagina) || 100, 100);
  const maxPaginas = Math.max(1, Number(g.max_paginas) || 1);
  const ttlMs = (Number(g.cache_horas) || 0) * 3_600_000;
  const pausa = Number(g.pausa_ms) || 1500;

  const porId = new Map();
  const erros = [];
  let requisicoes = 0;
  let doCache = 0;

  async function baixar(url) {
    for (let tentativa = 1; tentativa <= 2; tentativa++) {
      if (requisicoes > 0) await esperar(pausa);
      requisicoes++;
      const resp = await fetchFn(url, {
        headers: { 'User-Agent': g.user_agent, Accept: 'application/json' },
        redirect: 'error',
        signal: sinalComPrazo(Number(g.timeout_ms) || 20000),
      });
      if (resp.ok) return resp.json();
      // 429 ou erro do servidor: espera mais e tenta uma única vez de novo.
      if (tentativa === 1 && (resp.status === 429 || resp.status >= 500)) {
        log(`  Gupy respondeu ${resp.status}; aguardando antes de tentar de novo...`);
        await esperar(pausa * 5);
        continue;
      }
      throw new Error(`HTTP ${resp.status}`);
    }
    throw new Error('sem resposta');
  }

  for (const c of consultas) {
    const rotulo = `"${c.palavra}" (${c.remoto ? 'remoto' : c.cidade})`;
    for (let pagina = 0; pagina < maxPaginas; pagina++) {
      const url = montarUrl(g.endpoint, { ...c, offset: pagina * limite, limite });
      let json = cache && ttlMs > 0 ? await cache.ler(url, ttlMs, agora()) : null;
      try {
        if (json) {
          doCache++;
        } else {
          json = await baixar(url);
          if (cache && ttlMs > 0) await cache.gravar(url, json, agora());
        }
        const linhas = Array.isArray(json?.data) ? json.data.length : 0;
        for (const vaga of parseRespostaGupy(json)) {
          const existente = porId.get(vaga.id);
          if (existente) {
            if (!existente.frentesBusca.includes(c.frente)) existente.frentesBusca.push(c.frente);
          } else {
            porId.set(vaga.id, { ...vaga, frentesBusca: [c.frente] });
          }
        }
        if (linhas < limite) break; // página incompleta = fim da lista
      } catch (err) {
        erros.push(`${rotulo}, página ${pagina + 1}: ${err.message}`);
        log(`  ⚠️  falha em ${rotulo}: ${err.message}`);
        break;
      }
    }
  }

  return { vagas: [...porId.values()], requisicoes, doCache, erros };
}
