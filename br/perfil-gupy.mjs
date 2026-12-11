#!/usr/bin/env node
// Gera o texto do perfil da Gupy (para colar campo por campo) a partir dos CVs base.
//   npm run perfil-gupy  →  data/perfil-gupy.md
//
// O perfil da Gupy é um só para todas as empresas, então junta os dois CVs:
// mesma experiência (empresa + cargo) vira uma entrada, com os itens de ambos.
// Nada é inventado: todo texto sai dos seus CVs.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseCv, anoFinal } from './cv.mjs';
import { normalizar } from './texto.mjs';
import { CAMINHOS, RAIZ, carregarConfig } from './config.mjs';
import { isMainModule } from '../lib/is-main-module.mjs';

/** Junta períodos: se um já contém todos os anos do outro, fica o mais completo. */
export function juntarPeriodos(a, b) {
  if (!a) return { periodo: b, conflito: false };
  if (!b || normalizar(a) === normalizar(b)) return { periodo: a, conflito: false };
  const anos = (p) => new Set(String(p).match(/\d{4}/g) || []);
  const [aa, bb] = [anos(a), anos(b)];
  if ([...bb].every((x) => aa.has(x))) return { periodo: a, conflito: false };
  if ([...aa].every((x) => bb.has(x))) return { periodo: b, conflito: false };
  return { periodo: `${a} / ${b}`, conflito: true };
}

/** Une as experiências de vários CVs, sem repetir itens. */
export function unirExperiencias(cvs) {
  const mapa = new Map();
  const avisos = [];
  let ordem = 0;
  for (const cv of cvs) {
    for (const e of cv.experiencias) {
      const chave = `${normalizar(e.empresa || '')}|${normalizar(e.cargo)}`;
      const atual = mapa.get(chave);
      if (!atual) {
        mapa.set(chave, { ...e, itens: [...e.itens], ordem: ordem++ });
        continue;
      }
      const { periodo, conflito } = juntarPeriodos(atual.periodo, e.periodo);
      if (conflito) avisos.push(`${e.cargo}${e.empresa ? `, ${e.empresa}` : ''}: os CVs têm períodos diferentes (${atual.periodo} e ${e.periodo}). Confira antes de colar.`);
      atual.periodo = periodo;
      const vistos = new Set(atual.itens.map(normalizar));
      for (const item of e.itens) if (!vistos.has(normalizar(item))) { atual.itens.push(item); vistos.add(normalizar(item)); }
    }
  }
  const lista = [...mapa.values()].sort((a, b) => anoFinal(b.periodo) - anoFinal(a.periodo) || a.ordem - b.ordem);
  return { experiencias: lista.map(({ ordem: _o, ...e }) => e), avisos };
}

function unicos(listas) {
  const vistos = new Set();
  const out = [];
  for (const item of listas.flat()) {
    const n = normalizar(item);
    if (!vistos.has(n)) { vistos.add(n); out.push(item); }
  }
  return out;
}

/**
 * @param {string[]} cvsMd  conteúdo dos CVs base (o primeiro tem prioridade no texto do perfil)
 * @returns {{ secoes: {titulo: string, dica?: string, campos: {rotulo: string, valor: string}[]}[], avisos: string[] }}
 */
export function gerarPerfilGupy(cvsMd) {
  const cvs = cvsMd.map(parseCv);
  const base = cvs[0];
  const { experiencias, avisos } = unirExperiencias(cvs);
  const escolaridade = unicos(cvs.map((c) => c.escolaridade));
  const cursos = unicos(cvs.map((c) => c.cursos));
  const competencias = unicos(cvs.map((c) => c.competencias));
  const cnh = cvs.map((c) => c.contatos.cnh).find(Boolean);

  const andamento = escolaridade.filter((e) => /andamento|cursando/i.test(e));
  const tecnicos = escolaridade.filter((e) => /t[eé]cnico/i.test(e));
  const frasesFormacao = [
    ...tecnicos.map((e) => `Formação: ${e}.`),
    ...andamento.map((e) => `Cursando: ${e.replace(/\s*\((em andamento|cursando)\)\s*/i, '')}.`),
  ];
  const resumo = [base.perfil, ...frasesFormacao, cnh ? `CNH ${cnh.replace(/^categoria/i, 'categoria')}.` : '']
    .filter(Boolean).join(' ').replace(/\.\./g, '.');

  const secoes = [
    {
      titulo: 'Sobre você (resumo profissional)',
      dica: 'Campo de texto livre do perfil. Montado só com frases do seu CV.',
      campos: [{ rotulo: 'Resumo', valor: resumo }],
    },
    {
      titulo: 'Experiências profissionais',
      dica: 'A Gupy pede mês de início e de fim. O CV só tem o ano: use os meses reais. Marque "emprego atual" só se for o caso.',
      campos: experiencias.flatMap((e, i) => [
        { rotulo: `${i + 1}. Cargo`, valor: e.cargo },
        { rotulo: `${i + 1}. Empresa`, valor: e.empresa || '(sem empresa no CV: preencha a empresa ou "Autônomo", se for verdade)' },
        { rotulo: `${i + 1}. Período`, valor: e.periodo },
        { rotulo: `${i + 1}. Descrição`, valor: e.itens.join('\n') },
      ]),
    },
    {
      titulo: 'Formação acadêmica',
      dica: 'Um registro por curso. Status "em andamento" para o que você ainda cursa.',
      campos: escolaridade.map((e, i) => ({ rotulo: `${i + 1}. Formação`, valor: e })),
    },
    {
      titulo: 'Cursos e certificações',
      campos: cursos.map((c, i) => ({ rotulo: `${i + 1}. Curso`, valor: c })),
    },
    {
      titulo: 'Habilidades',
      dica: 'Na Gupy, adicione uma por vez.',
      campos: [{ rotulo: 'Habilidades', valor: competencias.join(', ') }],
    },
  ];
  if (cnh) secoes.push({ titulo: 'Informações adicionais', campos: [{ rotulo: 'CNH e mobilidade', valor: cnh }] });
  return { secoes, avisos };
}

export function perfilEmMarkdown({ secoes, avisos }, data) {
  const L = [`# Perfil Gupy: texto para colar (${data})`, '', '> Gerado a partir de cv-geral.md e cv-agro.md. Revise antes de salvar na Gupy.', ''];
  if (avisos.length) L.push('## ⚠️ Confira', '', ...avisos.map((a) => `- ${a}`), '');
  for (const s of secoes) {
    L.push(`## ${s.titulo}`, '');
    if (s.dica) L.push(`_${s.dica}_`, '');
    for (const c of s.campos) L.push(`**${c.rotulo}**`, '', c.valor, '');
  }
  return L.join('\n');
}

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
