// Candidatura assistida: kit com textos prontos para copiar numa vaga.
//
// Regras:
//   - Tudo sai do CV base da vaga (cv-geral.md ou cv-agro.md). Nada é inventado.
//   - Onde só você sabe a resposta (motivação pela empresa, pretensão salarial),
//     o texto traz um [colchete] para você completar.
//   - Nada é enviado: o kit é para você revisar, colar e clicar em Candidatar-se.

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseCv, evidencias, anoFinal } from './cv.mjs';
import { normalizar, contemAlgum, termosPresentes, nomeTermo } from './texto.mjs';

const RE_MOBILIDADE = /\b(cnh|habilitacao|veiculo proprio|carro proprio|viage(m|ns)|deslocamento)\b/;

/** Grafia do termo como aparece no CV ("Jira" em vez de "jira"); senão, o nome da config. */
function grafia(cvMd, nome) {
  const escapado = nome.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = cvMd.match(new RegExp(String.raw`(?<![\p{L}\p{N}])` + escapado + String.raw`(?![\p{L}\p{N}])`, 'iu'));
  return m ? m[0] : nome;
}

function lista(itens) {
  if (itens.length <= 1) return itens.join('');
  return `${itens.slice(0, -1).join(', ')} e ${itens[itens.length - 1]}`;
}

/**
 * @param {{ vaga: any, aval: any, cvMd: string, cfg: any }} p
 * @returns {{ chave: string, titulo: string, empresa: string, url: string, cv: string, nota: number,
 *             blocos: {id: string, rotulo: string, texto: string, dica?: string}[], checklist: string[] }}
 */
