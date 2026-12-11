// Filtros eliminatórios + nota + deduplicação sobre um "store" em memória
// ({ versao, vagas: { 'fonte:id': entrada } }). Sem dependência de Node:
// o PC grava o store em data/vagas.json; o app do celular, no telefone.

import { filtroAnuncioTeste, filtroIdade, filtroSenioridade, filtroLocalizacao } from './filtros.mjs';
import { avaliarVaga } from './nota.mjs';

/** Chave de deduplicação: fonte + ID da vaga na fonte. */
export const chaveVaga = (vaga) => `${vaga.fonte}:${vaga.id}`;

/**
 * Filtros eliminatórios, nesta ordem. Devolve o motivo do descarte ou null.
 * O motivo começa pela categoria (teste, idade, senioridade, localização).
 */
export function motivoDescarte(vaga, cfg, hoje) {
  const t = filtroAnuncioTeste(vaga, cfg);
  if (t.descartar) return `teste: ${t.motivo}`;
  const i = filtroIdade(vaga, cfg, hoje);
  if (i.descartar) return `idade: ${i.motivo}`;
  const s = filtroSenioridade(vaga.titulo, cfg);
  if (s.descartar) return `senioridade: ${s.termo}`;
  const l = filtroLocalizacao(vaga, cfg);
  if (!l.aceita) return `localização: ${l.motivo}`;
  return null;
}

/**
 * Registra vagas no store (altera o objeto). `substituir(vaga, entradaAtual)`
 * permite reavaliar uma vaga já vista (ex.: colada de novo com o texto completo).
 */
export function registrarNoStore(store, vagas, { cfg, cvs, hoje, substituir = () => false }) {
  const repetidas = [];
  const paraAvaliar = [];
  const vistas = new Set();
  for (const vaga of vagas) {
    const chave = chaveVaga(vaga);
    if (vistas.has(chave)) continue;
    vistas.add(chave);
    const atual = store.vagas[chave];
    if (!atual) paraAvaliar.push({ vaga, nova: true });
    else if (substituir(vaga, atual)) paraAvaliar.push({ vaga, nova: false });
    else repetidas.push({ chave, vaga, entrada: atual });
  }
  const avaliadas = [];
  const atualizadas = [];
  const descartadas = [];
  for (const { vaga, nova } of paraAvaliar) {
    const chave = chaveVaga(vaga);
    const motivo = motivoDescarte(vaga, cfg, hoje);
    if (motivo) {
      store.vagas[chave] = { status: 'descartada', motivo, vistaEm: hoje, titulo: vaga.titulo, empresa: vaga.empresa };
      descartadas.push({ motivo, vaga });
      continue;
    }
    const aval = avaliarVaga(vaga, cfg, cvs);
    store.vagas[chave] = { status: 'avaliada', vistaEm: hoje, vaga, aval };
    (nova ? avaliadas : atualizadas).push({ vaga, aval });
  }
  avaliadas.sort((a, b) => b.aval.nota - a.aval.nota);
  return { novas: paraAvaliar.filter((x) => x.nova).length, avaliadas, atualizadas, descartadas, repetidas };
}
