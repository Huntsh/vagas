#!/usr/bin/env node
// npm run varredura: busca → filtros → nota → pipeline/tracker → relatório.
//
// Nunca envia candidatura nem e-mail. Só lê vagas públicas e escreve arquivos
// locais (data/ e reports/, ambos fora do git).

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { carregarConfig, CAMINHOS, RAIZ } from './config.mjs';
import { FONTES } from './fontes/index.mjs';
import { registrarNoStore, motivoDescarte } from './registro.mjs';
import { dataLocal } from './datas.mjs';
import {
  lerStore, gravarStore, chaveVaga, linhaPipeline, anexarPipeline, anexarTracker,
} from './tracker.mjs';
import { gerarRelatorio } from './relatorio.mjs';
import { isMainModule } from '../lib/is-main-module.mjs';

export { dataLocal, motivoDescarte };

/** Lê os CVs base citados pelas frentes. Falta de arquivo vira erro com instrução. */
export function carregarCvs(cfg, raiz = RAIZ) {
  const cvs = {};
  for (const f of Object.values(cfg.frentes)) {
    if (cvs[f.cv] !== undefined) continue;
    const arq = join(raiz, f.cv);
    if (!existsSync(arq)) {
      const exemplo = f.cv.replace(/\.md$/, '.example.md');
      throw new Error(`CV base ${f.cv} não encontrado. Copie ${exemplo} para ${f.cv} e preencha com os seus dados.`);
    }
    cvs[f.cv] = readFileSync(arq, 'utf8');
  }
  return cvs;
}

/**
 * Executa uma varredura completa. Tudo injetável para o teste de ponta a ponta.
 */
export async function executarVarredura({
  cfg, origemConfig = 'config', cvs, fontes = FONTES, caminhos = CAMINHOS, hoje = dataLocal(), log = console.log,
}) {
  const execucao = { requisicoes: 0, doCache: 0, encontradas: 0, novas: 0, descartadas: [], erros: [], config: origemConfig };
  let todas = [];
  for (const [id, fonte] of Object.entries(fontes)) {
    log(`🔎 Buscando na ${fonte.nome}...`);
    const r = await fonte.buscar({ cfg, dirCache: caminhos.cacheGupy, log });
    execucao.requisicoes += r.requisicoes;
    execucao.doCache += r.doCache;
    execucao.erros.push(...r.erros.map((e) => `${fonte.nome}: ${e}`));
    todas = todas.concat(r.vagas);
    log(`   ${r.vagas.length} vagas (${r.requisicoes} requisições, ${r.doCache} do cache) [${id}]`);
  }
  execucao.encontradas = todas.length;

  const reg = registrarVagas({ vagas: todas, cfg, cvs, caminhos, hoje });
  execucao.novas = reg.novas;
  execucao.descartadas = reg.descartadas;
  const { arqRelatorio, itensHoje } = gravarRelatorioDoDia({ cfg, caminhos, hoje, execucao });
  return { execucao, avaliadasAgora: reg.avaliadas, noTracker: reg.noTracker, arqRelatorio, itensHoje };
}

/**
 * Filtra, avalia e registra vagas (de qualquer fonte) em vagas.json, pipeline e tracker.
 * `substituir(vaga, entradaAtual)` permite reavaliar uma vaga já vista (ex.: um
 * alerta colado sem descrição que depois recebe o texto completo).
 */
export function registrarVagas({ vagas, cfg, cvs, caminhos = CAMINHOS, hoje = dataLocal(), substituir = () => false }) {
  const store = lerStore(caminhos.vagas);
  const r = registrarNoStore(store, vagas, { cfg, cvs, hoje, substituir });
  const { avaliadas, atualizadas } = r;
  anexarPipeline(caminhos.pipeline, avaliadas.map(({ vaga, aval }) => linhaPipeline(vaga, aval)), hoje);
  const minima = Number(cfg.nota?.tracker_minima ?? 60);
  const noTracker = anexarTracker(caminhos.tracker, [...avaliadas, ...atualizadas].filter((i) => i.aval.nota >= minima), hoje);
  gravarStore(caminhos.vagas, store);
  return { ...r, noTracker };
}

/** O relatório do dia junta todas as vagas avaliadas hoje, de qualquer fonte. */
export function gravarRelatorioDoDia({ cfg, caminhos = CAMINHOS, hoje = dataLocal(), execucao }) {
  const store = lerStore(caminhos.vagas);
  const itensHoje = Object.values(store.vagas)
    .filter((e) => e.status === 'avaliada' && e.vistaEm === hoje)
    .map(({ vaga, aval }) => ({ vaga, aval }));
  const destaque = Number(cfg.nota?.destaque ?? 80);
  const minima = Number(cfg.nota?.tracker_minima ?? 60);
  const md = gerarRelatorio({ data: hoje, itens: itensHoje, execucao, destaque, detalheMinimo: minima });
  mkdirSync(caminhos.relatorios, { recursive: true });
  const arqRelatorio = join(caminhos.relatorios, `${hoje}.md`);
  writeFileSync(arqRelatorio, md);
  return { arqRelatorio, itensHoje };
}

async function main() {
  const { cfg, origem } = carregarConfig();
  const cvs = carregarCvs(cfg);
  const origemRel = origem.slice(RAIZ.length + 1).replace(/\\/g, '/');
  const r = await executarVarredura({ cfg, cvs, origemConfig: origemRel });
  const e = r.execucao;
  const destaque = Number(cfg.nota?.destaque ?? 80);
  console.log('');
  console.log(`✓ ${e.novas} vagas novas · ${r.avaliadasAgora.length} avaliadas · ${e.descartadas.length} descartadas pelos filtros · ${r.noTracker} no tracker`);
  for (const { vaga, aval } of r.avaliadasAgora.filter((i) => i.aval.nota >= destaque).slice(0, 10)) {
    console.log(`  ⭐ ${aval.nota}% ${vaga.titulo} · ${vaga.empresa} (${aval.frente})`);
  }
  if (e.erros.length) console.log(`⚠️  ${e.erros.length} falha(s) na busca; veja o relatório.`);
  console.log(`📄 Relatório: ${r.arqRelatorio.slice(RAIZ.length + 1).replace(/\\/g, '/')}`);
}

if (isMainModule(import.meta.url)) {
  main().catch((err) => {
    console.error(`✗ ${err.message}`);
    process.exit(1);
  });
}
