import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { limparUrl, idLinkedin, siteDaUrl, lerLocal, vagaColada, lerListaColada, registrarColadas } from '../colado.mjs';
import { filtroLocalizacao } from '../filtros.mjs';
import { lerStore } from '../tracker.mjs';
import { cfgExemplo, CVS } from './helpers.mjs';

const ALERTA = `Sua notificação de vaga para analista de qa
Novas vagas que correspondem às suas preferências.

Analista de QA Júnior
Empresa Alfa
Porto Alegre, RS (Remoto)
Candidatura simplificada
Ver vaga: https://www.linkedin.com/comm/jobs/view/4123456789/?trackingId=abc&refId=xyz

Técnico Agrícola
Cooperativa Beta · Pelotas, Rio Grande do Sul, Brasil (Presencial)
Há 2 dias
https://www.linkedin.com/comm/jobs/view/4123456790/?trk=eml
https://www.linkedin.com/comm/jobs/view/4123456790/?trk=botao

Ver todas as vagas https://www.linkedin.com/comm/jobs/search?keywords=qa
Cancelar inscrição`;

test('url: só http(s); LinkedIn vira link canônico sem rastreio', () => {
  assert.equal(limparUrl('https://www.linkedin.com/comm/jobs/view/4123456789/?trackingId=abc'), 'https://www.linkedin.com/jobs/view/4123456789/');
  assert.equal(limparUrl('https://br.linkedin.com/jobs/view/analista-de-qa-at-alfa-4123456789?trk=x'), 'https://www.linkedin.com/jobs/view/4123456789/');
  assert.equal(limparUrl('javascript:alert(1)'), '');
  assert.equal(limparUrl('não é link'), '');
  assert.equal(idLinkedin('https://www.linkedin.com/jobs/search/?currentJobId=4123456789'), '4123456789');
  assert.equal(siteDaUrl('https://www.agrobase.com.br/oportunidades/2026/12/x/'), 'Agrobase');
  assert.equal(siteDaUrl('https://vagas.empresa.com.br/1'), 'vagas.empresa.com.br');
});

test('local: cidade, UF e modelo em vários formatos', () => {
  assert.deepEqual(lerLocal('Pelotas, RS (Híbrido)'), { modelo: 'híbrido', modeloInformado: true, cidade: 'Pelotas', estado: 'Rio Grande do Sul' });
  assert.equal(lerLocal('Porto Alegre, Rio Grande do Sul, Brasil (Remoto)').modelo, 'remoto');
  assert.equal(lerLocal('Pelotas - RS').cidade, 'Pelotas');
  assert.equal(lerLocal('RS').cidade, '');
  assert.equal(lerLocal('São Paulo, SP').estado, 'São Paulo');
  assert.equal(lerLocal('Belém, para').estado, 'Pará');
  assert.equal(lerLocal('').modeloInformado, false);
  assert.equal(lerLocal('', 'Vaga 100% remoto para todo o Brasil').modelo, 'remoto');
});

test('alerta do LinkedIn: uma vaga por link, sem ruído e sem repetir', () => {
  const vagas = lerListaColada(ALERTA);
  assert.deepEqual(vagas.map((v) => [v.titulo, v.empresa, v.local]), [
    ['Analista de QA Júnior', 'Empresa Alfa', 'Porto Alegre, RS (Remoto)'],
    ['Técnico Agrícola', 'Cooperativa Beta', 'Pelotas, Rio Grande do Sul, Brasil (Presencial)'],
  ]);
});

test('lista com "|" e blocos sem link', () => {
  assert.deepEqual(lerListaColada('Técnico Agrícola | Coop X | Pelotas/RS | https://www.agrobase.com.br/oportunidades/2026/12/tecnico-agricola/\nQA Jr | Y | Remoto'), [
    { titulo: 'Técnico Agrícola', empresa: 'Coop X', local: 'Pelotas/RS', url: 'https://www.agrobase.com.br/oportunidades/2026/12/tecnico-agricola/' },
    { titulo: 'QA Jr', empresa: 'Y', local: 'Remoto', url: '' },
  ]);
  const blocos = lerListaColada('Analista de Campo\nAgro Z\nPelotas, RS\n\nAssistente de QA\nTech W · Brasil (Remoto)\n1 dia atrás');
  assert.deepEqual(blocos.map((v) => v.titulo), ['Analista de Campo', 'Assistente de QA']);
  assert.equal(blocos[1].empresa, 'Tech W');
  assert.deepEqual(lerListaColada('texto qualquer sem vaga'), []);
});

