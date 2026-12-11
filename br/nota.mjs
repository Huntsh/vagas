// Nota de aderência de 0 a 100%, por regras (sem IA).
//
// Adapta as dimensões do career-ops (modes/_shared.md § Scoring System) a uma
// fórmula com pesos por frente, definidos em config/busca.yml:
//   cv      aderência ao CV base: competências citadas na vaga que constam no CV
//   titulo  o título combina com a frente (e, no agro, tem contexto agro)
//   nivel   estágio/júnior/assistente pontua mais; nível não informado é neutro
//   local   remoto ou Pelotas; pedir CNH/veículo/viagens conta A FAVOR
// Alertas (red flags) subtraem pontos fixos.
//
// A decisão reaproveita as faixas do career-ops (lib/score-action.mjs):
// nota/20 vira a escala 0-5, então 90% = "Strong apply", 80% = "Apply",
// 60% = "Maybe".
//
// Regra do "desconhecido" (a mesma do prescore.mjs do career-ops): sem
// evidência, a dimensão fica em 0,7, nunca em zero. Só evidência derruba nota.

import { bandForScore } from '../lib/score-action.mjs';
import { normalizar, contemAlgum, termosPresentes, nomeTermo } from './texto.mjs';
import { classificarFrente } from './frentes.mjs';
import { parseCv } from './cv.mjs';

/**
 * Dados do próprio CV usados nos textos dos motivos (curso em andamento,
 * formação técnica, CNH). Nada de dado pessoal fixo no código: o app público
 * usa o CV de quem estiver usando.
 */
const cacheTracos = new Map();
export function tracosDoCv(cvTexto) {
  if (cacheTracos.has(cvTexto)) return cacheTracos.get(cvTexto);
  const cv = parseCv(cvTexto);
  const limpa = (t) => t.replace(/\s*\((em andamento|cursando)\)\s*/i, '').trim();
  const curso = cv.escolaridade.find((e) => /andamento|cursando/i.test(e));
  const tecnico = cv.escolaridade.find((e) => /t[eé]cnic[oa] em/i.test(e))
    || (String(cvTexto).match(/T[ée]cnic[oa] em [A-ZÀ-Ú][a-zà-ú]+/) || [])[0];
  const t = {
    curso: curso ? limpa(curso).split(',')[0] : null,
    tecnico: tecnico ? tecnico.split(',')[0].trim() : null,
    cnh: cv.contatos.cnh || ((String(cvTexto).match(/CNH[^.\n]*/) || [])[0] ?? null),
  };
  cacheTracos.set(cvTexto, t);
  return t;
}

const DESCONHECIDO = 0.7;

const RECOMENDACAO = {
  strong_apply: 'Aplicar com prioridade',
  apply: 'Vale aplicar',
  maybe: 'Talvez: só se tiver interesse',
  skip: 'Não vale aplicar',
};

const RE_ESTAGIO = /\b(estagio|estagiari[oa]s?)\b/;
const RE_ENTRADA = /\b(junior|jr|trainee|assistente|auxiliar|aprendiz|iniciante)\b/;
const RE_TECNICO = /\btecnic[oa]\b/;
const RE_MOBILIDADE = /\b(cnh|carteira (nacional )?de habilitacao|habilitacao (categoria )?b|veiculo proprio|carro proprio|disponibilidade para viag\w*|viagens?)\b/;
const RE_SUPERIOR = /\b(superior completo|graduacao completa|formacao superior completa|ensino superior concluido|graduado em|formado em)\b/;
const RE_CURSANDO = /\b(cursando|em andamento)\b/;
const RE_INGLES = /\b(ingles (fluente|avancado)|fluencia em ingles|ingles: (fluente|avancado))\b/;
const RES_ANOS = [
  /(\d{1,2})\s*\+?\s*anos? de experiencia/g,
  /experiencia (?:minima |comprovada |previa )?de (?:pelo menos |no minimo )?(\d{1,2})\s*anos?/g,
];

/** Maior número de anos de experiência exigido no texto normalizado, ou null. */
export function anosExigidos(textoNormalizado) {
  let max = null;
  for (const re of RES_ANOS) {
    for (const m of textoNormalizado.matchAll(re)) {
      const n = Number(m[1]);
      if (Number.isFinite(n) && n > 0 && n < 40) max = Math.max(max ?? 0, n);
    }
  }
  return max;
}

/** Faixa de decisão do career-ops para uma nota 0-100. */
export function recomendacaoPara(nota) {
  const banda = bandForScore(nota / 20);
  return { faixa: banda?.id ?? 'skip', texto: RECOMENDACAO[banda?.id ?? 'skip'] };
}

/**
 * Avalia uma vaga contra o CV base da frente dela.
 *
 * @param {object} vaga   vaga normalizada (br/gupy/parser.mjs) com frentesBusca
 * @param {object} cfg    config de busca
 * @param {Record<string,string>} cvs  conteúdo de cada CV base, por nome de arquivo
 */
