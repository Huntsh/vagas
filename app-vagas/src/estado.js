// Estado do app: vagas, status, ajustes. Fica salvo no próprio telefone
// (expo-sqlite/kv-store). Na primeira abertura, parte dos dados embutidos:
// no APK pessoal, src/dados-pessoais.json (gerado do seu PC); no APK público,
// src/dados-publicos.json (sem dados), e a pessoa configura o próprio perfil.

import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import Storage from 'expo-sqlite/kv-store';
import embutidos from 'dados-embutidos'; // resolvido no metro.config.js
import {
  registrarNoStore, buscarGupyCom, montarConsultas, prepararCandidatura, gerarPerfilGupy, avaliarVaga,
  vagaColada, lerListaColada, substituirColada, dataLocal, hashTexto, STATUS,
} from './nucleo';

const CHAVE = 'vagas:estado:v1';
const PREFIXO_CACHE = 'vagas:gupy:';

export const PUBLICO = Boolean(embutidos.publico);
const CV_USUARIO = 'meu-cv.md';

/** Config e CVs efetivos: os embutidos ou, no app público, os do perfil da pessoa. */
export function configDoPerfil(perfil) {
  if (!PUBLICO || !perfil?.cv) return { cfg: embutidos.cfg, cvs: embutidos.cvs };
  const cfg = JSON.parse(JSON.stringify(embutidos.cfg));
  cfg.localizacao = { ...cfg.localizacao, estado: perfil.estado, cidades: perfil.cidades, remoto: perfil.remoto };
  for (const [id, f] of Object.entries(cfg.frentes)) {
    f.cv = CV_USUARIO;
    if (perfil.palavras?.[id]?.length) f.palavras_busca = perfil.palavras[id];
    if (Array.isArray(perfil.frentes) && !perfil.frentes.includes(id)) f.palavras_busca = [];
  }
  return { cfg, cvs: { [CV_USUARIO]: perfil.cv } };
}

function estadoInicial() {
  return {
    store: embutidos.store || { versao: 1, vagas: {} },
    status: embutidos.status || {},
    perfil: null,
    pendentes: [],
    ajustes: { pcUrl: '', codigo: '' },
    ultimaSync: null,
    ultimaBusca: null,
    embutidoEm: embutidos.geradoEm,
  };
}

/** Um APK novo (com dados mais novos do PC) junta o que ainda não estava no telefone. */
function juntarEmbutidos(salvo) {
  if (salvo.embutidoEm === embutidos.geradoEm) return salvo;
  const vagas = { ...salvo.store.vagas };
  for (const [chave, e] of Object.entries(embutidos.store?.vagas || {})) if (!vagas[chave]) vagas[chave] = e;
  return { ...salvo, store: { ...salvo.store, vagas }, status: { ...embutidos.status, ...salvo.status }, embutidoEm: embutidos.geradoEm };
}

/** Cache das respostas da Gupy no telefone (mesmo papel do data/cache/gupy do PC). */
const cacheGupy = {
  async ler(url, ttlMs, agora) {
    const bruto = await Storage.getItem(PREFIXO_CACHE + hashTexto(url));
    if (!bruto) return null;
    try {
      const { salvoEm, json } = JSON.parse(bruto);
      return agora - salvoEm <= ttlMs ? json : null;
    } catch {
      return null;
    }
  },
  async gravar(url, json, agora) {
    await Storage.setItem(PREFIXO_CACHE + hashTexto(url), JSON.stringify({ salvoEm: agora, json }));
  },
};

async function limparCacheVelho() {
  const ttl = (Number(embutidos.cfg.gupy?.cache_horas) || 6) * 3_600_000;
  const chaves = (await Storage.getAllKeys()).filter((k) => k.startsWith(PREFIXO_CACHE));
  for (const k of chaves) {
    try {
      const { salvoEm } = JSON.parse((await Storage.getItem(k)) || '{}');
      if (!salvoEm || Date.now() - salvoEm > ttl) await Storage.removeItem(k);
    } catch {
      await Storage.removeItem(k);
    }
  }
}

