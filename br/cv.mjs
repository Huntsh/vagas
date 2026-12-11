// Leitura estruturada dos CVs base (cv-geral.md / cv-agro.md).
//
// Formato esperado (o mesmo dos arquivos *.example.md):
//   # Nome
//   **Rótulo:** valor            (contatos)
//   ## Perfil | ## Experiência | ## Escolaridade | ## Cursos e certificados | ## Competências técnicas
//   ### Empresa (ou o cargo, quando não há empresa)
//   **Cargo**
//   2024–2025
//   - item

import { normalizar } from './texto.mjs';

const SECOES = {
  perfil: /^perfil|^resumo|^sobre/,
  experiencias: /^experiencia/,
  escolaridade: /^escolaridade|^formacao|^educacao/,
  cursos: /^cursos|^certifica/,
  competencias: /^competencias|^habilidades/,
};

/** @returns {{ nome: string, contatos: Record<string,string>, perfil: string, experiencias: any[], escolaridade: string[], cursos: string[], competencias: string[] }} */
export function parseCv(md) {
  const cv = { nome: '', contatos: {}, perfil: '', experiencias: [], escolaridade: [], cursos: [], competencias: [] };
  let secao = null;
  let exp = null;
  const textoPerfil = [];
  const textoComp = [];

  for (const bruta of String(md).split(/\r?\n/)) {
    const linha = bruta.trim();
    if (!linha || linha.startsWith('<!--')) continue;
    let m;
    if ((m = linha.match(/^#\s+(.+)/))) { cv.nome = m[1].trim(); continue; }
    if ((m = linha.match(/^##\s+(.+)/))) {
      const n = normalizar(m[1]);
      secao = Object.keys(SECOES).find((k) => SECOES[k].test(n)) || null;
      exp = null;
      continue;
    }
    if (!secao && (m = linha.match(/^\*\*(.+?):\*\*\s*(.+)$/))) { cv.contatos[normalizar(m[1])] = m[2].trim(); continue; }

    if (secao === 'experiencias') {
      if ((m = linha.match(/^###\s+(.+)/))) {
        exp = { titulo: m[1].trim(), empresa: null, cargo: null, periodo: '', itens: [] };
        cv.experiencias.push(exp);
      } else if (exp && (m = linha.match(/^\*\*(.+)\*\*$/))) {
        exp.empresa = exp.titulo;
        exp.cargo = m[1].trim();
      } else if (exp && (m = linha.match(/^[-*]\s+(.+)/))) {
        exp.itens.push(m[1].trim());
      } else if (exp && !exp.periodo) {
        exp.periodo = linha;
      }
      continue;
    }
    const item = linha.match(/^[-*]\s+(.+)/)?.[1]?.trim();
    if (secao === 'escolaridade' && item) cv.escolaridade.push(item);
    else if (secao === 'cursos' && item) cv.cursos.push(item);
    else if (secao === 'perfil') textoPerfil.push(linha);
    else if (secao === 'competencias') textoComp.push(item || linha);
  }

  // Experiência sem **Cargo**: o título do ### já é o cargo.
  for (const e of cv.experiencias) if (!e.cargo) { e.cargo = e.titulo; e.empresa = null; }
  cv.perfil = textoPerfil.join(' ');
  cv.competencias = textoComp.join(', ').replace(/\.$/, '').split(/\s*,\s*/).filter(Boolean);
  return cv;
}

/** Maior ano citado num período ("2018–2022" → 2022, "2022 e 2026" → 2026). */
export function anoFinal(periodo) {
  const anos = String(periodo).match(/\d{4}/g);
  return anos ? Math.max(...anos.map(Number)) : 0;
}

/**
 * Frases do CV que contêm o termo (itens de experiência, cursos, competências),
 * para servirem de evidência numa resposta. Nada é gerado: só citado.
 */
export function evidencias(cv, contem) {
  const out = [];
  const minuscula = (t) => t.charAt(0).toLowerCase() + t.slice(1);
  for (const e of cv.experiencias) {
    const onde = `Como ${e.cargo}${e.empresa ? ` na ${e.empresa}` : ''} (${e.periodo})`;
    for (const item of e.itens) if (contem(normalizar(item))) out.push(`${onde}: ${minuscula(item)}`);
  }
  for (const c of cv.cursos) if (contem(normalizar(c))) out.push(`Fiz o curso ${c}.`);
  for (const c of cv.escolaridade) if (contem(normalizar(c))) out.push(`Formação: ${c}.`);
  if (!out.length) for (const c of cv.competencias) if (contem(normalizar(c))) out.push(`Consta nas minhas competências: ${c}.`);
  return out;
}
