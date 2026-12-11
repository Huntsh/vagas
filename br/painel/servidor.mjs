#!/usr/bin/env node
// Painel local do career-ops-br: npm run painel → http://127.0.0.1:4321
//
// Só escuta em 127.0.0.1. Recusa requisições cujo Host não seja o do painel
// (proteção contra DNS rebinding) e POSTs cujo Origin seja outro site (CSRF).
// Arquivos estáticos vêm de uma lista fixa: nada de caminho vindo da URL.
// Nunca envia candidatura: só lê data/, muda status no tracker e roda a varredura.

import { createServer } from 'node:http';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CAMINHOS, RAIZ, carregarConfig } from '../config.mjs';
import { lerStore, parseTracker, atualizarStatus, anexarTracker, STATUS, localTexto } from '../tracker.mjs';
import { executarVarredura, carregarCvs, dataLocal } from '../varredura.mjs';
import { isMainModule } from '../../lib/is-main-module.mjs';
import { prepararCandidatura } from '../candidatura.mjs';
import { gravarKit } from '../candidatura-arquivo.mjs';
import { gerarPerfilGupy, lerCvsBase } from '../perfil-gupy.mjs';
import { lerListaColada, vagaColada, registrarColadas } from '../colado.mjs';
import { codigoPareamento, codigoConfere, enderecosLocais, sincronizar } from './celular.mjs';

const AQUI = dirname(fileURLToPath(import.meta.url));
const PUBLICO = join(AQUI, 'public');

const ESTATICOS = {
  '/': [join(PUBLICO, 'index.html'), 'text/html; charset=utf-8'],
  '/painel.css': [join(PUBLICO, 'painel.css'), 'text/css; charset=utf-8'],
  '/painel.js': [join(PUBLICO, 'painel.js'), 'text/javascript; charset=utf-8'],
  '/fonts/space-grotesk.woff2': [join(RAIZ, 'fonts', 'space-grotesk-latin.woff2'), 'font/woff2'],
  '/fonts/space-grotesk-ext.woff2': [join(RAIZ, 'fonts', 'space-grotesk-latin-ext.woff2'), 'font/woff2'],
  '/fonts/dm-sans.woff2': [join(RAIZ, 'fonts', 'dm-sans-latin.woff2'), 'font/woff2'],
  '/fonts/dm-sans-ext.woff2': [join(RAIZ, 'fonts', 'dm-sans-latin-ext.woff2'), 'font/woff2'],
};

const CABECALHOS_SEGURANCA = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'",
};

/** Monta o JSON que o painel exibe, juntando data/vagas.json e o status do tracker. */
export function montarDados({ caminhos = CAMINHOS, cfg }) {
  const store = lerStore(caminhos.vagas);
  const tracker = existsSync(caminhos.tracker) ? parseTracker(readFileSync(caminhos.tracker, 'utf8')).linhas : [];
  const porId = new Map(tracker.map((l) => [l.id, l]));

  const vagas = [];
  const descartes = {};
  let totalDescartadas = 0;
  let ultima = null;
  for (const [chave, e] of Object.entries(store.vagas)) {
    if (e.vistaEm && (!ultima || e.vistaEm > ultima)) ultima = e.vistaEm;
    if (e.status === 'descartada') {
      totalDescartadas++;
      const cat = String(e.motivo || 'outro').split(':')[0];
      descartes[cat] = (descartes[cat] || 0) + 1;
      continue;
    }
    if (e.status !== 'avaliada' || !e.vaga || !e.aval) continue;
    const { vaga, aval } = e;
    const linha = porId.get(chave);
    vagas.push({
      chave,
      titulo: vaga.titulo,
      empresa: vaga.empresa,
      url: vaga.url,
      fonte: vaga.fonte,
      site: vaga.site || (vaga.fonte === 'gupy' ? 'Gupy' : null),
      local: localTexto(vaga),
      modelo: vaga.modelo,
      cidade: vaga.cidade,
      estado: vaga.estado,
      // Só as vagas coladas levam o texto (para o botão "Atualizar texto").
      descricao: vaga.fonte === 'colado' ? vaga.descricao : undefined,
      semDescricao: Boolean(vaga.semDescricao),
      publicadaEm: vaga.publicadaEm,
      prazo: vaga.prazo,
      vistaEm: e.vistaEm,
      ...aval,
      status: linha?.status || 'avaliada',
      noTracker: Boolean(linha),
      trackerNum: linha?.num ?? null,
    });
  }
  vagas.sort((a, b) => b.nota - a.nota);

  const relatorios = existsSync(caminhos.relatorios)
    ? readdirSync(caminhos.relatorios).filter((f) => /^\d{4}-\d{2}-\d{2}\.md$/.test(f)).sort().reverse()
    : [];

  return {
    geradoEm: new Date().toISOString(),
    ultimaVarredura: ultima,
    destaque: Number(cfg.nota?.destaque ?? 80),
    perfilUrl: /^https:\/\/[a-z0-9-]+\.gupy\.io\//.test(cfg.gupy?.perfil_url || '') ? cfg.gupy.perfil_url : null,
    trackerMinima: Number(cfg.nota?.tracker_minima ?? 60),
    status: STATUS,
    frentes: Object.entries(cfg.frentes).map(([id, f]) => ({ id, nome: f.nome, cv: f.cv, pesos: f.pesos })),
    vagas,
    descartes,
    totalDescartadas,
    relatorios,
  };
}

