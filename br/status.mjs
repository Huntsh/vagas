#!/usr/bin/env node
// Atualiza o status de uma candidatura em data/applications.md.
//   npm run status -- <# ou ID> <status>
//   ex.: npm run status -- 3 aplicada   |   npm run status -- gupy:12920492 entrevista

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { CAMINHOS } from './config.mjs';
import { atualizarStatus, STATUS } from './tracker.mjs';

const [alvo, status] = process.argv.slice(2);
if (!alvo || !status) {
  console.error(`Uso: npm run status -- <# ou ID> <status>\nStatus: ${STATUS.join(', ')}`);
  process.exit(2);
}
if (!existsSync(CAMINHOS.tracker)) {
  console.error('data/applications.md ainda não existe. Rode `npm run varredura` primeiro.');
  process.exit(1);
}
try {
  writeFileSync(CAMINHOS.tracker, atualizarStatus(readFileSync(CAMINHOS.tracker, 'utf8'), alvo, status));
  console.log(`✓ ${alvo} → ${status.toLowerCase()}`);
} catch (err) {
  console.error(`✗ ${err.message}`);
  process.exit(1);
}
