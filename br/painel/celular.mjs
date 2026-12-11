// Sincronização com o app do celular (npm run painel -- --celular).
//
// Só existe quando você liga o modo celular. As rotas /api/celular/* exigem o
// código de pareamento (Authorization: Bearer <código>), gravado em
// data/celular.json (fora do git). A página do painel continua só no PC.
//
// Protocolo (o app chama, o PC responde):
//   POST /api/celular/sincronizar
//     { vagas: { 'fonte:id': entrada }, status: [{ chave, status, em }] }
//   → { vagas: {...store do PC...}, status: { chave: status }, geradoEm }
// O app manda o que encontrou e as mudanças de status que fez; o PC junta e
// devolve tudo. Mudança de status feita no celular vence (é a mais recente).

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { networkInterfaces } from 'node:os';
import { lerStore, gravarStore, parseTracker, STATUS } from '../tracker.mjs';
import { substituirColada } from '../colado-texto.mjs';

/** Código de pareamento: criado uma vez e reaproveitado (troque apagando data/celular.json). */
export function codigoPareamento(arquivo) {
  if (existsSync(arquivo)) {
    const { codigo } = JSON.parse(readFileSync(arquivo, 'utf8'));
    if (typeof codigo === 'string' && codigo.length >= 16) return codigo;
  }
  const bruto = randomBytes(12).toString('base64url').replace(/[-_]/g, 'x').toUpperCase().slice(0, 16);
  const codigo = bruto.match(/.{4}/g).join('-');
  mkdirSync(dirname(arquivo), { recursive: true });
  writeFileSync(arquivo, JSON.stringify({ codigo, criadoEm: new Date().toISOString() }, null, 1));
  return codigo;
}

export function codigoConfere(cabecalho, codigo) {
  const m = /^Bearer\s+(.+)$/.exec(String(cabecalho || ''));
  if (!m) return false;
  const a = Buffer.from(m[1].trim());
  const b = Buffer.from(codigo);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Endereços IPv4 da rede local, para mostrar no terminal. */
export function enderecosLocais() {
  return Object.values(networkInterfaces()).flat()
    .filter((i) => i && i.family === 'IPv4' && !i.internal)
    .map((i) => i.address);
}

const entradaValida = (e) => e && typeof e === 'object'
  && ((e.status === 'avaliada' && e.vaga && e.aval && typeof e.vaga.titulo === 'string')
    || (e.status === 'descartada' && typeof e.motivo === 'string'));

/**
 * Junta o que veio do celular no store e no tracker do PC.
 * @param mudarStatus (chave, status) → aplica no tracker do PC
 */
export function sincronizar({ caminhos, corpo, mudarStatus }) {
  const store = lerStore(caminhos.vagas);
  let recebidas = 0;
  const vagas = corpo?.vagas && typeof corpo.vagas === 'object' ? corpo.vagas : {};
  for (const [chave, e] of Object.entries(vagas)) {
    if (!/^[a-z]+:[\w.-]+$/i.test(chave) || !entradaValida(e)) continue;
    const atual = store.vagas[chave];
    const melhor = atual && e.status === 'avaliada' && e.vaga.fonte === 'colado' && substituirColada(e.vaga, atual);
    if (!atual || melhor) {
      store.vagas[chave] = e;
      recebidas++;
    }
  }
  if (recebidas) gravarStore(caminhos.vagas, store);

  const aplicados = [];
  const ignorados = [];
  const mudancas = Array.isArray(corpo?.status) ? [...corpo.status] : [];
  mudancas.sort((a, b) => String(a?.em).localeCompare(String(b?.em)));
  for (const m of mudancas) {
    if (!m || typeof m.chave !== 'string' || !STATUS.includes(m.status)) { ignorados.push(m?.chave); continue; }
    try {
      mudarStatus(m.chave, m.status);
      aplicados.push(m.chave);
    } catch {
      ignorados.push(m.chave);
    }
  }

  const tracker = existsSync(caminhos.tracker) ? parseTracker(readFileSync(caminhos.tracker, 'utf8')).linhas : [];
  return {
    vagas: lerStore(caminhos.vagas).vagas,
    status: Object.fromEntries(tracker.map((l) => [l.id, l.status])),
    recebidas,
    aplicados: aplicados.length,
    ignorados: ignorados.length,
    geradoEm: new Date().toISOString(),
  };
}