/**
 * Muda o status de uma vaga. Se ela ainda não está no tracker (nota abaixo
 * do mínimo), entra nele primeiro: quem decide aplicar é você.
 */
export function mudarStatus({ caminhos = CAMINHOS }, chave, status) {
  if (!STATUS.includes(status)) throw new ErroHttp(400, `status inválido: ${status}`);
  const store = lerStore(caminhos.vagas);
  const e = store.vagas[chave];
  if (!e || e.status !== 'avaliada') throw new ErroHttp(404, `vaga ${chave} não encontrada`);
  const md = existsSync(caminhos.tracker) ? readFileSync(caminhos.tracker, 'utf8') : '';
  if (!parseTracker(md).linhas.some((l) => l.id === chave)) {
    anexarTracker(caminhos.tracker, [{ vaga: e.vaga, aval: e.aval }], dataLocal());
  }
  writeFileSync(caminhos.tracker, atualizarStatus(readFileSync(caminhos.tracker, 'utf8'), chave, status));
  return { chave, status };
}

class ErroHttp extends Error {
  constructor(codigo, mensagem) {
    super(mensagem);
    this.codigo = codigo;
  }
}

function lerCorpoJson(req, limite = 10_000) {
  return new Promise((resolve, reject) => {
    if (!/^application\/json\b/.test(req.headers['content-type'] || '')) {
      reject(new ErroHttp(415, 'use Content-Type: application/json'));
      return;
    }
    let tam = 0;
    const partes = [];
    req.on('data', (c) => {
      tam += c.length;
      if (tam > limite) {
        reject(new ErroHttp(413, 'corpo grande demais'));
        req.destroy();
      } else partes.push(c);
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(partes).toString('utf8') || '{}'));
      } catch {
        reject(new ErroHttp(400, 'JSON inválido'));
      }
    });
    req.on('error', reject);
  });
}

