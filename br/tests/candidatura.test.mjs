import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCv, anoFinal, evidencias } from '../cv.mjs';
import { gerarPerfilGupy, juntarPeriodos, unirExperiencias } from '../perfil-gupy.mjs';
import { prepararCandidatura, kitEmMarkdown } from '../candidatura.mjs';
import { avaliarVaga } from '../nota.mjs';
import { normalizar } from '../texto.mjs';
import { cfgExemplo, vaga } from './helpers.mjs';

const CV_GERAL = `# Fulano de Tal

**Localização:** Pelotas/RS
**CNH:** categoria B, com carro próprio

## Perfil

Organizado e proativo.

## Experiência

### Vistoriador de Imóveis
2026

- Vistorias com relatórios fotográficos.

### Empresa QA
**Estagiário em QA**
2024–2025

- Projetos com Jira, Postman e K6.

### Empresa Agro
**Inspetor Agrícola**
2022

- Visitas técnicas em engenhos.

## Escolaridade

- Análise e Desenvolvimento de Sistemas, Faculdade X, 2023–2027 (em andamento)
- Técnico em Agropecuária, Escola Y, 2018

## Cursos e certificados

- Dominando o Jira (Udemy, 2024)
- Testes Exploratórios (Udemy, 2024)

## Competências técnicas

Jira, Postman, K6, testes exploratórios.
`;
const CV_AGRO = CV_GERAL
  .replace('**Inspetor Agrícola**\n2022', '**Inspetor Agrícola**\n2022 e 2026')
  .replace('- Visitas técnicas em engenhos.', '- Visitas técnicas em engenhos.\n- Suporte ao software para operadores.');

test('cv: lê nome, contatos, perfil, experiências, escolaridade, cursos e competências', () => {
  const cv = parseCv(CV_GERAL);
  assert.equal(cv.nome, 'Fulano de Tal');
  assert.equal(cv.contatos.cnh, 'categoria B, com carro próprio');
  assert.equal(cv.perfil, 'Organizado e proativo.');
  assert.deepEqual(cv.experiencias.map((e) => [e.cargo, e.empresa, e.periodo, e.itens.length]), [
    ['Vistoriador de Imóveis', null, '2026', 1],
    ['Estagiário em QA', 'Empresa QA', '2024–2025', 1],
    ['Inspetor Agrícola', 'Empresa Agro', '2022', 1],
  ]);
  assert.equal(cv.escolaridade.length, 2);
  assert.equal(cv.cursos.length, 2);
  assert.deepEqual(cv.competencias, ['Jira', 'Postman', 'K6', 'testes exploratórios']);
});

test('cv: ano final e evidências citam frases do próprio CV', () => {
  assert.equal(anoFinal('2018–2022'), 2022);
  assert.equal(anoFinal('2022 e 2026'), 2026);
  assert.equal(anoFinal('sem data'), 0);
  const ev = evidencias(parseCv(CV_GERAL), (t) => t.includes('jira'));
  assert.deepEqual(ev, ['Como Estagiário em QA na Empresa QA (2024–2025): projetos com Jira, Postman e K6.', 'Fiz o curso Dominando o Jira (Udemy, 2024).']);
});

test('perfil: períodos se juntam sem perder anos; conflito real gera aviso', () => {
  assert.deepEqual(juntarPeriodos('2022', '2022 e 2026'), { periodo: '2022 e 2026', conflito: false });
  assert.deepEqual(juntarPeriodos('2022 e 2026', '2022'), { periodo: '2022 e 2026', conflito: false });
  assert.deepEqual(juntarPeriodos('2019', '2021'), { periodo: '2019 / 2021', conflito: true });
  const { avisos } = unirExperiencias([parseCv(CV_GERAL), parseCv(CV_GERAL.replace('2024–2025', '2023'))]);
  assert.equal(avisos.length, 1);
  assert.match(avisos[0], /períodos diferentes/);
});

test('perfil: une os dois CVs, sem repetir itens, mais recente primeiro', () => {
  const p = gerarPerfilGupy([CV_GERAL, CV_AGRO]);
  const exp = p.secoes.find((s) => s.titulo.startsWith('Experiências')).campos;
  const valor = (rotulo) => exp.find((c) => c.rotulo === rotulo).valor;
  assert.equal(valor('2. Cargo'), 'Inspetor Agrícola'); // 2022 e 2026 vem antes de 2024–2025
  assert.equal(valor('2. Período'), '2022 e 2026');
  assert.equal(valor('2. Descrição'), 'Visitas técnicas em engenhos.\nSuporte ao software para operadores.');
  assert.match(valor('1. Empresa'), /sem empresa no CV/);
  assert.equal(p.avisos.length, 0);
  const resumo = p.secoes[0].campos[0].valor;
  assert.match(resumo, /^Organizado e proativo\./);
  assert.match(resumo, /Cursando: Análise e Desenvolvimento de Sistemas, Faculdade X, 2023–2027\./);
  assert.match(resumo, /CNH categoria B, com carro próprio/);
});

