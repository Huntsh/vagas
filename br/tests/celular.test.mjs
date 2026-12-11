import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { criarPainel } from '../painel/servidor.mjs';
import { codigoPareamento, codigoConfere } from '../painel/celular.mjs';
import { gravarStore, lerStore, parseTracker } from '../tracker.mjs';
import { avaliarVaga } from '../nota.mjs';
import { vagaColada } from '../colado-texto.mjs';
import { cfgExemplo, CVS, vaga } from './helpers.mjs';

const cfg = cfgExemplo();
const CODIGO = 'ABCD-EFGH-IJKL-MNOP';
let dir, caminhos, servidor, porta;

function entrada(extra) {
  const v = vaga(extra);
  return { status: 'avaliada', vistaEm: '2026-12-11', vaga: v, aval: avaliarVaga(v, cfg, CVS) };
}

before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'br-celular-'));
  caminhos = { vagas: join(dir, 'vagas.json'), tracker: join(dir, 'applications.md'), pipeline: join(dir, 'p.md'), relatorios: join(dir, 'r'), dados: dir };
  gravarStore(caminhos.vagas, { versao: 1, vagas: { 'gupy:1': entrada({ id: '1', titulo: 'Analista de QA Júnior', descricao: 'Jira.' }) } });
  servidor = criarPainel({ caminhos, obterConfig: () => ({ cfg, origem: dir }), obterCvs: () => CVS, celular: { codigo: CODIGO } });
  await new Promise((r) => servidor.listen(0, '127.0.0.1', r));
  porta = servidor.address().port;
});
after(() => { servidor?.close(); rmSync(dir, { recursive: true, force: true }); });

function req({ metodo = 'GET', caminho, codigo = CODIGO, corpo, host = '192.168.0.10:4321' }) {
  return new Promise((resolve, reject) => {
    const dados = corpo === undefined ? null : JSON.stringify(corpo);
    const r = request({
      host: '127.0.0.1', port: porta, method: metodo, path: caminho,
      headers: { Host: host, ...(codigo ? { Authorization: `Bearer ${codigo}` } : {}), ...(dados ? { 'Content-Type': 'application/json' } : {}) },
    }, (res) => { let t = ''; res.on('data', (c) => { t += c; }); res.on('end', () => resolve({ status: res.statusCode, texto: t })); });
    r.on('error', reject);
    if (dados) r.write(dados);
    r.end();
  });
}

test('celular: código gerado uma vez, comparado com segurança', () => {
  const arq = join(dir, 'celular.json');
  const c1 = codigoPareamento(arq);
  assert.match(c1, /^[A-Z0-9x]{4}(-[A-Z0-9x]{4}){3}$/i);
  assert.equal(codigoPareamento(arq), c1);
  assert.ok(existsSync(arq));
  assert.equal(codigoConfere(`Bearer ${c1}`, c1), true);
  assert.equal(codigoConfere('Bearer errado', c1), false);
  assert.equal(codigoConfere(undefined, c1), false);
});

test('celular: ping exige código; aceita Host da rede local', async () => {
  assert.equal((await req({ caminho: '/api/celular/ping' })).status, 200);
  assert.equal((await req({ caminho: '/api/celular/ping', codigo: null })).status, 401);
  assert.equal((await req({ caminho: '/api/celular/ping', codigo: 'XXXX-XXXX-XXXX-XXXX' })).status, 401);
});

test('celular: o resto do painel continua recusando Host de fora', async () => {
  assert.equal((await req({ caminho: '/api/dados' })).status, 421);
  assert.equal((await req({ caminho: '/' })).status, 421);
});

test('celular: sincroniza vagas novas e status (celular vence), devolve o estado do PC', async () => {
  const doCelular = entrada({ id: '9', titulo: 'Analista de Testes Júnior', descricao: 'Postman.' });
  const r = await req({
    metodo: 'POST', caminho: '/api/celular/sincronizar',
    corpo: {
      vagas: { 'gupy:9': doCelular, 'gupy:1': { status: 'descartada', motivo: 'x' }, 'lixo': { a: 1 } },
      status: [{ chave: 'gupy:9', status: 'aplicada', em: '2026-12-11T10:00:00Z' }, { chave: 'gupy:404', status: 'aplicada', em: 'x' }, { chave: 'gupy:1', status: 'inventado' }],
    },
  });
  assert.equal(r.status, 200);
  const j = JSON.parse(r.texto);
  assert.equal(j.recebidas, 1);
  assert.equal(j.aplicados, 1);
  assert.equal(j.ignorados, 2);
  assert.deepEqual(Object.keys(j.vagas).sort(), ['gupy:1', 'gupy:9']);
  assert.equal(j.vagas['gupy:1'].status, 'avaliada'); // o PC não aceita sobrescrever com outra coisa
  assert.equal(j.status['gupy:9'], 'aplicada');
  assert.equal(parseTracker(readFileSync(caminhos.tracker, 'utf8')).linhas.find((l) => l.id === 'gupy:9').status, 'aplicada');
});

test('celular: vaga colada com texto completo substitui a versão sem descrição', async () => {
  const curta = vagaColada({ titulo: 'Técnico Agrícola', empresa: 'Coop', local: 'Remoto', url: 'https://www.linkedin.com/jobs/view/4123456789/' }, '2026-12-11');
  const store = lerStore(caminhos.vagas);
  store.vagas['colado:linkedin-4123456789'] = { status: 'avaliada', vistaEm: '2026-12-11', vaga: curta, aval: avaliarVaga(curta, cfg, CVS) };
  gravarStore(caminhos.vagas, store);
  const longa = vagaColada({ titulo: 'Técnico Agrícola', empresa: 'Coop', local: 'Remoto', url: 'https://www.linkedin.com/jobs/view/4123456789/', texto: 'Atendimento a produtores rurais. '.repeat(10) }, '2026-12-11');
  const r = await req({ metodo: 'POST', caminho: '/api/celular/sincronizar', corpo: { vagas: { 'colado:linkedin-4123456789': { status: 'avaliada', vistaEm: '2026-12-11', vaga: longa, aval: avaliarVaga(longa, cfg, CVS) } }, status: [] } });
  assert.equal(JSON.parse(r.texto).recebidas, 1);
  assert.ok(lerStore(caminhos.vagas).vagas['colado:linkedin-4123456789'].vaga.descricao.length > 200);
});

test('celular: 5 códigos errados bloqueiam por um minuto', async () => {
  for (let i = 0; i < 5; i++) await req({ caminho: '/api/celular/ping', codigo: 'ERRADO' });
  assert.equal((await req({ caminho: '/api/celular/ping' })).status, 429);
});
