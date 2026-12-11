import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  chaveVaga, separarNovas, lerStore, gravarStore, linhaPipeline, anexarPipeline,
  parseTracker, anexarTracker, atualizarStatus, celula,
} from '../tracker.mjs';
import { vaga } from './helpers.mjs';

const aval = { frente: 'qa', nota: 85, recomendacao: 'Vale aplicar', marcacoes: [] };

function comPasta(fn) {
  const dir = mkdtempSync(join(tmpdir(), 'br-tracker-'));
  try { return fn(dir); } finally { rmSync(dir, { recursive: true, force: true }); }
}

test('dedup: separa só vagas não vistas, por fonte:ID', () => {
  const store = { versao: 1, vagas: { 'gupy:1': {} } };
  const novas = separarNovas([vaga({ id: '1' }), vaga({ id: '2' }), vaga({ id: '2' }), vaga({ id: '3' })], store);
  assert.deepEqual(novas.map(chaveVaga), ['gupy:2', 'gupy:3']);
});

test('dedup: o mesmo ID em outra fonte não é duplicata', () => {
  const store = { versao: 1, vagas: { 'gupy:1': {} } };
  assert.equal(separarNovas([vaga({ fonte: 'linkedin', id: '1' })], store).length, 1);
});

test('store: grava e relê; arquivo ausente vira store vazio', () => comPasta((dir) => {
  const arq = join(dir, 'vagas.json');
  assert.deepEqual(lerStore(arq), { versao: 1, vagas: {} });
  gravarStore(arq, { versao: 1, vagas: { 'gupy:9': { status: 'avaliada' } } });
  assert.equal(lerStore(arq).vagas['gupy:9'].status, 'avaliada');
}));

test('pipeline: linha no formato do career-ops, sem "|" solto nos campos', () => {
  const l = linhaPipeline(vaga({ id: '7', titulo: 'QA | Júnior', publicadaEm: '2026-12-01' }), aval);
  assert.equal(l, '- [x] https://x.gupy.io/job/1 | Empresa X | QA / Júnior | Remoto | posted: 2026-12-01 | note: gupy:7 · qa · 85%');
});

test('pipeline: cria o arquivo com cabeçalho e anexa por varredura', () => comPasta((dir) => {
  const arq = join(dir, 'pipeline.md');
  anexarPipeline(arq, ['- [x] a'], '2026-12-11');
  anexarPipeline(arq, ['- [x] b'], '2026-12-12');
  anexarPipeline(arq, [], '2026-12-13');
  const md = readFileSync(arq, 'utf8');
  assert.equal(md.match(/# Pipeline/g).length, 1);
  assert.match(md, /## Varredura 2026-12-11\n\n- \[x\] a\n/);
  assert.match(md, /## Varredura 2026-12-12\n\n- \[x\] b\n/);
  assert.doesNotMatch(md, /2026-12-13/);
}));

test('tracker: cria com cabeçalho, numera e não duplica pelo ID', () => comPasta((dir) => {
  const arq = join(dir, 'applications.md');
  assert.equal(anexarTracker(arq, [{ vaga: vaga({ id: '1' }), aval }, { vaga: vaga({ id: '2' }), aval }], '2026-12-11'), 2);
  assert.equal(anexarTracker(arq, [{ vaga: vaga({ id: '2' }), aval }, { vaga: vaga({ id: '3' }), aval }], '2026-12-12'), 1);
  const { linhas, maxNum } = parseTracker(readFileSync(arq, 'utf8'));
  assert.equal(maxNum, 3);
  assert.deepEqual(linhas.map((l) => [l.num, l.id, l.status, l.nota]), [
    [1, 'gupy:1', 'avaliada', '85%'], [2, 'gupy:2', 'avaliada', '85%'], [3, 'gupy:3', 'avaliada', '85%'],
  ]);
}));

test('tracker: preserva status editado à mão ao anexar novas linhas', () => comPasta((dir) => {
  const arq = join(dir, 'applications.md');
  anexarTracker(arq, [{ vaga: vaga({ id: '1' }), aval }], '2026-12-11');
  writeFileSync(arq, atualizarStatus(readFileSync(arq, 'utf8'), '1', 'aplicada'));
  anexarTracker(arq, [{ vaga: vaga({ id: '2' }), aval }], '2026-12-12');
  const { linhas } = parseTracker(readFileSync(arq, 'utf8'));
  assert.deepEqual(linhas.map((l) => l.status), ['aplicada', 'avaliada']);
}));

test('status: muda pelo # ou pelo ID e valida o valor', () => {
  const md = [
    '| # | Data | Empresa | Vaga | Frente | Nota | Status | ID | Link | Notas |',
    '|---|---|---|---|---|---|---|---|---|---|',
    '| 1 | 2026-12-11 | A | QA | qa | 85% | avaliada | gupy:10 | [abrir](u) | x |',
    '| 2 | 2026-12-11 | B | QA | qa | 70% | avaliada | gupy:20 | [abrir](u) | y |',
  ].join('\n');
  const a = parseTracker(atualizarStatus(md, '2', 'Entrevista')).linhas;
  assert.deepEqual(a.map((l) => l.status), ['avaliada', 'entrevista']);
  const b = parseTracker(atualizarStatus(md, 'gupy:10', 'recusada')).linhas;
  assert.deepEqual(b.map((l) => l.status), ['recusada', 'avaliada']);
  assert.throws(() => atualizarStatus(md, '1', 'contratado'), /status inválido "contratado"/);
  assert.throws(() => atualizarStatus(md, '99', 'aplicada'), /nenhuma linha/);
});

test('celula: remove quebras de linha e "|"', () => {
  assert.equal(celula('a | b\n c'), 'a / b c');
});