test('perfil: todo item de experiência, curso e formação gerado existe nos CVs', () => {
  const p = gerarPerfilGupy([CV_GERAL, CV_AGRO]);
  const fonte = normalizar(CV_GERAL + CV_AGRO);
  for (const s of p.secoes.filter((x) => !x.titulo.startsWith('Sobre'))) {
    for (const c of s.campos) {
      if (c.valor.startsWith('(sem empresa')) continue;
      for (const linha of c.valor.split(/\n|, /)) assert.ok(fonte.includes(normalizar(linha)), `não está no CV: ${linha}`);
    }
  }
});

const cfg = cfgExemplo();
const CVS = { 'cv-geral.md': CV_GERAL, 'cv-agro.md': CV_AGRO };
function kitPara(extra) {
  const v = vaga(extra);
  const aval = avaliarVaga(v, cfg, CVS);
  return prepararCandidatura({ vaga: v, aval, cvMd: CVS[aval.cv], cfg });
}

test('kit: responde "Sim" só com evidência do CV, na grafia do CV', () => {
  const kit = kitPara({ titulo: 'Analista de QA Júnior', descricao: 'Jira, Postman, Cypress e Selenium.' });
  const jira = kit.blocos.find((b) => b.rotulo === 'Experiência com Jira?');
  assert.equal(jira.texto, 'Sim. Como Estagiário em QA na Empresa QA (2024–2025): projetos com Jira, Postman e K6.');
  assert.equal(jira.dica, 'Também no CV: Fiz o curso Dominando o Jira (Udemy, 2024).');
  assert.ok(kit.blocos.some((b) => b.rotulo === 'Experiência com Postman?'));
  assert.ok(!kit.blocos.some((b) => /Experiência com (selenium|cypress)/i.test(b.rotulo)));
});

test('kit: lacunas ficam num bloco honesto, sem resposta inventada', () => {
  const kit = kitPara({ titulo: 'Analista de QA Júnior', descricao: 'Jira, Cypress e Selenium.' });
  const lacunas = kit.blocos.find((b) => b.id === 'lacunas');
  assert.equal(lacunas.rotulo, 'A vaga cita, mas o seu CV não tem: selenium e cypress');
  assert.equal(lacunas.texto, '[Se perguntarem, responda com honestidade.]');
});

test('kit: motivação e salário ficam para você completar', () => {
  const kit = kitPara({ titulo: 'Analista de QA Júnior', empresa: 'Acme', descricao: 'Jira.' });
  const porque = kit.blocos.find((b) => b.id === 'porque');
  assert.match(porque.texto, /^Tenho interesse na vaga de Analista de QA Júnior na Acme porque \[complete/);
  assert.match(porque.texto, /experiência prática com Jira, principalmente como Estagiário em QA na Empresa QA\.$/);
  assert.equal(kit.blocos.find((b) => b.id === 'salario').texto, '[Defina o seu valor. O sistema não sugere número.]');
});

test('kit: CNH só aparece quando a vaga pede mobilidade', () => {
  const base = { titulo: 'Técnico Agrícola', modelo: 'presencial', cidade: 'Pelotas', estado: 'Rio Grande do Sul', frentesBusca: ['agricola'] };
  const sem = kitPara({ ...base, descricao: 'Atendimento a produtores rurais.' });
  const com = kitPara({ ...base, descricao: 'Atendimento a produtores rurais. Necessário CNH B e disponibilidade para viagens.' });
  assert.ok(!sem.blocos.some((b) => b.id === 'mobilidade'));
  assert.equal(com.blocos.find((b) => b.id === 'mobilidade').texto, 'Sim. CNH categoria B, com carro próprio.');
  assert.equal(com.cv, 'cv-agro.md');
});

test('kit: checklist traz os alertas da vaga e o markdown reforça que nada é enviado', () => {
  const kit = kitPara({ titulo: 'Analista de QA Júnior', descricao: 'Jira. Inglês fluente.' });
  assert.ok(kit.checklist.includes('Atenção: pede inglês fluente/avançado.'));
  const md = kitEmMarkdown(kit);
  assert.match(md, /Nada é enviado automaticamente/);
  assert.match(md, /- \[ \] Depois de enviar, marque a vaga como "aplicada" no painel\./);
});
