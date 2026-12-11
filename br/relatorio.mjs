// Gera reports/AAAA-MM-DD.md: resumo da varredura, ordenado pela nota.

import { celula, localTexto } from './tracker.mjs';

/**
 * @param {{
 *   data: string,
 *   itens: {vaga: any, aval: any}[],     // avaliadas hoje
 *   execucao: { requisicoes: number, doCache: number, encontradas: number, novas: number,
 *               descartadas: {motivo: string, vaga: any}[], erros: string[], config: string },
 *   destaque: number, detalheMinimo: number
 * }} p
 */
const linkMd = (texto, url) => (url ? `[${texto}](${url})` : texto);

export function gerarRelatorio({ data, itens, execucao, destaque, detalheMinimo }) {
  const ord = [...itens].sort((a, b) => b.aval.nota - a.aval.nota || a.vaga.titulo.localeCompare(b.vaga.titulo));
  const top = ord.filter((i) => i.aval.destaque);
  const porFrente = {};
  for (const { aval } of ord) porFrente[aval.frenteNome] = (porFrente[aval.frenteNome] || 0) + 1;
  const porMotivo = {};
  for (const d of execucao.descartadas) {
    const cat = d.motivo.split(':')[0];
    porMotivo[cat] = (porMotivo[cat] || 0) + 1;
  }
  const descTxt = Object.entries(porMotivo).map(([c, n]) => `${n} por ${c}`).join(', ') || 'nenhuma descartada';

  const L = [];
  L.push(`# Varredura de vagas: ${data}`, '');
  L.push('> Nota por regras (0 a 100%), calculada contra o CV base de cada frente. Quem decide e aplica é você: nada é enviado automaticamente.', '');
  L.push('## Resumo', '');
  L.push(`- Avaliadas hoje: **${ord.length}** · em destaque (≥ ${destaque}%): **${top.length}**`);
  if (Object.keys(porFrente).length) L.push(`- Por frente: ${Object.entries(porFrente).map(([f, n]) => `${f} (${n})`).join(' · ')}`);
  L.push(`- Última execução: ${execucao.encontradas} vagas encontradas, ${execucao.novas} novas; descartadas: ${descTxt}`);
  if (execucao.fonte === 'colagem') L.push('- Origem da última execução: vagas coladas por você (nenhum site foi acessado)');
  else L.push(`- Requisições à Gupy: ${execucao.requisicoes} (mais ${execucao.doCache} respostas do cache) · config: \`${execucao.config}\``);
  if (execucao.erros.length) {
    L.push('', '### ⚠️ Falhas na busca', '');
    for (const e of execucao.erros) L.push(`- ${e}`);
  }

  L.push('', `## ⭐ Destaques (≥ ${destaque}%)`, '');
  if (!top.length) L.push('_Nenhuma vaga em destaque hoje._');
  for (const { vaga, aval } of top) {
    L.push(`- **${aval.nota}%** ${linkMd(vaga.titulo, vaga.url)} · ${vaga.empresa} · ${localTexto(vaga)} · ${aval.frenteNome} · CV base: \`${aval.cv}\``);
  }

  L.push('', '## Todas as vagas avaliadas', '');
  if (!ord.length) {
    L.push('_Nenhuma vaga nova hoje._');
  } else {
    L.push('| Nota | Vaga | Empresa | Local | Frente | Recomendação |', '|---:|---|---|---|---|---|');
    for (const { vaga, aval } of ord) {
      const marca = aval.destaque ? '⭐ ' : '';
      const extras = aval.marcacoes.length ? ` (${aval.marcacoes.join('; ')})` : '';
      L.push(`| ${marca}${aval.nota}% | ${linkMd(celula(vaga.titulo), vaga.url)} | ${celula(vaga.empresa)} | ${celula(localTexto(vaga))} | ${aval.frente} | ${celula(aval.recomendacao + extras)} |`);
    }
  }

  const detalhe = ord.filter((i) => i.aval.nota >= detalheMinimo);
  if (detalhe.length) {
    L.push('', `## Detalhes (≥ ${detalheMinimo}%)`);
    for (const { vaga, aval } of detalhe) {
      const c = aval.componentes;
      L.push('', `### ${aval.nota}% · ${vaga.titulo} · ${vaga.empresa}`, '');
      L.push(`- **Vale aplicar?** ${aval.recomendacao}${aval.destaque ? ' ⭐' : ''}`);
      L.push(`- **Frente:** ${aval.frenteNome} · **CV base:** \`${aval.cv}\` · **Local:** ${localTexto(vaga)}${vaga.publicadaEm ? ` · **Publicada:** ${vaga.publicadaEm}` : ''}${vaga.prazo ? ` · **Prazo:** ${vaga.prazo}` : ''}`);
      L.push(`- **Composição:** CV ${c.cv} + título ${c.titulo} + nível ${c.nivel} + local ${c.local}${c.penalidade ? ` ${c.penalidade} (alertas)` : ''}`);
      L.push(`- **Motivos:** ${aval.motivos.join('; ')}`);
      if (aval.alertas.length) L.push(`- **Alertas:** ${aval.alertas.join('; ')}`);
      if (aval.marcacoes.length) L.push(`- **Marcações:** ${aval.marcacoes.join('; ')}`);
      L.push(`- **O que falta para ficar mais competitivo:** ${aval.faltas.length ? aval.faltas.join('; ') : 'nada do vocabulário da frente; confira a descrição completa'}`);
      L.push(`- **Link:** ${vaga.url || '(colada sem link)'}`);
    }
  }
  return L.join('\n') + '\n';
}