function enviarJson(res, codigo, corpo) {
  res.writeHead(codigo, { ...CABECALHOS_SEGURANCA, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(corpo));
}

/**
 * Cria o servidor do painel. Dependências injetáveis para teste.
 */
export function criarPainel({
  caminhos = CAMINHOS,
  obterConfig = () => carregarConfig(),
  obterCvs = (cfg) => carregarCvs(cfg),
  obterCvsBase = (cfg) => lerCvsBase(cfg),
  varrer = executarVarredura,
  celular = null, // { codigo } liga as rotas /api/celular/* (modo celular)
} = {}) {
  let varrendo = false;
  let falhasCodigo = 0;
  let bloqueadoAte = 0;

  const servidor = createServer(async (req, res) => {
    try {
      const porta = servidor.address()?.port;

      // Rotas do app do celular: chegam pela rede local (outro Host), então a
      // proteção é o código de pareamento, não o Host. Só existem no modo celular.
      if (req.url.startsWith('/api/celular/')) {
        if (!celular) throw new ErroHttp(404, 'modo celular desligado; rode npm run painel -- --celular');
        if (Date.now() < bloqueadoAte) throw new ErroHttp(429, 'muitas tentativas com código errado; espere um minuto');
        if (!codigoConfere(req.headers.authorization, celular.codigo)) {
          if (++falhasCodigo >= 5) { bloqueadoAte = Date.now() + 60_000; falhasCodigo = 0; }
          throw new ErroHttp(401, 'código de pareamento inválido');
        }
        falhasCodigo = 0;
        const caminho = req.url.split('?')[0];
        if (req.method === 'GET' && caminho === '/api/celular/ping') {
          enviarJson(res, 200, { ok: true, nome: 'career-ops-br' });
          return;
        }
        if (req.method === 'POST' && caminho === '/api/celular/sincronizar') {
          const corpo = await lerCorpoJson(req, 30_000_000);
          enviarJson(res, 200, sincronizar({ caminhos, corpo, mudarStatus: (chave, st) => mudarStatus({ caminhos }, chave, st) }));
          return;
        }
        throw new ErroHttp(404, 'rota do celular não encontrada');
      }

      const hostsOk = new Set([`127.0.0.1:${porta}`, `localhost:${porta}`]);
      if (!hostsOk.has(req.headers.host || '')) throw new ErroHttp(421, 'host não permitido');

      const url = new URL(req.url, `http://${req.headers.host}`);

      if (req.method === 'GET' && ESTATICOS[url.pathname]) {
        const [arq, tipo] = ESTATICOS[url.pathname];
        res.writeHead(200, { ...CABECALHOS_SEGURANCA, 'Content-Type': tipo, 'Cache-Control': 'no-cache' });
        res.end(readFileSync(arq));
        return;
      }

      if (req.method === 'POST') {
        const origem = req.headers.origin;
        if (!origem || !hostsOk.has(origem.replace(/^http:\/\//, ''))) throw new ErroHttp(403, 'origem não permitida');
      }

      if (req.method === 'GET' && url.pathname === '/api/dados') {
        const { cfg } = obterConfig();
        enviarJson(res, 200, montarDados({ caminhos, cfg }));
        return;
      }

      if (req.method === 'GET' && url.pathname === '/api/candidatura') {
        const chave = url.searchParams.get('chave') || '';
        const e = lerStore(caminhos.vagas).vagas[chave];
        if (!e || e.status !== 'avaliada') throw new ErroHttp(404, `vaga ${chave} não encontrada`);
        const { cfg } = obterConfig();
        const cvs = obterCvs(cfg);
        const kit = prepararCandidatura({ vaga: e.vaga, aval: e.aval, cvMd: cvs[e.aval.cv], cfg });
        const arq = gravarKit(caminhos.dados ?? dirname(caminhos.vagas), kit);
        enviarJson(res, 200, { ...kit, arquivo: relative(RAIZ, arq).replace(/\\/g, '/') });
        return;
      }

      if (req.method === 'GET' && url.pathname === '/api/perfil-gupy') {
        const { cfg } = obterConfig();
        const cvs = obterCvsBase(cfg);
        if (!cvs.length) throw new ErroHttp(404, 'nenhum CV base encontrado (cv-geral.md / cv-agro.md)');
        enviarJson(res, 200, gerarPerfilGupy(cvs));
        return;
      }

      if (req.method === 'POST' && url.pathname === '/api/status') {
        const { chave, status } = await lerCorpoJson(req);
        if (typeof chave !== 'string' || typeof status !== 'string') throw new ErroHttp(400, 'informe chave e status');
        enviarJson(res, 200, mudarStatus({ caminhos }, chave, status));
        return;
      }

      if (req.method === 'POST' && url.pathname === '/api/colar') {
        const corpo = await lerCorpoJson(req, 120_000);
        const { cfg } = obterConfig();
        const cvs = obterCvs(cfg);
        let entrada;
        if (corpo.modo === 'vaga' && corpo.vaga && typeof corpo.vaga === 'object') {
          entrada = [corpo.vaga];
        } else if (corpo.modo === 'lista' && typeof corpo.texto === 'string') {
          entrada = lerListaColada(corpo.texto);
          if (!entrada.length) throw new ErroHttp(422, 'nenhuma vaga reconhecida; use uma por linha: Título | Empresa | Local | link');
        } else {
          throw new ErroHttp(400, 'use modo "vaga" (com vaga) ou "lista" (com texto)');
        }
        let vagas;
        try {
          vagas = entrada.slice(0, 100).map((v) => vagaColada(
            Object.fromEntries(['titulo', 'empresa', 'local', 'url', 'texto'].map((k) => [k, typeof v[k] === 'string' ? v[k] : ''])),
          ));
        } catch (err) {
          throw new ErroHttp(400, err.message);
        }
        const reg = registrarColadas({ vagas, cfg, cvs, caminhos });
        const resumo = ({ vaga, aval }) => ({ chave: `${vaga.fonte}:${vaga.id}`, titulo: vaga.titulo, empresa: vaga.empresa, nota: aval.nota, provisoria: Boolean(aval.provisoria) });
        enviarJson(res, 200, {
          lidas: vagas.length,
          avaliadas: reg.avaliadas.map(resumo),
          atualizadas: reg.atualizadas.map(resumo),
          descartadas: reg.descartadas.map(({ vaga, motivo }) => ({ titulo: vaga.titulo, empresa: vaga.empresa, motivo })),
          repetidas: reg.repetidas.map(({ chave, vaga, entrada: e }) => ({ chave, titulo: vaga.titulo, empresa: vaga.empresa, status: e.status })),
          noTracker: reg.noTracker,
        });
        return;
      }

      if (req.method === 'POST' && url.pathname === '/api/varredura') {
        await lerCorpoJson(req);
        if (varrendo) throw new ErroHttp(409, 'já existe uma varredura em andamento');
        varrendo = true;
        // Resposta em NDJSON: uma linha por evento, para o painel mostrar o log ao vivo.
        res.writeHead(200, { ...CABECALHOS_SEGURANCA, 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store' });
        const evento = (obj) => res.write(`${JSON.stringify(obj)}\n`);
        try {
          const { cfg, origem } = obterConfig();
          const cvs = obterCvs(cfg);
          const r = await varrer({
            cfg, cvs, caminhos, origemConfig: origem.slice(RAIZ.length + 1).replace(/\\/g, '/'),
            log: (texto) => evento({ tipo: 'log', texto: String(texto).trim() }),
          });
          evento({
            tipo: 'fim',
            novas: r.execucao.novas,
            avaliadas: r.avaliadasAgora.length,
            descartadas: r.execucao.descartadas.length,
            noTracker: r.noTracker,
            requisicoes: r.execucao.requisicoes,
            doCache: r.execucao.doCache,
            erros: r.execucao.erros,
          });
        } catch (err) {
          evento({ tipo: 'erro', mensagem: err.message });
        } finally {
          varrendo = false;
          res.end();
        }
        return;
      }

      throw new ErroHttp(404, 'não encontrado');
    } catch (err) {
      const codigo = err instanceof ErroHttp ? err.codigo : 500;
      if (codigo === 500) console.error(err);
      if (!res.headersSent) enviarJson(res, codigo, { erro: err.message });
      else res.end();
    }
  });
  return servidor;
}

if (isMainModule(import.meta.url)) {
  const porta = Number(process.env.PAINEL_PORTA) || 4321;
  const modoCelular = process.argv.includes('--celular');
  const celular = modoCelular ? { codigo: codigoPareamento(join(CAMINHOS.dados, 'celular.json')) } : null;
  const servidor = criarPainel({ celular });
  servidor.listen(porta, modoCelular ? '0.0.0.0' : '127.0.0.1', () => {
    console.log(`◆ Painel career-ops-br no ar: http://127.0.0.1:${porta}`);
    if (!modoCelular) {
      console.log('  (só acessível deste computador · Ctrl+C para encerrar)');
      return;
    }
    console.log('');
    console.log('📱 Modo celular ligado. No app Vagas → Ajustes → Sincronizar com o PC:');
    for (const ip of enderecosLocais()) console.log(`   endereço: http://${ip}:${porta}`);
    console.log(`   código:   ${celular.codigo}`);
    console.log('   (a página do painel continua só neste PC; o celular só acessa a sincronização)');
    console.log('   Se o Windows perguntar, permita o Node.js apenas em redes PRIVADAS.');
  });
}