test('vaga colada: id estável por site e alerta de "sem descrição"', () => {
  const li = vagaColada({ titulo: 'QA', url: 'https://www.linkedin.com/comm/jobs/view/4123456789/?x=1' }, '2026-12-11');
  assert.equal(li.id, 'linkedin-4123456789');
  assert.equal(li.site, 'LinkedIn');
  assert.equal(li.semDescricao, true);
  assert.equal(li.publicadaEm, '2026-12-11');
  const agro = vagaColada({ titulo: 'Técnico', url: 'https://plataforma.agrobase.com.br/vaga/tecnico-agricola-pelotas' });
  assert.equal(agro.id, 'agrobase-tecnico-agricola-pelotas');
  const a = vagaColada({ titulo: 'Técnico Agrícola', empresa: 'Coop' });
  const b = vagaColada({ titulo: 'Tecnico agricola', empresa: 'COOP' });
  assert.equal(a.id, b.id);
  assert.equal(a.site, 'colada');
  assert.throws(() => vagaColada({ titulo: '  ' }), /título/);
});

test('filtro de local: modelo não informado fora de Pelotas explica o motivo', () => {
  const cfg = cfgExemplo();
  const v = vagaColada({ titulo: 'Técnico Agrícola', local: 'Passo Fundo, RS' });
  const r = filtroLocalizacao(v, cfg);
  assert.equal(r.aceita, false);
  assert.match(r.motivo, /modelo de trabalho não informado/);
  assert.equal(filtroLocalizacao(vagaColada({ titulo: 'Técnico Agrícola', local: 'Pelotas, RS' }), cfg).aceita, true);
});

test('registrar: avalia, descarta, ignora repetida e reavalia quando chega o texto', () => {
  const dir = mkdtempSync(join(tmpdir(), 'br-colado-'));
  const caminhos = { vagas: join(dir, 'vagas.json'), pipeline: join(dir, 'pipeline.md'), tracker: join(dir, 'applications.md'), relatorios: join(dir, 'reports') };
  const cfg = cfgExemplo();
  const hoje = '2026-12-11';
  try {
    const lidas = lerListaColada(ALERTA).map((v) => vagaColada(v, hoje));
    const r1 = registrarColadas({ vagas: lidas, cfg, cvs: CVS, caminhos, hoje });
    assert.equal(r1.avaliadas.length, 2);
    assert.ok(r1.avaliadas.every((x) => x.aval.alertas.some((a) => /sem descrição/.test(a))));
    assert.ok(r1.avaliadas.every((x) => x.aval.provisoria && !x.aval.destaque));

    const r2 = registrarColadas({ vagas: lidas, cfg, cvs: CVS, caminhos, hoje });
    assert.equal(r2.repetidas.length, 2);
    assert.equal(r2.avaliadas.length, 0);

    const completa = vagaColada({
      titulo: 'Analista de QA Júnior', empresa: 'Empresa Alfa', local: 'Remoto',
      url: 'https://www.linkedin.com/jobs/view/4123456789/',
      texto: 'Buscamos QA júnior para testes manuais e de API com Postman, registro de bugs no Jira e versionamento com Git. '.repeat(3),
    }, hoje);
    const r3 = registrarColadas({ vagas: [completa], cfg, cvs: CVS, caminhos, hoje });
    assert.equal(r3.atualizadas.length, 1);
    const e = lerStore(caminhos.vagas).vagas['colado:linkedin-4123456789'];
    assert.ok(e.vaga.descricao.includes('Postman'));
    assert.ok(!e.aval.alertas.some((a) => /sem descrição/.test(a)));
    assert.equal(e.aval.provisoria, false);

    const fora = registrarColadas({ vagas: [vagaColada({ titulo: 'Técnico Agrícola', local: 'Cruz Alta, RS (Presencial)' }, hoje)], cfg, cvs: CVS, caminhos, hoje });
    assert.equal(fora.descartadas.length, 1);
    assert.match(fora.descartadas[0].motivo, /^localização:/);

    const rel = readFileSync(join(dir, 'reports', `${hoje}.md`), 'utf8');
    assert.match(rel, /vagas coladas por você \(nenhum site foi acessado\)/);
    assert.match(rel, /Analista de QA Júnior/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
