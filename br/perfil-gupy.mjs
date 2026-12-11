#!/usr/bin/env node
// Gera o texto do perfil da Gupy (para colar campo por campo) a partir dos CVs base.
//   npm run perfil-gupy  →  data/perfil-gupy.md
//
// O perfil da Gupy é um só para todas as empresas, então junta os dois CVs:
// mesma experiência (empresa + cargo) vira uma entrada, com os itens de ambos.
// Nada é inventado: todo texto sai dos seus CVs.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gerarPerfilGupy, perfilEmMarkdown } from './perfil.mjs';
import { CAMINHOS, RAIZ, carregarConfig } from './config.mjs';
import { isMainModule } from '../lib/is-main-module.mjs';

export * from './perfil.mjs';

/** Lê os CVs base da config (cv-geral primeiro). */
export function lerCvsBase(cfg, raiz = RAIZ) {
  const nomes = [...new Set(Object.values(cfg.frentes).map((f) => f.cv))];
  return nomes.filter((n) => existsSync(join(raiz, n))).map((n) => readFileSync(join(raiz, n), 'utf8'));
}

if (isMainModule(import.meta.url)) {
  const { cfg } = carregarConfig();
  const cvs = lerCvsBase(cfg);
  if (!cvs.length) {
    console.error('✗ Nenhum CV base encontrado (cv-geral.md / cv-agro.md).');
    process.exit(1);
  }
  const hoje = new Date().toLocaleDateString('sv-SE');
  const perfil = gerarPerfilGupy(cvs);
  mkdirSync(CAMINHOS.dados, { recursive: true });
  const arq = join(CAMINHOS.dados, 'perfil-gupy.md');
  writeFileSync(arq, perfilEmMarkdown(perfil, hoje));
  for (const a of perfil.avisos) console.log(`⚠️  ${a}`);
  console.log('✓ Texto do perfil gerado: data/perfil-gupy.md (ou use o botão "Perfil Gupy" no painel)');
}
