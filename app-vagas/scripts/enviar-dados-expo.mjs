#!/usr/bin/env node
// Envia src/dados-pessoais.json para o projeto na Expo como variáveis secretas
// (ambiente "preview", usado pelo perfil "pessoal" do eas.json).
//
//   npm run dados:expo
//
// A Expo aceita no máximo 32 KiB por variável secreta: o JSON vai compactado
// (brotli) e dividido em partes VAGAS_DADOS_1..N. O metro.config.js junta as
// partes durante o build. Nada disso vai para o git.

import { brotliCompressSync, constants } from 'node:zlib';
import { mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';

const app = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const MAX = 30_000;
const MAX_PARTES = 6;

const json = readFileSync(join(app, 'src', 'dados-pessoais.json'));
const comp = brotliCompressSync(json, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } });
const n = Math.ceil(comp.length / MAX);
if (n > MAX_PARTES) throw new Error(`dados grandes demais (${comp.length} bytes compactados)`);

const dir = join(tmpdir(), `vagas-dados-${process.pid}`);
mkdirSync(dir, { recursive: true });

function eas(args, silencioso = false) {
  const r = spawnSync(`npx eas-cli@latest ${args.join(' ')}`, { cwd: app, stdio: silencioso ? 'ignore' : 'inherit', shell: true, env: { ...process.env, CI: '1' } });
  return r.status === 0;
}

try {
  for (let i = 0; i < MAX_PARTES; i++) {
    const nome = `VAGAS_DADOS_${i + 1}`;
    if (i < n) {
      const arq = join(dir, `${i + 1}.bin`);
      writeFileSync(arq, comp.subarray(i * MAX, (i + 1) * MAX));
      if (!eas(['env:create', '--name', nome, '--type', 'file', '--value', `"${arq}"`, '--environment', 'preview', '--visibility', 'secret', '--force', '--non-interactive'])) {
        throw new Error(`falhou ao enviar ${nome}`);
      }
    } else {
      // Remove partes que sobraram de um envio anterior maior (ignora se não existir).
      eas(['env:delete', '--variable-name', nome, '--variable-environment', 'preview', '--non-interactive'], true);
    }
  }
  console.log(`✓ dados enviados para a Expo: ${json.length} bytes → ${comp.length} compactados, ${n} parte(s)`);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
