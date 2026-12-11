import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { criarPainel, montarDados } from '../painel/servidor.mjs';
import { gravarStore, anexarTracker, parseTracker } from '../tracker.mjs';
import { avaliarVaga } from '../nota.mjs';
import { cfgExemplo, CVS, vaga } from './helpers.mjs';

const cfg = cfgExemplo();
let dir, caminhos, servidor, porta;
let liberarVarredura;

function item(extra) {
  const v = vaga(extra);
  return { vaga: v, aval: avaliarVaga(v, cfg, CVS) };
}

before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'br-painel-'));
  caminhos = {
    cacheGupy: join(dir, 'cache'), vagas: join(dir, 'vagas.json'), pipeline: join(dir, 'pipeline.md'),
    tracker: join(dir, 'applications.md'), relatorios: join(dir, 'reports'), dados: dir,
  };
  const alta = item({ id: '1', titulo: 'Analista de QA Júnior', descricao: 'Postman e Jira.' });
  const baixa = item({ id: '2', titulo: 'Analista de Suporte', descricao: 'e-commerce', frentesBusca: ['agtech'] });
  gravarStore(caminhos.vagas, {
    versao: 1,
    vagas: {
      'gupy:1': { status: 'avaliada', vistaEm: '2026-12-11', ...alta },
      'gupy:2': { status: 'avaliada', vistaEm: '2026-12-10', ...baixa },
      'gupy:3': { status: 'descartada', motivo: 'senioridade: pleno', vistaEm: '2026-12-11', titulo: 'QA Pleno', empresa: 'X' },
      'gupy:4': { status: 'descartada', motivo: 'idade: publicada há 900 dias', vistaEm: '2026-12-11', titulo: 'QA', empresa: 'Y' },
    },
  });
  anexarTracker(caminhos.tracker, [alta], '2026-12-11');
  servidor = criarPainel({
    caminhos,
    obterConfig: () => ({ cfg, origem: join(dir, 'config', 'busca.yml') }),
    obterCvs: () => CVS,
    obterCvsBase: () => Object.values(CVS),
    varrer: async ({ log }) => {
      log('🔎 Buscando na Fonte falsa...');
      await new Promise((r) => { liberarVarredura = r; });
      return { execucao: { novas: 0, descartadas: [], requisicoes: 0, doCache: 0, erros: [] }, avaliadasAgora: [], noTracker: 0 };
    },
  });
  await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
  porta = servidor.address().port;
});

after(() => {
  servidor?.close();
  rmSync(dir, { recursive: true, force: true });
});

/** Requisição com controle total dos cabeçalhos (Host e Origin incluídos). */
function req({ metodo = 'GET', caminho = '/', host, origem, corpo, tipo = 'application/json' }) {
  return new Promise((resolve, reject) => {
    const headers = { Host: host ?? `127.0.0.1:${porta}` };
    if (origem) headers.Origin = origem;
    if (corpo !== undefined) headers['Content-Type'] = tipo;
    const r = request({ host: '127.0.0.1', port: porta, method: metodo, path: caminho, headers }, (res) => {
      const partes = [];
      res.on('data', (c) => partes.push(c));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, texto: Buffer.concat(partes).toString('utf8') }));
    });
    r.on('error', reject);
    if (corpo !== undefined) r.write(typeof corpo === 'string' ? corpo : JSON.stringify(corpo));
    r.end();
  });
}
const origemOk = () => `http://127.0.0.1:${porta}`;

test('painel: serve a página com CSP e cabeçalhos de segurança', async () => {
  const r = await req({});
  assert.equal(r.status, 200);
  assert.match(r.texto, /<title>career-ops \/\/ BR/);
  assert.match(r.headers['content-security-policy'], /default-src 'self'/);
  assert.equal(r.headers['x-frame-options'], 'DENY');
  assert.equal((await req({ caminho: '/painel.js' })).status, 200);
  assert.equal((await req({ caminho: '/fonts/dm-sans.woff2' })).headers['content-type'], 'font/woff2');
});

test('painel: só entrega arquivos da lista fixa', async () => {
  for (const caminho of ['/../package.json', '/%2e%2e/package.json', '/br/painel/servidor.mjs', '/data/vagas.json', '/cv-geral.md']) {
    assert.equal((await req({ caminho })).status, 404, caminho);
  }
});