const Contexto = createContext(null);

export function ProvedorEstado({ children }) {
  const [estado, setEstado] = useState(null);
  const ref = useRef(null);
  ref.current = estado;
  const { cfg, cvs } = useMemo(() => configDoPerfil(estado?.perfil), [estado?.perfil]);
  const efetivo = useRef(null);
  efetivo.current = { cfg, cvs };

  useEffect(() => {
    (async () => {
      let salvo = null;
      try {
        const bruto = await Storage.getItem(CHAVE);
        salvo = bruto ? JSON.parse(bruto) : null;
      } catch {
        salvo = null;
      }
      setEstado(salvo ? juntarEmbutidos(salvo) : estadoInicial());
      limparCacheVelho().catch(() => {});
    })();
  }, []);

  // Grava com um pequeno atraso para não escrever a cada toque.
  useEffect(() => {
    if (!estado) return undefined;
    const t = setTimeout(() => { Storage.setItem(CHAVE, JSON.stringify(estado)).catch(() => {}); }, 300);
    return () => clearTimeout(t);
  }, [estado]);

  const atualizar = useCallback((fn) => setEstado((e) => fn(e)), []);

  const registrar = useCallback((vagas, opcoes = {}) => {
    const atual = ref.current;
    const store = { ...atual.store, vagas: { ...atual.store.vagas } };
    const r = registrarNoStore(store, vagas, { ...efetivo.current, hoje: dataLocal(), ...opcoes });
    atualizar((e) => ({ ...e, store }));
    return r;
  }, [atualizar]);

  const buscar = useCallback(async (log = () => {}) => {
    const { cfg: c } = efetivo.current;
    const consultas = montarConsultas(c);
    log(`Buscando na Gupy: ${consultas.length} consultas, com pausa entre elas…`);
    const r = await buscarGupyCom({ cfg: c, consultas, cache: cacheGupy, log });
    const reg = registrar(r.vagas);
    atualizar((e) => ({ ...e, ultimaBusca: new Date().toISOString() }));
    return { ...r, ...reg };
  }, [registrar, atualizar]);

  const colarVaga = useCallback((dados) => registrar([vagaColada(dados)], { substituir: substituirColada }), [registrar]);

  const colarLista = useCallback((texto) => {
    const lidas = lerListaColada(texto);
    if (!lidas.length) throw new Error('Nenhuma vaga reconhecida. Use uma por linha: Título | Empresa | Local | link');
    return { lidas: lidas.length, ...registrar(lidas.map((v) => vagaColada(v)), { substituir: substituirColada }) };
  }, [registrar]);

  const mudarStatus = useCallback((chave, status) => {
    if (!STATUS.includes(status)) return;
    atualizar((e) => ({
      ...e,
      status: { ...e.status, [chave]: status },
      pendentes: [...e.pendentes.filter((p) => p.chave !== chave), { chave, status, em: new Date().toISOString() }],
    }));
  }, [atualizar]);

  const salvarPerfil = useCallback((perfil) => {
    const novo = configDoPerfil(perfil);
    atualizar((e) => {
      const vagas = { ...e.store.vagas };
      for (const [chave, ent] of Object.entries(vagas)) {
        if (ent.status === 'avaliada' && ent.vaga) vagas[chave] = { ...ent, aval: avaliarVaga(ent.vaga, novo.cfg, novo.cvs) };
      }
      return { ...e, perfil, store: { ...e.store, vagas } };
    });
  }, [atualizar]);

  const salvarAjustes = useCallback((ajustes) => atualizar((e) => ({ ...e, ajustes: { ...e.ajustes, ...ajustes } })), [atualizar]);

  const sincronizar = useCallback(async (ajustesNovos = null) => {
    const atual = ref.current;
    const ajustes = { ...atual.ajustes, ...(ajustesNovos || {}) };
    if (ajustesNovos) atualizar((e) => ({ ...e, ajustes }));
    const base = String(ajustes.pcUrl || '').trim().replace(/\/+$/, '');
    if (!/^https?:\/\/[^/\s]+$/i.test(base)) throw new Error('Endereço do PC inválido. Exemplo: http://192.168.0.10:4321');
    if (!ajustes.codigo) throw new Error('Informe o código de pareamento que aparece no terminal do PC.');
    const ctrl = new AbortController();
    const prazo = setTimeout(() => ctrl.abort(), 30000);
    let resp;
    try {
      resp = await fetch(`${base}/api/celular/sincronizar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${String(ajustes.codigo).trim()}` },
        body: JSON.stringify({ vagas: atual.store.vagas, status: atual.pendentes }),
        signal: ctrl.signal,
      });
    } catch {
      throw new Error('Não encontrei o PC. Confira se o painel está rodando com --celular e se os dois estão no mesmo Wi-Fi.');
    } finally {
      clearTimeout(prazo);
    }
    const j = await resp.json().catch(() => ({}));
    if (!resp.ok) throw new Error(j.erro || `O PC respondeu ${resp.status}`);
    const enviados = new Set(atual.pendentes.map((p) => p.em));
    const novasNoCelular = Object.keys(j.vagas || {}).filter((c) => !atual.store.vagas[c]).length;
    atualizar((e) => {
      const vagas = { ...e.store.vagas };
      for (const [chave, entrada] of Object.entries(j.vagas || {})) {
        const local = vagas[chave];
        if (!local || (entrada.vaga?.fonte === 'colado' && local.status === 'avaliada' && substituirColada(entrada.vaga, local))) {
          vagas[chave] = entrada;
        }
      }
      return {
        ...e,
        store: { ...e.store, vagas },
        status: { ...e.status, ...j.status },
        // Mudanças feitas durante a sincronização continuam pendentes.
        pendentes: e.pendentes.filter((p) => !enviados.has(p.em)),
        ultimaSync: new Date().toISOString(),
      };
    });
    return { ...j, novasNoCelular, enviadas: Object.keys(atual.store.vagas).length };
  }, [atualizar]);

  const valor = useMemo(() => {
    if (!estado) return null;
    const minima = Number(cfg.nota?.tracker_minima ?? 60);
    const vagas = Object.entries(estado.store.vagas)
      .filter(([, e]) => e.status === 'avaliada' && e.vaga && e.aval)
      .map(([chave, e]) => ({
        chave,
        ...e.vaga,
        ...e.aval,
        vistaEm: e.vistaEm,
        status: estado.status[chave] || (e.aval.nota >= minima ? 'avaliada' : 'nova'),
      }))
      .sort((a, b) => b.nota - a.nota);
    const descartadas = Object.values(estado.store.vagas).filter((e) => e.status === 'descartada');
    return {
      ...estado,
      cfg,
      vagas,
      descartadas,
      buscar,
      colarVaga,
      colarLista,
      mudarStatus,
      salvarAjustes,
      salvarPerfil,
      sincronizar,
      publico: PUBLICO,
      cfgBase: embutidos.cfg,
      precisaConfigurar: PUBLICO && !estado.perfil?.cv,
      kit: (v) => {
        const e = estado.store.vagas[v.chave];
        return prepararCandidatura({ vaga: e.vaga, aval: e.aval, cvMd: cvs[e.aval.cv], cfg });
      },
      perfil: () => gerarPerfilGupy([...new Set(Object.values(cfg.frentes).map((f) => f.cv))].map((c) => cvs[c]).filter(Boolean)),
    };
  }, [estado, cfg, cvs, buscar, colarVaga, colarLista, mudarStatus, salvarAjustes, salvarPerfil, sincronizar]);

  return createElement(Contexto.Provider, { value: valor }, children);
}

export function useVagas() {
  return useContext(Contexto);
}
