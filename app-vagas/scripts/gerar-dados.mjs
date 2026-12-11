#!/usr/bin/env node
// Gera src/dados-pessoais.json (FORA do git) com os seus dados para embutir no app:
// configuração da busca, CVs base, vagas e status já salvos no PC.
// Roda sozinho antes de "npm start" e do build. O APK fica com os seus dados,
// por isso é gerado só localmente e é para uso pessoal.

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { carregarConfig, CAMINHOS, RAIZ } from '../../br/config.mjs';
import { lerStore, parseTracker } from '../../br/tracker.mjs';

const dirSrc = resolve(dirname(fileURLToPath(import.meta.url)), '../src');

// --publico: versão para qualquer pessoa (vai para o git e para o build na nuvem).
// Config de exemplo, nenhum CV, nenhuma vaga: cada pessoa configura o seu no app.
if (process.argv.includes('--publico')) {
  const { cfg } = carregarConfig(CAMINHOS.buscaExemplo);
  delete cfg.gupy.perfil_url;
  cfg.gupy.user_agent = 'vagas-app/1.0 (busca de vagas; uso nao comercial; +https://github.com/santifer/career-ops)';
  writeFileSync(join(dirSrc, 'dados-publicos.json'), `${JSON.stringify({ publico: true, geradoEm: 'publico-v1', cfg, cvs: {}, store: { versao: 1, vagas: {} }, status: {} }, null, 1)}\n`);
  console.log('✓ src/dados-publicos.json (sem dados pessoais)');
  process.exit(0);
}

const destino = join(dirSrc, 'dados-pessoais.json');
const { cfg, origem } = carregarConfig();
const cvs = {};
for (const f of Object.values(cfg.frentes)) {
  const arq = join(RAIZ, f.cv);
  if (existsSync(arq)) cvs[f.cv] = readFileSync(arq, 'utf8');
}
const store = lerStore(CAMINHOS.vagas);
const tracker = existsSync(CAMINHOS.tracker) ? parseTracker(readFileSync(CAMINHOS.tracker, 'utf8')).linhas : [];
const dados = {
  geradoEm: new Date().toISOString(),
  origemConfig: origem.slice(RAIZ.length + 1).split('\\').join('/'),
  cfg,
  cvs,
  store,
  status: Object.fromEntries(tracker.map((l) => [l.id, l.status])),
};
writeFileSync(destino, JSON.stringify(dados));
const faltando = Object.values(cfg.frentes).map((f) => f.cv).filter((c) => !cvs[c]);
console.log(`✓ dados do app: ${Object.keys(cvs).length} CV(s), ${Object.keys(store.vagas).length} vagas, ${tracker.length} no tracker → src/dados-pessoais.json (fora do git)`);
if (faltando.length) console.log(`⚠️  CV não encontrado: ${faltando.join(', ')}`);
