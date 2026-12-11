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
  assert.deepEqual(filtroSenioridade('Analista Senior', cfg), { descartar: true, termo: 'sênior' });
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

// ── Casos tirados da primeira varredura real (2026-12-11) ───────────────────
import { filtroAnuncioTeste, filtroIdade, localNoTitulo } from '../filtros.mjs';

test('senioridade: head, manager, líder e mid-level também são descartados', () => {
  for (const titulo of ['Head of Customer Success', 'Enterprise Customer Success Manager (Expansão)', 'Líder de Suporte', 'Tech Lead QA', 'Mid-Level UiPath Test Automation Developer']) {
    assert.equal(filtroSenioridade(titulo, cfg).descartar, true, titulo);
  }
});

test('anúncio de teste: descarta empresas e títulos de teste da plataforma', () => {
  for (const [titulo, empresa] of [
    ['Teste Vaga CR - Bondy', 'Homologação - Vagas'],
    ['Consultor RH - Entrevista Ativa - TESTE', 'VAGAS TESTES BONDY'],
    ['Teste correcao 21-12-23 (CÓPIA)', 'Vaga teste Senior'],
    ['Analista de Teste', 'Testes Jobs'],
    ['Analista (CÓPIA)', 'Empresa Real'],
  ]) {
    assert.equal(filtroAnuncioTeste(vaga({ titulo, empresa }), cfg).descartar, true, `${titulo} / ${empresa}`);
  }
});

test('anúncio de teste: mantém vagas reais de testes de software', () => {
  for (const titulo of ['Analista de Teste', 'Analista de Testes e QA Júnior', 'Teste de Software Júnior']) {
    assert.equal(filtroAnuncioTeste(vaga({ titulo, empresa: 'Cresol' }), cfg).descartar, false, titulo);
  }
});

test('idade: descarta anúncio com mais de idade_maxima_dias; sem data mantém', () => {
  assert.equal(filtroIdade(vaga({ publicadaEm: '2021-09-15' }), cfg, '2026-12-11').descartar, true);
  assert.equal(filtroIdade(vaga({ publicadaEm: '2026-10-12' }), cfg, '2026-12-11').descartar, false); // 60 dias
  assert.equal(filtroIdade(vaga({ publicadaEm: '2026-10-11' }), cfg, '2026-12-11').descartar, true); // 61 dias
  assert.equal(filtroIdade(vaga({ publicadaEm: null }), cfg, '2026-12-11').descartar, false);
  assert.match(filtroIdade(vaga({ publicadaEm: '2021-09-15' }), cfg, '2026-12-11').motivo, /publicada há \d+ dias/);
});

test('local no título: reconhece sigla de estado e frases de local', () => {
  assert.equal(localNoTitulo('ASSISTENTE TÉCNICO DE VENDAS (ATV) - SEDE EM BOM JESUS / URUÇUI/PI'), 'PI');
  assert.equal(localNoTitulo('CONSULTOR(A) TÉCNICO(A) COMERCIAL - ARAXÁ MG'), 'MG');
  assert.equal(localNoTitulo('Consultor Técnico Comercial - Recife/PE | Sumitomo'), 'PE');
  assert.equal(localNoTitulo('Consultor Técnico (Vaga Remota em Teresina, Piauí)'), 'local');
  assert.equal(localNoTitulo('Técnico Agrícola - Pelotas/RS'), 'RS');
  // sem falso positivo em palavras maiúsculas comuns
  assert.equal(localNoTitulo('ANALISTA SUPORTE BILINGUE JR N1'), null);
  assert.equal(localNoTitulo('QA - SE LIGA NA VAGA'), null);
  assert.equal(localNoTitulo('Analista de Testes | Cresol CSC (remoto)'), null);
});

test('localização: "remoto" com local de outro estado no título é descartado; RS e Pelotas passam', () => {
  const r = filtroLocalizacao(vaga({ modelo: 'remoto', titulo: 'Consultor Técnico Comercial - Recife/PE' }), cfg);
  assert.equal(r.aceita, false);
  assert.match(r.motivo, /remoto só no anúncio: o título indica PE/);
  assert.equal(filtroLocalizacao(vaga({ modelo: 'remoto', titulo: 'Consultor Técnico (Vaga Remota em Teresina)' }), cfg).aceita, false);
  assert.equal(filtroLocalizacao(vaga({ modelo: 'remoto', titulo: 'Técnico de Campo - RS' }), cfg).aceita, true);
  assert.equal(filtroLocalizacao(vaga({ modelo: 'remoto', titulo: 'Consultor (sede em Pelotas)' }), cfg).aceita, true);
});