test('painel: recusa Host diferente (DNS rebinding)', async () => {
  assert.equal((await req({ host: 'evil.example:80' })).status, 421);
  assert.equal((await req({ host: `localhost:${porta}` })).status, 200);
});

test('painel: dados juntam avaliações, status do tracker e descartes', async () => {
  const r = await req({ caminho: '/api/dados' });
  assert.equal(r.status, 200);
  const d = JSON.parse(r.texto);
  assert.deepEqual(d.vagas.map((v) => [v.chave, v.status, v.noTracker]), [['gupy:1', 'avaliada', true], ['gupy:2', 'avaliada', false]]);
  assert.ok(d.vagas[0].nota >= d.vagas[1].nota);
  assert.deepEqual(d.descartes, { senioridade: 1, idade: 1 });
  assert.equal(d.totalDescartadas, 2);
  assert.equal(d.ultimaVarredura, '2026-12-11');
  assert.deepEqual(d.frentes.map((f) => f.id), ['qa', 'agtech', 'agricola']);
});

test('painel: POST sem Origin ou de outro site é recusado (CSRF)', async () => {
  assert.equal((await req({ metodo: 'POST', caminho: '/api/status', corpo: { chave: 'gupy:1', status: 'aplicada' } })).status, 403);
  assert.equal((await req({ metodo: 'POST', caminho: '/api/status', origem: 'https://evil.example', corpo: { chave: 'gupy:1', status: 'aplicada' } })).status, 403);
  assert.equal(parseTracker(readFileSync(caminhos.tracker, 'utf8')).linhas[0].status, 'avaliada');
});

test('painel: POST exige JSON válido', async () => {
  assert.equal((await req({ metodo: 'POST', caminho: '/api/status', origem: origemOk(), corpo: 'chave=x', tipo: 'application/x-www-form-urlencoded' })).status, 415);
  assert.equal((await req({ metodo: 'POST', caminho: '/api/status', origem: origemOk(), corpo: '{quebrado' })).status, 400);
});

test('painel: muda status no tracker; vaga fora do tracker entra nele', async () => {
  let r = await req({ metodo: 'POST', caminho: '/api/status', origem: origemOk(), corpo: { chave: 'gupy:1', status: 'aplicada' } });
  assert.equal(r.status, 200);
  r = await req({ metodo: 'POST', caminho: '/api/status', origem: origemOk(), corpo: { chave: 'gupy:2', status: 'aplicada' } });
  assert.equal(r.status, 200);
  const linhas = parseTracker(readFileSync(caminhos.tracker, 'utf8')).linhas;
  assert.deepEqual(linhas.map((l) => [l.id, l.status]), [['gupy:1', 'aplicada'], ['gupy:2', 'aplicada']]);
  const d = montarDados({ caminhos, cfg });
  assert.ok(d.vagas.every((v) => v.noTracker));
});

test('painel: status inválido, vaga inexistente ou descartada dão erro claro', async () => {
  const post = (corpo) => req({ metodo: 'POST', caminho: '/api/status', origem: origemOk(), corpo });
  assert.equal((await post({ chave: 'gupy:1', status: 'contratado' })).status, 400);
  assert.equal((await post({ chave: 'gupy:999', status: 'aplicada' })).status, 404);
  assert.equal((await post({ chave: 'gupy:3', status: 'aplicada' })).status, 404);
  assert.equal((await post({ status: 'aplicada' })).status, 400);
});

test('painel: varredura transmite o log ao vivo e não roda duas ao mesmo tempo', async () => {
  const primeira = req({ metodo: 'POST', caminho: '/api/varredura', origem: origemOk(), corpo: {} });
  while (!liberarVarredura) await new Promise((r) => setTimeout(r, 10));
  const segunda = await req({ metodo: 'POST', caminho: '/api/varredura', origem: origemOk(), corpo: {} });
  assert.equal(segunda.status, 409);
  liberarVarredura();
  const r = await primeira;
  assert.equal(r.status, 200);
  assert.match(r.headers['content-type'], /ndjson/);
  const eventos = r.texto.trim().split('\n').map((l) => JSON.parse(l));
  assert.deepEqual(eventos.map((e) => e.tipo), ['log', 'fim']);
  assert.equal(eventos[0].texto, '🔎 Buscando na Fonte falsa...');
});

