import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filtroSenioridade, filtroLocalizacao } from '../filtros.mjs';
import { cfgExemplo, vaga } from './helpers.mjs';

const cfg = cfgExemplo();

test('senioridade: descarta pleno, sênior, especialista, coordenação e gerência', () => {
  for (const titulo of [
    'QA Automação Pl - Híbrido em Porto Alegre',
    'Analista de QA / Tester Pleno',
    'Analista de Testes Sênior',
    'QA Sr.',
    'Especialista em Qualidade',
    'Coordenador(a) Agrícola',
    'Coordenação de Campo',
    'Gerente de Implantação',
    'Gerência Técnica',
  ]) {
    assert.equal(filtroSenioridade(titulo, cfg).descartar, true, titulo);
  }
});

test('senioridade: mantém júnior, estágio, sem nível e títulos mistos com júnior', () => {
  for (const titulo of [
    'Analista de Testes e QA Júnior',
    'Estágio em Qualidade (QA)',
    'Técnico Agrícola',
    'Analista de QA Jr/Pl',
    'Desenvolvedor PL/SQL Júnior',
    'Analista PL/SQL',
    'Assistente de Aplicação de Defensivos', // "pl" dentro de palavra não conta
  ]) {
    assert.equal(filtroSenioridade(titulo, cfg).descartar, false, titulo);
  }
});

test('senioridade: informa o termo que causou o descarte', () => {
  assert.deepEqual(filtroSenioridade('Analista Sênior', cfg), { descartar: true, termo: 'senior' });
});

test('localização: remoto é aceito de qualquer lugar', () => {
  assert.equal(filtroLocalizacao(vaga({ modelo: 'remoto', cidade: 'São Paulo', estado: 'São Paulo' }), cfg).aceita, true);
});

test('localização: presencial e híbrido só em Pelotas/RS', () => {
  assert.equal(filtroLocalizacao(vaga({ modelo: 'presencial', cidade: 'Pelotas', estado: 'Rio Grande do Sul' }), cfg).aceita, true);
  assert.equal(filtroLocalizacao(vaga({ modelo: 'híbrido', cidade: 'pelotas', estado: '' }), cfg).aceita, true);
  for (const [cidade, estado] of [['Rio Grande', 'Rio Grande do Sul'], ['Lagoa Vermelha', 'Rio Grande do Sul'], ['Porto Alegre', 'Rio Grande do Sul'], ['', '']]) {
    const r = filtroLocalizacao(vaga({ modelo: 'presencial', cidade, estado }), cfg);
    assert.equal(r.aceita, false, cidade || '(vazio)');
    assert.match(r.motivo, /fora das cidades aceitas/);
  }
});

test('localização: cidade homônima em outro estado é recusada', () => {
  assert.equal(filtroLocalizacao(vaga({ modelo: 'presencial', cidade: 'Pelotas', estado: 'Santa Catarina' }), cfg).aceita, false);
});

test('localização: remoto pode ser desligado na config', () => {
  const c = cfgExemplo();
  c.localizacao.remoto = false;
  assert.equal(filtroLocalizacao(vaga({ modelo: 'remoto' }), c).aceita, false);
});
