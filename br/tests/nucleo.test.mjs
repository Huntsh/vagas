// O app do celular importa estes módulos direto (o mesmo código do PC).
// Nenhum deles pode depender de Node (node:fs, node:crypto...) nem de arquivos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeGupyApiJob } from '../../providers/gupy.mjs';
import { normalizarVagaGupy } from '../gupy/seguranca.mjs';

const BR = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const NUCLEO = [
  'texto.mjs', 'datas.mjs', 'filtros.mjs', 'frentes.mjs', 'nota.mjs', 'cv.mjs', 'candidatura.mjs',
  'perfil.mjs', 'colado-texto.mjs', 'registro.mjs', 'gupy/seguranca.mjs', 'gupy/parser.mjs', 'gupy/busca.mjs',
];

function importsDe(arq) {
  const src = readFileSync(arq, 'utf8');
  return [...src.matchAll(/^\s*(?:import|export)\s[^'"]*?from\s+['"]([^'"]+)['"]/gm)].map((m) => m[1]);
}

test('núcleo: nenhum módulo usado pelo app depende de Node, nem indiretamente', () => {
  const vistos = new Set();
  const fila = NUCLEO.map((f) => join(BR, f));
  while (fila.length) {
    const arq = fila.pop();
    if (vistos.has(arq)) continue;
    vistos.add(arq);
    for (const esp of importsDe(arq)) {
      const onde = relative(BR, arq);
      assert.ok(!esp.startsWith('node:') && !/^(fs|path|crypto|os|http|https|url)$/.test(esp), `${onde} importa ${esp}`);
      assert.ok(esp.startsWith('.'), `${onde} importa pacote externo ${esp}`);
      fila.push(resolve(dirname(arq), esp));
    }
  }
  const fora = [...vistos].map((a) => relative(BR, a).split('\\').join('/')).filter((a) => !NUCLEO.includes(a));
  assert.deepEqual(fora, ['../lib/score-action.mjs']);
});

test('núcleo: regras de segurança da Gupy iguais às do career-ops', () => {
  const casos = JSON.parse(readFileSync(join(BR, 'tests/fixtures/gupy-resposta.json'), 'utf8')).data;
  const base = casos[0];
  casos.push(
    { ...base, isConfidentialCareerPage: true },
    { ...base, careerPageName: 'Empresa Confidencial' },
    { ...base, careerPageLogo: 'https://x/confidencial_logo.png' },
    { ...base, jobUrl: 'https://confidencial.gupy.io/job/1' },
    { ...base, jobUrl: 'http://empresa.gupy.io/job/1' },
    { ...base, jobUrl: 'https://gupy.io.evil.example/job' },
    { ...base, name: '  ' },
    null,
  );
  for (const c of casos) {
    const a = normalizeGupyApiJob(c);
    const b = normalizarVagaGupy(c);
    assert.equal(b === null, a === null, JSON.stringify(c)?.slice(0, 80));
    if (a) assert.deepEqual(b, { title: a.title, url: a.url, company: a.company });
  }
});