export function avaliarVaga(vaga, cfg, cvs) {
  const classe = classificarFrente(vaga, cfg);
  const f = cfg.frentes[classe.frente];
  const pesos = f.pesos;
  const pen = cfg.nota?.penalidades || {};
  const cvTexto = cvs[f.cv];
  if (typeof cvTexto !== 'string') throw new Error(`CV base "${f.cv}" não encontrado (frente ${classe.frente})`);
  const cvNorm = normalizar(cvTexto);
  const tracos = tracosDoCv(cvTexto);
  const titulo = normalizar(vaga.titulo);
  const texto = normalizar(`${vaga.titulo}\n${vaga.descricao}`);

  const motivos = [];
  const faltas = [];
  const alertas = [];
  const marcacoes = [];
  let penalidade = 0;

  // 1. Aderência ao CV
  const citadas = termosPresentes(texto, f.competencias);
  const doCv = citadas.filter((nome) => {
    const termo = f.competencias.find((t) => nomeTermo(t) === nome);
    return contemAlgum(cvNorm, termo);
  });
  let sCv;
  if (citadas.length === 0) {
    sCv = DESCONHECIDO;
    motivos.push('a vaga não cita competências do vocabulário da frente; aderência estimada');
  } else {
    sCv = doCv.length / citadas.length;
    if (doCv.length) motivos.push(`seu CV cobre ${doCv.length} de ${citadas.length} competências citadas: ${doCv.join(', ')}`);
    for (const nome of citadas) if (!doCv.includes(nome)) faltas.push(`${nome} (citado na vaga, não consta no seu CV)`);
  }

  // 2. Título / frente
  const sTitulo = classe.score;
  if (classe.termos.length) motivos.push(`título compatível com ${f.nome} (${classe.termos.join(', ')})`);
  else motivos.push(`título não cita termos de ${f.nome}; veio pela busca da frente`);
  if (classe.semContexto) {
    penalidade += Number(pen.sem_contexto_agro || 0);
    alertas.push('não há sinal de agro no título nem na descrição');
  }

  // 3. Nível
  let sNivel;
  const estagio = RE_ESTAGIO.test(titulo) || vaga.tipo === 'vacancy_type_internship';
  if (estagio) {
    if (f.estagio_aceito) {
      sNivel = 1;
      motivos.push(tracos.curso ? `estágio: você cursa ${tracos.curso}, então é elegível` : 'estágio na sua área: confira se a vaga exige matrícula em curso específico');
    } else {
      sNivel = 0.3;
      penalidade += Number(pen.estagio_fora_da_area || 0);
      alertas.push(`estágio desta área costuma exigir matrícula em curso da área${tracos.curso ? ` (você cursa ${tracos.curso})` : ''}`);
    }
  } else if (RE_ENTRADA.test(titulo)) {
    sNivel = 1;
    motivos.push('nível de entrada (júnior/assistente/trainee)');
  } else if (RE_TECNICO.test(titulo)) {
    sNivel = 0.9;
    motivos.push(tracos.tecnico ? `vaga de nível técnico: você é ${tracos.tecnico}` : 'vaga de nível técnico');
  } else {
    sNivel = DESCONHECIDO;
  }

  // 4. Local e mobilidade
  let sLocal = vaga.modelo === 'remoto' ? 1 : 0.8;
  motivos.push(vaga.modelo === 'remoto' ? 'remoto' : `${vaga.modelo} em ${vaga.cidade}`);
  if (RE_MOBILIDADE.test(texto)) {
    sLocal = 1;
    motivos.push(`pede CNH, veículo ou viagens: conta a seu favor${tracos.cnh ? ` (CNH ${tracos.cnh.split(' (')[0].replace(/^CNH\s*/i, '')})` : ''}`);
  }

  if (vaga.semDescricao) alertas.push('vaga colada sem descrição: a nota usa só o título; cole o texto completo para a nota final');

  // Alertas com penalidade
  if (RE_SUPERIOR.test(texto) && !RE_CURSANDO.test(texto)) {
    penalidade += Number(pen.superior_completo || 0);
    alertas.push(`pede ensino superior completo${tracos.curso ? ` (você está cursando ${tracos.curso})` : ''}`);
  }
  const anos = anosExigidos(texto);
  if (anos !== null && anos > Number(f.anos_experiencia_max ?? Infinity)) {
    penalidade += Number(pen.experiencia_acima || 0);
    alertas.push(`pede ${anos} anos de experiência`);
  }
  if (RE_INGLES.test(texto)) {
    penalidade += Number(pen.ingles_avancado || 0);
    alertas.push('pede inglês fluente/avançado');
    faltas.push('inglês avançado (não consta no seu CV)');
  }
  const tipoMarcado = cfg.tipos_marcados?.[vaga.tipo];
  if (tipoMarcado) {
    penalidade += Number(pen.tipo_marcado || 0);
    marcacoes.push(tipoMarcado);
  }
  // Só sinalizações, sem mexer na nota
  if (vaga.tipo === 'vacancy_legal_entity') marcacoes.push('PJ');
  if (vaga.afirmativa) marcacoes.push('vaga afirmativa/exclusiva: confira se você se enquadra');

  const componentes = {
    cv: +(pesos.cv * sCv).toFixed(1),
    titulo: +(pesos.titulo * sTitulo).toFixed(1),
    nivel: +(pesos.nivel * sNivel).toFixed(1),
    local: +(pesos.local * sLocal).toFixed(1),
    penalidade: -penalidade,
  };
  const bruto = componentes.cv + componentes.titulo + componentes.nivel + componentes.local - penalidade;
  const nota = Math.max(0, Math.min(100, Math.round(bruto)));
  const rec = recomendacaoPara(nota);

  return {
    frente: classe.frente,
    frenteNome: f.nome,
    cv: f.cv,
    nota,
    // Sem descrição a nota é só pelo título: provisória e nunca em destaque.
    provisoria: Boolean(vaga.semDescricao),
    destaque: !vaga.semDescricao && nota >= Number(cfg.nota?.destaque ?? 80),
    recomendacao: vaga.semDescricao ? 'Nota provisória: cole o texto completo da vaga' : rec.texto,
    faixa: rec.faixa,
    componentes,
    motivos,
    faltas,
    alertas,
    marcacoes,
  };
}
