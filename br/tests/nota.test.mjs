import { test } from 'node:test';
import assert from 'node:assert/strict';
import { avaliarVaga, anosExigidos, recomendacaoPara } from '../nota.mjs';
import { classificarFrente } from '../frentes.mjs';
import { validarConfig } from '../config.mjs';
import { cfgExemplo, CVS, vaga } from './helpers.mjs';

const cfg = cfgExemplo();

test('frente: classifica pelo título e escolhe o CV base certo', () => {
  const qa = classificarFrente(vaga({ titulo: 'Analista de Testes Júnior' }), cfg);
  assert.equal(qa.frente, 'qa');
  assert.equal(qa.cv, 'cv-geral.md');
  const agr = classificarFrente(vaga({ titulo: 'Técnico Agrícola de Campo', frentesBusca: ['agricola'] }), cfg);
  assert.equal(agr.frente, 'agricola');
  assert.equal(agr.cv, 'cv-agro.md');
  const agt = classificarFrente(vaga({ titulo: 'Analista de Implantação', descricao: 'Software para o agronegócio', frentesBusca: ['agtech'] }), cfg);
  assert.equal(agt.frente, 'agtech');
  assert.equal(agt.cv, 'cv-agro.md');
});

test('frente: suporte sem contexto agro perde força no título', () => {
  const c = classificarFrente(vaga({ titulo: 'Analista de Suporte', descricao: 'Suporte a e-commerce', frentesBusca: ['agtech'] }), cfg);
  assert.equal(c.frente, 'agtech');
  assert.equal(c.semContexto, true);
  assert.equal(c.score, 0.3);
});

test('nota: QA júnior remoto com ferramentas do CV passa de 80% e entra em destaque', () => {
  const r = avaliarVaga(vaga({ titulo: 'Analista de QA Júnior', descricao: 'Requisitos: Postman, Jira e Git.' }), cfg, CVS);
  // cv 40×1 + título 25×1 + nível 20×1 + local 15×1
  assert.equal(r.nota, 100);
  assert.equal(r.destaque, true);
  assert.equal(r.recomendacao, 'Aplicar com prioridade');
  assert.deepEqual(r.faltas, []);
});

test('nota: aponta o que falta sem inventar no CV', () => {
  const r = avaliarVaga(vaga({ titulo: 'Analista de QA Júnior', descricao: 'Postman, Cypress e Selenium.' }), cfg, CVS);
  // cv 40×(1/3)=13,3 + 25 + 20 + 15 = 73
  assert.equal(r.nota, 73);
  assert.equal(r.componentes.cv, 13.3);
  assert.deepEqual(r.faltas, ['selenium (citado na vaga, não consta no seu CV)', 'cypress (citado na vaga, não consta no seu CV)']);
  assert.equal(r.recomendacao, 'Talvez: só se tiver interesse');
  assert.equal(r.destaque, false);
});

test('nota: sem competências citadas, a aderência fica neutra (0,7), não zero', () => {
  const r = avaliarVaga(vaga({ titulo: 'Analista de QA', descricao: 'Venha crescer conosco.' }), cfg, CVS);
  // cv 40×0,7=28 + 25 + nível desconhecido 20×0,7=14 + 15 = 82
  assert.equal(r.nota, 82);
});

test('nota: CNH e viagens contam a favor em vaga de campo em Pelotas', () => {
  const base = { titulo: 'Técnico Agrícola', modelo: 'presencial', cidade: 'Pelotas', estado: 'Rio Grande do Sul', frentesBusca: ['agricola'] };
  const sem = avaliarVaga(vaga({ ...base, descricao: 'Atendimento a produtores rurais.' }), cfg, CVS);
  const com = avaliarVaga(vaga({ ...base, descricao: 'Atendimento a produtores rurais. Necessário CNH B e disponibilidade para viagens.' }), cfg, CVS);
  assert.equal(com.nota - sem.nota, 6); // local 30 × (1 - 0,8)
  assert.ok(com.motivos.some((m) => /conta a seu favor/.test(m)));
  assert.equal(com.cv, 'cv-agro.md');
});

test('nota: estágio é elegível em QA mas penalizado fora da área', () => {
  const qa = avaliarVaga(vaga({ titulo: 'Estágio em QA', tipo: 'vacancy_type_internship' }), cfg, CVS);
  assert.equal(qa.componentes.nivel, 20);
  assert.equal(qa.alertas.length, 0);
  const agro = avaliarVaga(vaga({ titulo: 'Estágio Técnico Agrícola', descricao: 'fazenda', tipo: 'vacancy_type_internship', frentesBusca: ['agricola'] }), cfg, CVS);
  assert.equal(agro.componentes.penalidade, -40);
  assert.ok(agro.alertas.some((a) => /matrícula/.test(a)));
});