test('painel: prepara o kit de candidatura e grava em data/candidaturas', async () => {
  const r = await req({ caminho: '/api/candidatura?chave=gupy%3A1' });
  assert.equal(r.status, 200);
  const kit = JSON.parse(r.texto);
  assert.equal(kit.chave, 'gupy:1');
  assert.ok(kit.blocos.some((b) => b.id === 'porque'));
  assert.match(readFileSync(join(dir, 'candidaturas', 'gupy-1.md'), 'utf8'), /^# Candidatura: Analista de QA Júnior/);
  assert.equal((await req({ caminho: '/api/candidatura?chave=gupy%3A999' })).status, 404);
  assert.equal((await req({ caminho: '/api/candidatura?chave=gupy%3A3' })).status, 404); // descartada
});

test('painel: gera o texto do perfil Gupy', async () => {
  const r = await req({ caminho: '/api/perfil-gupy' });
  assert.equal(r.status, 200);
  const p = JSON.parse(r.texto);
  assert.ok(p.secoes.length >= 5);
  assert.ok(Array.isArray(p.avisos));
});

test('painel: link do perfil só é exposto se for https em *.gupy.io', () => {
  const c = structuredClone(cfg);
  c.gupy.perfil_url = 'https://cresolcarreiras.gupy.io/candidates/profile';
  assert.equal(montarDados({ caminhos, cfg: c }).perfilUrl, c.gupy.perfil_url);
  c.gupy.perfil_url = 'javascript:alert(1)';
  assert.equal(montarDados({ caminhos, cfg: c }).perfilUrl, null);
  c.gupy.perfil_url = 'https://gupy.io.evil.example/x';
  assert.equal(montarDados({ caminhos, cfg: c }).perfilUrl, null);
});

test('painel: colar uma vaga avalia e devolve o resumo', async () => {
  const corpo = JSON.stringify({ modo: 'vaga', vaga: { titulo: 'Analista de QA Júnior', empresa: 'Acme', local: 'Remoto', url: 'https://www.linkedin.com/jobs/view/4999999999/', texto: 'Postman e Jira.' } });
  const r = await req({ metodo: 'POST', caminho: '/api/colar', origem: `http://127.0.0.1:${porta}`, corpo });
  assert.equal(r.status, 200);
  const j = JSON.parse(r.texto);
  assert.equal(j.avaliadas[0].chave, 'colado:linkedin-4999999999');
  const v = montarDados({ caminhos, cfg }).vagas.find((x) => x.chave === 'colado:linkedin-4999999999');
  assert.equal(v.site, 'LinkedIn');
  assert.equal(v.descricao, 'Postman e Jira.');
  assert.equal(montarDados({ caminhos, cfg }).vagas.find((x) => x.chave === 'gupy:1').descricao, undefined);
});

test('painel: colar lista inválida, sem título ou de outra origem é recusado', async () => {
  const o = `http://127.0.0.1:${porta}`;
  assert.equal((await req({ metodo: 'POST', caminho: '/api/colar', origem: o, corpo: JSON.stringify({ modo: 'lista', texto: 'nada aqui' }) })).status, 422);
  assert.equal((await req({ metodo: 'POST', caminho: '/api/colar', origem: o, corpo: JSON.stringify({ modo: 'vaga', vaga: { titulo: ' ' } }) })).status, 400);
  assert.equal((await req({ metodo: 'POST', caminho: '/api/colar', origem: o, corpo: JSON.stringify({ modo: 'x' }) })).status, 400);
  assert.equal((await req({ metodo: 'POST', caminho: '/api/colar', origem: 'http://evil.example', corpo: JSON.stringify({ modo: 'lista', texto: 'a | b | c' }) })).status, 403);
});

test('celular: rotas desligadas sem o modo celular', async () => {
  const r = await req({ caminho: '/api/celular/ping', host: 'qualquer:1' });
  assert.equal(r.status, 404);
});
