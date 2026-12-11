// Cliente da API pública (não oficial) do portal Gupy.
//
//   GET https://portal.gupy.io/api/job-search/jobs
//     ?jobName=<palavra>&city=<cidade>|&workplaceType=remote
//     &limit=<até 100>&offset=<n>
//
// Endpoint e parâmetros conferidos com chamadas reais em 2026-12-11.
// Boas maneiras: poucas requisições, pausa entre elas, user-agent
// identificável, cache local, sem login. `pagination.total` da API não é o
// total de resultados, então o fim da lista é uma página incompleta.

import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { parseRespostaGupy } from './parser.mjs';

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

function lerCache(dir, url, ttlMs, agora) {
  const arq = join(dir, `${createHash('sha1').update(url).digest('hex')}.json`);
  if (!existsSync(arq)) return null;
  try {
    const { salvoEm, json } = JSON.parse(readFileSync(arq, 'utf8'));
    return agora - salvoEm <= ttlMs ? json : null;
  } catch {
    return null;
  }
}

function gravarCache(dir, url, json, agora) {
  mkdirSync(dir, { recursive: true });
  const arq = join(dir, `${createHash('sha1').update(url).digest('hex')}.json`);
  writeFileSync(arq, JSON.stringify({ salvoEm: agora, json }));
}

const esperarPadrao = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Executa as consultas e devolve as vagas deduplicadas por ID.
 *
 * Dependências injetáveis (para teste): fetchFn, esperar, agora, log.
 *
 * @returns {Promise<{ vagas: any[], requisicoes: number, doCache: number, erros: string[] }>}
 */
export async function buscarGupy({
  cfg,
  consultas = montarConsultas(cfg),
  dirCache,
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
        signal: AbortSignal.timeout(Number(g.timeout_ms) || 20000),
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
      let json = dirCache && ttlMs > 0 ? lerCache(dirCache, url, ttlMs, agora()) : null;
      try {
        if (json) {
          doCache++;
        } else {
          json = await baixar(url);
          if (dirCache && ttlMs > 0) gravarCache(dirCache, url, json, agora());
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
