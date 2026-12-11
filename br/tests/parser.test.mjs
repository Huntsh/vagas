import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseRespostaGupy, parseVagaGupy, extrairLinhas } from '../gupy/parser.mjs';

const resposta = JSON.parse(readFileSync(new URL('./fixtures/gupy-resposta.json', import.meta.url), 'utf8'));

test('parser: mantém só vagas válidas e remove ID repetido', () => {
  const vagas = parseRespostaGupy(resposta);
  assert.deepEqual(vagas.map((v) => v.id), ['12920492', '12756316', '33333333']);
});

test('parser: mapeia os campos da Gupy para a vaga normalizada', () => {
  const [qa, agro] = parseRespostaGupy(resposta);
  assert.equal(qa.fonte, 'gupy');
  assert.equal(qa.titulo, 'Analista de Testes e QA Júnior');
  assert.equal(qa.empresa, 'Empresa Teste QA');
  assert.equal(qa.modelo, 'remoto');
  assert.equal(qa.tipo, 'vacancy_type_effective');
  assert.equal(qa.publicadaEm, '2026-11-19');
  assert.equal(qa.prazo, '2026-12-31');
  assert.match(qa.url, /^https:\/\/empresateste\.gupy\.io\//);
  assert.equal(agro.cidade, 'Pelotas');
  assert.equal(agro.estado, 'Rio Grande do Sul');
  assert.equal(agro.modelo, 'presencial');
});

test('parser: limpa o HTML e as entidades da descrição', () => {
  const [qa] = parseRespostaGupy(resposta);
  assert.doesNotMatch(qa.descricao, /<|&nbsp;/);
  assert.match(qa.descricao, /Sobre a empresa: fintech/);
  assert.match(qa.descricao, /Requisitos\nConhecimento em Postman e Jira/);
});

test('parser: descarta confidencial, link fora da Gupy e vaga sem ID', () => {
  const [, , , confidencial, foraGupy, semId] = resposta.data;
  assert.equal(parseVagaGupy(confidencial), null);
  assert.equal(parseVagaGupy(foraGupy), null);
  assert.equal(parseVagaGupy(semId), null);
});

test('parser: data inválida vira null e vaga afirmativa é sinalizada', () => {
  const vaga = parseVagaGupy(resposta.data[6]);
  assert.equal(vaga.publicadaEm, null);
  assert.equal(vaga.afirmativa, true);
  assert.equal(vaga.tipo, 'vacancy_type_internship');
});

test('parser: resposta fora do formato lança erro claro', () => {
  assert.throws(() => extrairLinhas({ erro: 'x' }), /esperado \{ data: \[\.\.\.\] \}, veio chaves \[erro\]/);
  assert.throws(() => extrairLinhas(null), /veio object|veio null/);
  assert.deepEqual(extrairLinhas({ data: [] }), []);
});

test('parser: disabilities=true (aceita PcD) não marca a vaga como exclusiva', () => {
  const v = parseVagaGupy({ ...resposta.data[0], disabilities: true, badges: { isPWD: true } });
  assert.equal(v.afirmativa, false);
  assert.equal(parseVagaGupy({ ...resposta.data[0], name: 'Analista de Testes Júnior - Exclusiva PCD' }).afirmativa, true);
});