test('nota: penalidades por superior completo, anos de experiência e inglês', () => {
  const limpa = avaliarVaga(vaga({ titulo: 'Analista de QA Júnior', descricao: 'Postman.' }), cfg, CVS);
  const r = avaliarVaga(vaga({
    titulo: 'Analista de QA Júnior',
    descricao: 'Postman. Ensino superior completo. 3 anos de experiência na área. Inglês avançado.',
  }), cfg, CVS);
  assert.equal(limpa.nota - r.nota, 25); // 10 + 10 + 5
  assert.equal(r.alertas.length, 3);
  assert.ok(r.faltas.includes('inglês avançado (não consta no seu CV)'));
});

test('nota: superior "completo ou cursando" não penaliza', () => {
  const r = avaliarVaga(vaga({ titulo: 'Analista de QA Júnior', descricao: 'Superior completo ou cursando em TI.' }), cfg, CVS);
  assert.equal(r.alertas.length, 0);
});

test('nota: banco de talentos e temporária entram marcados e perdem 10 pontos; PJ e afirmativa só marcam', () => {
  const normal = avaliarVaga(vaga({ titulo: 'Analista de QA Júnior' }), cfg, CVS);
  const banco = avaliarVaga(vaga({ titulo: 'Analista de QA Júnior', tipo: 'vacancy_type_talent_pool' }), cfg, CVS);
  assert.equal(normal.nota - banco.nota, 10);
  assert.deepEqual(banco.marcacoes, ['banco de talentos']);
  const pj = avaliarVaga(vaga({ titulo: 'Analista de QA Júnior', tipo: 'vacancy_legal_entity', afirmativa: true }), cfg, CVS);
  assert.equal(pj.nota, normal.nota);
  assert.equal(pj.marcacoes.length, 2);
});

test('nota: fica entre 0 e 100', () => {
  const r = avaliarVaga(vaga({
    titulo: 'Estágio Inspetor', descricao: 'Superior completo, 10 anos de experiência, inglês fluente', tipo: 'vacancy_type_temporary', frentesBusca: ['agricola'],
  }), cfg, CVS);
  assert.ok(r.nota >= 0 && r.nota <= 100);
});

test('anos exigidos: lê as formas comuns', () => {
  assert.equal(anosExigidos('experiencia de 2 anos em testes'), 2);
  assert.equal(anosExigidos('5+ anos de experiencia'), 5);
  assert.equal(anosExigidos('experiencia minima de pelo menos 3 anos'), 3);
  assert.equal(anosExigidos('sem exigencia'), null);
});

test('recomendação: usa as faixas do career-ops (nota/20 na escala 0-5)', () => {
  assert.equal(recomendacaoPara(90).texto, 'Aplicar com prioridade');
  assert.equal(recomendacaoPara(80).texto, 'Vale aplicar');
  assert.equal(recomendacaoPara(79).texto, 'Talvez: só se tiver interesse');
  assert.equal(recomendacaoPara(59).texto, 'Não vale aplicar');
  assert.equal(recomendacaoPara(0).texto, 'Não vale aplicar');
});

test('config: pesos de cada frente precisam somar 100', () => {
  const c = cfgExemplo();
  c.frentes.qa.pesos.cv = 50;
  assert.throws(() => validarConfig(c), /frentes\.qa\.pesos \(somam 110/);
});

test('nota: CV base ausente gera erro claro', () => {
  assert.throws(() => avaliarVaga(vaga({ titulo: 'QA Júnior' }), cfg, {}), /CV base "cv-geral.md" não encontrado/);
});

test('nota: vaga sem contexto agro numa frente agro perde 20 pontos', () => {
  const comAgro = avaliarVaga(vaga({ titulo: 'Analista de Suporte', descricao: 'Suporte a cooperativas do agronegócio.', frentesBusca: ['agtech'] }), cfg, CVS);
  const semAgro = avaliarVaga(vaga({ titulo: 'Analista de Suporte', descricao: 'Suporte a lojas de e-commerce.', frentesBusca: ['agtech'] }), cfg, CVS);
  assert.equal(semAgro.componentes.penalidade, -20);
  assert.ok(semAgro.alertas.includes('não há sinal de agro no título nem na descrição'));
  assert.ok(comAgro.nota - semAgro.nota >= 20);
});
