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

const destino = resolve(dirname(fileURLToPath(import.meta.url)), '../src/dados-pessoais.json');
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
