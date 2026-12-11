// Cliente da Gupy no PC: a busca de busca.mjs com cache em arquivo (data/cache/gupy).

import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { buscarGupyCom, montarConsultas } from './busca.mjs';

export { montarUrl, montarConsultas } from './busca.mjs';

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

/** Cache em arquivo: um JSON por URL (nome = sha1 da URL). */
export function cacheEmArquivo(dir) {
  return {
    ler: (url, ttlMs, agora) => lerCache(dir, url, ttlMs, agora),
    gravar: (url, json, agora) => gravarCache(dir, url, json, agora),
  };
}

/** @returns {Promise<{ vagas: any[], requisicoes: number, doCache: number, erros: string[] }>} */
export function buscarGupy({ cfg, consultas = montarConsultas(cfg), dirCache, ...resto }) {
  return buscarGupyCom({ cfg, consultas, cache: dirCache ? cacheEmArquivo(dirCache) : null, ...resto });
}
