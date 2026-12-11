#!/usr/bin/env node
// Vagas coladas como texto: alertas do LinkedIn, vagas do Agrobase ou de
// qualquer site. Nenhum site é acessado: o texto vem de você (copiar e colar)
// e os links são só guardados, nunca abertos pelo sistema.
//
//   npm run colar -- arquivo.txt     (lista ou alerta colado num arquivo)
//   painel → botão "Colar vaga"
//
// O resultado entra no mesmo fluxo da Gupy: filtros → nota → pipeline/tracker.

import { readFileSync } from 'node:fs';
import { carregarConfig, CAMINHOS } from './config.mjs';
import { carregarCvs, registrarVagas, gravarRelatorioDoDia } from './varredura.mjs';
import { dataLocal } from './datas.mjs';
import { vagaColada, lerListaColada, substituirColada } from './colado-texto.mjs';
import { isMainModule } from '../lib/is-main-module.mjs';

export * from './colado-texto.mjs';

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
