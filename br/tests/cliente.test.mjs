import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buscarGupy, montarUrl, montarConsultas } from '../gupy/cliente.mjs';

const resposta = JSON.parse(readFileSync(new URL('./fixtures/gupy-resposta.json', import.meta.url), 'utf8'));

const cfgBase = () => ({
  gupy: {
    endpoint: 'https://portal.gupy.io/api/job-search/jobs',
    user_agent: 'career-ops-br/teste',
    pausa_ms: 1500, cache_horas: 6, por_pagina: 100, max_paginas: 2, timeout_ms: 1000,
  },
  localizacao: { estado: 'Rio Grande do Sul', cidades: ['Pelotas'], remoto: true },
  frentes: {
    qa: { palavras_busca: ['QA'] },
    agricola: { palavras_busca: ['Técnico Agrícola'] },
  },
});

/** fetch falso: registra chamadas e responde com a fila dada (ou o fixture). */
function fetchFalso(fila = []) {
  const chamadas = [];
  const fn = async (url, opts) => {
    chamadas.push({ url, opts });
    const r = fila.length ? fila.shift() : { status: 200, json: resposta };
    return { ok: r.status === 200, status: r.status, json: async () => r.json };
  };
  return { fn, chamadas };
}

test('cliente: monta URL com cidade ou remoto e recusa outro host', () => {
  const u = new URL(montarUrl('https://portal.gupy.io/api/job-search/jobs', { palavra: 'QA', cidade: 'Pelotas', offset: 100, limite: 100 }));
  assert.equal(u.searchParams.get('jobName'), 'QA');
  assert.equal(u.searchParams.get('city'), 'Pelotas');
  assert.equal(u.searchParams.get('offset'), '100');
  assert.equal(u.searchParams.get('workplaceType'), null);
  const r = new URL(montarUrl('https://portal.gupy.io/api/job-search/jobs', { palavra: 'QA', remoto: true }));
  assert.equal(r.searchParams.get('workplaceType'), 'remote');
  assert.throws(() => montarUrl('https://outro.site/api', { palavra: 'QA' }), /endpoint não permitido/);
  assert.throws(() => montarUrl('http://portal.gupy.io/api/job-search/jobs', { palavra: 'QA' }), /endpoint não permitido/);
});

test('cliente: uma consulta por palavra × (cidade, remoto)', () => {
  const c = montarConsultas(cfgBase());
  assert.equal(c.length, 4);
  assert.deepEqual(c[0], { frente: 'qa', palavra: 'QA', cidade: 'Pelotas' });
  assert.deepEqual(c[1], { frente: 'qa', palavra: 'QA', remoto: true });
});

test('cliente: deduplica por ID entre consultas e guarda as frentes que acharam a vaga', async () => {
  const { fn, chamadas } = fetchFalso();
  const pausas = [];
  const r = await buscarGupy({ cfg: cfgBase(), fetchFn: fn, esperar: async (ms) => pausas.push(ms) });
  // página com 7 linhas < 100 = fim: 1 requisição por consulta
  assert.equal(chamadas.length, 4);
  assert.equal(r.requisicoes, 4);
  assert.deepEqual(r.vagas.map((v) => v.id), ['12920492', '12756316', '33333333']);
  assert.deepEqual(r.vagas[0].frentesBusca, ['qa', 'agricola']);
  // pausa entre requisições, nunca antes da primeira
  assert.deepEqual(pausas, [1500, 1500, 1500]);
  assert.equal(chamadas[0].opts.headers['User-Agent'], 'career-ops-br/teste');
  assert.equal(chamadas[0].opts.redirect, 'error');
});

test('cliente: página cheia busca a próxima, até max_paginas', async () => {
  const cheia = { data: Array.from({ length: 100 }, (_, i) => ({ ...resposta.data[0], id: 1000 + i })) };
  const { fn, chamadas } = fetchFalso([{ status: 200, json: cheia }, { status: 200, json: cheia }]);
  const cfg = cfgBase();
  const r = await buscarGupy({ cfg, consultas: [{ frente: 'qa', palavra: 'QA', remoto: true }], fetchFn: fn, esperar: async () => {} });
  assert.equal(chamadas.length, 2); // max_paginas = 2
  assert.equal(new URL(chamadas[1].url).searchParams.get('offset'), '100');
  assert.equal(r.vagas.length, 100);
});

test('cliente: cache local evita nova requisição dentro do prazo', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'gupy-cache-'));
  try {
    const consultas = [{ frente: 'qa', palavra: 'QA', remoto: true }];
    let agora = 1_000_000;
    const a = fetchFalso();
    await buscarGupy({ cfg: cfgBase(), consultas, dirCache: dir, fetchFn: a.fn, esperar: async () => {}, agora: () => agora });
    const b = fetchFalso();
    agora += 5 * 3_600_000; // 5 h depois: ainda vale (cache de 6 h)
    const r = await buscarGupy({ cfg: cfgBase(), consultas, dirCache: dir, fetchFn: b.fn, esperar: async () => {}, agora: () => agora });
    assert.equal(b.chamadas.length, 0);
    assert.equal(r.doCache, 1);
    assert.equal(r.vagas.length, 3);
    agora += 2 * 3_600_000; // 7 h: expirou
    const c = fetchFalso();
    await buscarGupy({ cfg: cfgBase(), consultas, dirCache: dir, fetchFn: c.fn, esperar: async () => {}, agora: () => agora });
    assert.equal(c.chamadas.length, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('cliente: 429 espera e tenta uma vez; erro numa consulta não derruba as outras', async () => {
  const { fn, chamadas } = fetchFalso([{ status: 429 }, { status: 200, json: resposta }, { status: 404 }]);
  const pausas = [];
  const r = await buscarGupy({
    cfg: cfgBase(),
    consultas: [{ frente: 'qa', palavra: 'QA', remoto: true }, { frente: 'qa', palavra: 'Tester', remoto: true }],
    fetchFn: fn, esperar: async (ms) => pausas.push(ms),
  });
  assert.equal(chamadas.length, 3);
  assert.ok(pausas.includes(7500)); // pausa × 5 antes de tentar de novo
  assert.equal(r.vagas.length, 3);
  assert.equal(r.erros.length, 1);
  assert.match(r.erros[0], /"Tester" \(remoto\), página 1: HTTP 404/);
});
