// Caminhos e leitura de config/busca.yml (ou do exemplo versionado).

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { load as lerYaml } from 'js-yaml';

export const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');

export const CAMINHOS = {
  busca: join(RAIZ, 'config', 'busca.yml'),
  buscaExemplo: join(RAIZ, 'config', 'busca.example.yml'),
  dados: join(RAIZ, 'data'),
  cacheGupy: join(RAIZ, 'data', 'cache', 'gupy'),
  vagas: join(RAIZ, 'data', 'vagas.json'),
  pipeline: join(RAIZ, 'data', 'pipeline.md'),
  tracker: join(RAIZ, 'data', 'applications.md'),
  relatorios: join(RAIZ, 'reports'),
};

const FRENTE_OBRIGATORIA = ['nome', 'cv', 'palavras_busca', 'titulo', 'pesos', 'competencias'];

/** Valida a estrutura mínima; lança erro em pt-BR apontando o campo. */
export function validarConfig(cfg) {
  const erros = [];
  if (!cfg?.gupy?.endpoint) erros.push('gupy.endpoint');
  if (!cfg?.localizacao?.estado) erros.push('localizacao.estado');
  if (!Array.isArray(cfg?.localizacao?.cidades)) erros.push('localizacao.cidades');
  if (!cfg?.frentes || typeof cfg.frentes !== 'object') erros.push('frentes');
  for (const [id, f] of Object.entries(cfg?.frentes || {})) {
    for (const campo of FRENTE_OBRIGATORIA) if (f?.[campo] === undefined) erros.push(`frentes.${id}.${campo}`);
    const soma = Object.values(f?.pesos || {}).reduce((a, b) => a + Number(b || 0), 0);
    if (f?.pesos && soma !== 100) erros.push(`frentes.${id}.pesos (somam ${soma}, devem somar 100)`);
  }
  if (erros.length) throw new Error(`config de busca inválida, confira: ${erros.join(', ')}`);
  return cfg;
}

/** Lê config/busca.yml; sem ele, usa config/busca.example.yml. */
export function carregarConfig(caminho) {
  const alvo = caminho || (existsSync(CAMINHOS.busca) ? CAMINHOS.busca : CAMINHOS.buscaExemplo);
  const cfg = lerYaml(readFileSync(alvo, 'utf8'));
  validarConfig(cfg);
  return { cfg, origem: alvo };
}