export function prepararCandidatura({ vaga, aval, cvMd, cfg }) {
  const cv = parseCv(cvMd);
  const frente = cfg.frentes[aval.frente];
  const textoVaga = normalizar(`${vaga.titulo}\n${vaga.descricao}`);
  const citadas = termosPresentes(textoVaga, frente.competencias);
  const termoDe = (nome) => frente.competencias.find((t) => nomeTermo(t) === nome);
  const cvNorm = normalizar(cvMd);
  const doCv = citadas.filter((n) => contemAlgum(cvNorm, termoDe(n)));
  const g = (n) => grafia(cvMd, n);

  // Experiências que provam competências citadas, mais recentes primeiro.
  const relevantes = cv.experiencias
    .filter((e) => doCv.some((n) => contemAlgum(normalizar(e.itens.join(' ')), termoDe(n))))
    .sort((a, b) => anoFinal(b.periodo) - anoFinal(a.periodo));
  const destaqueExp = (relevantes.length ? relevantes : cv.experiencias).slice(0, 2)
    .map((e) => `${e.cargo}${e.empresa ? ` na ${e.empresa}` : ''} (${e.periodo})`);
  const andamento = cv.escolaridade.find((e) => /andamento|cursando/i.test(e));
  const tecnico = cv.escolaridade.find((e) => /t[eé]cnico/i.test(e));

  const blocos = [];
  blocos.push({
    id: 'sobre',
    rotulo: 'Fale sobre você',
    texto: [
      cv.perfil,
      destaqueExp.length ? `Experiência como ${lista(destaqueExp)}.` : '',
      tecnico ? `Formação: ${tecnico}.` : '',
      andamento ? `Atualmente cursando ${andamento.replace(/\s*\((em andamento|cursando)\)\s*/i, '')}.` : '',
    ].filter(Boolean).join(' ').replace(/\.\./g, '.'),
  });

  const ponte = doCv.length && relevantes[0]
    ? ` Tenho experiência prática com ${lista(doCv.slice(0, 5).map(g))}, principalmente como ${relevantes[0].cargo}${relevantes[0].empresa ? ` na ${relevantes[0].empresa}` : ''}.`
    : '';
  blocos.push({
    id: 'porque',
    rotulo: 'Por que você quer esta vaga?',
    texto: `Tenho interesse na vaga de ${vaga.titulo} na ${vaga.empresa} porque [complete com um motivo seu e específico sobre a empresa ou o produto].${ponte}`,
    dica: 'Troque o trecho entre colchetes por algo verdadeiro e específico. Respostas genéricas pesam contra.',
  });

  const semProva = [];
  for (const nome of citadas) {
    const termo = termoDe(nome);
    const provas = evidencias(cv, (t) => contemAlgum(t, termo));
    if (!provas.length) { semProva.push(g(nome)); continue; }
    blocos.push({
      id: `comp-${normalizar(nome)}`,
      rotulo: `Experiência com ${g(nome)}?`,
      texto: `Sim. ${provas[0]}`,
      dica: provas.length > 1 ? `Também no CV: ${provas.slice(1, 3).join(' | ')}` : undefined,
    });
  }
  if (semProva.length) {
    blocos.push({
      id: 'lacunas',
      rotulo: `A vaga cita, mas o seu CV não tem: ${lista(semProva)}`,
      texto: '[Se perguntarem, responda com honestidade.]',
      dica: 'Se você já usou e só não está no CV, inclua no CV primeiro. Se não usou, diga que não, e que tem interesse em aprender, se for verdade.',
    });
  }

  if (RE_MOBILIDADE.test(textoVaga) && cv.contatos.cnh) {
    blocos.push({ id: 'mobilidade', rotulo: 'Possui CNH / disponibilidade para viagens?', texto: `Sim. CNH ${cv.contatos.cnh}.` });
  }
  if (andamento) {
    blocos.push({ id: 'estudo', rotulo: 'Está estudando atualmente?', texto: `Sim, ${andamento}.` });
  }
  blocos.push({
    id: 'salario',
    rotulo: 'Pretensão salarial',
    texto: '[Defina o seu valor. O sistema não sugere número.]',
    dica: 'Se a vaga não informa salário, pesquise a faixa para o cargo e a região antes de responder.',
  });

  const checklist = [
    'Perfil da Gupy atualizado (botão "Perfil Gupy" no painel).',
    `CV base desta vaga: ${aval.cv}. Confira se o CV anexado no perfil é o mais atual.`,
    ...aval.alertas.map((a) => `Atenção: ${a}.`),
    'Revise cada texto antes de colar. Complete tudo o que está entre [colchetes].',
    'Faça os testes da Gupy com calma, sem pressa e sem ajuda automatizada.',
    'Depois de enviar, marque a vaga como "aplicada" no painel.',
  ];

  return { chave: `${vaga.fonte}:${vaga.id}`, titulo: vaga.titulo, empresa: vaga.empresa, url: vaga.url, cv: aval.cv, nota: aval.nota, blocos, checklist };
}

export function kitEmMarkdown(kit) {
  const L = [`# Candidatura: ${kit.titulo} · ${kit.empresa}`, '', `- Nota: ${kit.nota}% · CV base: \`${kit.cv}\``, `- Link: ${kit.url}`, '', '> Nada é enviado automaticamente. Revise, cole e clique em Candidatar-se você mesmo.', ''];
  for (const b of kit.blocos) {
    L.push(`## ${b.rotulo}`, '', b.texto, '');
    if (b.dica) L.push(`_${b.dica}_`, '');
  }
  L.push('## Checklist', '', ...kit.checklist.map((c) => `- [ ] ${c}`), '');
  return L.join('\n');
}

/** Grava o kit em data/candidaturas/<fonte>-<id>.md e devolve o caminho. */
export function gravarKit(dirDados, kit) {
  const dir = join(dirDados, 'candidaturas');
  mkdirSync(dir, { recursive: true });
  const arq = join(dir, `${kit.chave.replace(/[^a-z0-9]+/gi, '-')}.md`);
  writeFileSync(arq, kitEmMarkdown(kit));
  return arq;
}
