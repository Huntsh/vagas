// Grava o kit de candidatura no PC (data/candidaturas/). O app do celular guarda no próprio telefone.

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { kitEmMarkdown } from './candidatura.mjs';

/** Grava o kit em data/candidaturas/<fonte>-<id>.md e devolve o caminho. */
export function gravarKit(dirDados, kit) {
  const dir = join(dirDados, 'candidaturas');
  mkdirSync(dir, { recursive: true });
  const arq = join(dir, `${kit.chave.replace(/[^a-z0-9]+/gi, '-')}.md`);
  writeFileSync(arq, kitEmMarkdown(kit));
  return arq;
}
