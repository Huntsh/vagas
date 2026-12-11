import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { executarVarredura, carregarCvs, dataLocal } from '../varredura.mjs';
import { parseTracker } from '../tracker.mjs';
import { cfgExemplo, CVS, vaga } from './helpers.mjs';

function caminhosEm(dir) {
  return {
    cacheGupy: join(dir, 'cache'), vagas: join(dir, 'vagas.json'), pipeline: join(dir, 'pipeline.md'),
    tracker: join(dir, 'applications.md'), relatorios: join(dir, 'reports'),
  };
}

const VAGAS = [
  vaga({ id: '1', titulo: 'Analista de QA Júnior', descricao: 'Postman, Jira e Git.' }),
  vaga({ id: '2', titulo: 'QA Pleno', descricao: 'Cypress' }),
  vaga({ id: '3', titulo: 'Técnico Agrícola', modelo: 'presencial', cidade: 'Pelotas', estado: 'Rio Grande do Sul', descricao: 'Produtores rurais. CNH B.', frentesBusca: ['agricola'] }),
  vaga({ id: '4', titulo: 'Técnico Agrícola', modelo: 'presencial', cidade: 'Canguçu', estado: 'Rio Grande do Sul', frentesBusca: ['agricola'] }),
  vaga({ id: '5', titulo: 'Analista de Suporte', descricao: 'Suporte a e-commerce. Superior completo. Inglês fluente.', frentesBusca: ['agtech'] }),
];

const fonteFalsa = (vagas) => ({ falsa: { nome: 'Fonte falsa', buscar: async () => ({ vagas, requisicoes: 2, doCache: 1, erros: ['"x" (remoto), página 1: HTTP 500'] }) } });

test('varredura: filtra, avalia, grava pipeline/tracker/relatório e não repete vagas', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'br-varredura-'));
  try {
    const caminhos = caminhosEm(dir);
    const r = await executarVarredura({ cfg: cfgExemplo(), cvs: CVS, fontes: fonteFalsa(VAGAS), caminhos, hoje: '2026-12-11', log: () => {} });
    assert.equal(r.execucao.novas, 5);
    assert.deepEqual(r.execucao.descartadas.map((d) => d.motivo), [
      'senioridade: pleno', 'localização: presencial fora das cidades aceitas (Canguçu/Rio Grande do Sul)',
    ]);
    assert.deepEqual(r.avaliadasAgora.map((i) => i.vaga.id), ['1', '3', '5']); // ordenado pela nota

    const tracker = parseTracker(readFileSync(caminhos.tracker, 'utf8')).linhas;
    // a vaga 5 (suporte sem contexto agro, com alertas) fica abaixo de 60% e não entra no tracker
    assert.deepEqual(tracker.map((l) => l.id), ['gupy:1', 'gupy:3']);
    assert.ok(r.avaliadasAgora.find((i) => i.vaga.id === '5').aval.nota < 60);

    const pipeline = readFileSync(caminhos.pipeline, 'utf8');
    assert.equal((pipeline.match(/^- \[x\]/gm) || []).length, 3);

    const rel = readFileSync(r.arqRelatorio, 'utf8');
    assert.match(rel, /^# Varredura de vagas: 2026-12-11/);
    assert.match(rel, /Avaliadas hoje: \*\*3\*\*/);
    assert.match(rel, /descartadas: 1 por senioridade, 1 por localização/);
    assert.match(rel, /## ⭐ Destaques/);
    assert.match(rel, /HTTP 500/);
    assert.ok(rel.indexOf('Analista de QA Júnior') < rel.indexOf('Analista de Suporte'));
    assert.match(rel, /CV base: `cv-agro.md`/);

    // segunda execução no mesmo dia com as mesmas vagas: nada novo, relatório mantém as 3
    const r2 = await executarVarredura({ cfg: cfgExemplo(), cvs: CVS, fontes: fonteFalsa(VAGAS), caminhos, hoje: '2026-12-11', log: () => {} });
    assert.equal(r2.execucao.novas, 0);
    assert.equal(parseTracker(readFileSync(caminhos.tracker, 'utf8')).linhas.length, 2);
    assert.match(readFileSync(r2.arqRelatorio, 'utf8'), /Avaliadas hoje: \*\*3\*\*/);

    // dia seguinte: relatório novo só com o que é novo
    const r3 = await executarVarredura({ cfg: cfgExemplo(), cvs: CVS, fontes: fonteFalsa([...VAGAS, vaga({ id: '6', titulo: 'Estágio em QA', tipo: 'vacancy_type_internship' })]), caminhos, hoje: '2026-12-12', log: () => {} });
    assert.equal(r3.execucao.novas, 1);
    assert.equal(r3.itensHoje.length, 1);
    assert.ok(existsSync(join(caminhos.relatorios, '2026-12-12.md')));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('varredura: sem vagas novas gera relatório vazio sem quebrar', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'br-varredura-'));
  try {
    const r = await executarVarredura({ cfg: cfgExemplo(), cvs: CVS, fontes: fonteFalsa([]), caminhos: caminhosEm(dir), hoje: '2026-12-11', log: () => {} });
    const rel = readFileSync(r.arqRelatorio, 'utf8');
    assert.match(rel, /Nenhuma vaga em destaque hoje/);
    assert.match(rel, /Nenhuma vaga nova hoje/);
    assert.equal(existsSync(caminhosEm(dir).tracker), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('varredura: CV base ausente pede para copiar o exemplo', () => {
  const dir = mkdtempSync(join(tmpdir(), 'br-cv-'));
  try {
    assert.throws(() => carregarCvs(cfgExemplo(), dir), /Copie cv-geral\.example\.md para cv-geral\.md/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('dataLocal: formato AAAA-MM-DD no fuso local', () => {
  assert.equal(dataLocal(new Date(2026, 0, 5, 23, 30)), '2026-01-05');
});
