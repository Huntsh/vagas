// career-ops // BR: lógica do painel.
// Todo texto que vem das vagas entra via textContent (nunca innerHTML), então
// um título de vaga malicioso não consegue injetar código na página.

const SVG = 'http://www.w3.org/2000/svg';
const COR_FRENTE = { qa: '#38e8ff', agtech: '#a26bff', agricola: '#a8ff60' };
const ROTULO_COMPONENTE = { cv: 'CV', titulo: 'Título', nivel: 'Nível', local: 'Local' };
const COR_COMPONENTE = { cv: '#38e8ff', titulo: '#a26bff', nivel: '#ffc857', local: '#a8ff60' };
const FILTROS_SALVOS = 'career-ops-br:filtros';

const estado = {
  dados: null,
  filtros: { frente: 'todas', notaMin: 0, status: null, busca: '', ordem: 'nota' },
  aberta: null,
  focoAnterior: null,
  modalAberto: false,
  focoAntesModal: null,
  varrendo: false,
};

// ── Utilitários ──────────────────────────────────────────────────────────

/** Cria elemento: h('div', { class: 'x', onclick }, 'texto', filho). Strings viram nós de texto. */
function h(tag, attrs = {}, ...filhos) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'estilo') for (const [p, val] of Object.entries(v)) el.style.setProperty(p, val);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const f of filhos.flat()) if (f !== null && f !== undefined && f !== false) el.append(f instanceof Node ? f : document.createTextNode(String(f)));
  return el;
}
function s(tag, attrs = {}, ...filhos) {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  for (const f of filhos) el.append(f instanceof Node ? f : document.createTextNode(String(f)));
  return el;
}
const $ = (sel) => document.querySelector(sel);
const normalizar = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const reduzMovimento = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function corNota(n) {
  if (n >= 80) return '#a8ff60';
  if (n >= 60) return '#38e8ff';
  if (n >= 40) return '#ffc857';
  return '#ff5c7a';
}
function dataBr(iso) {
  if (!iso) return '—';
  const [a, m, d] = iso.split('-');
  return `${d}/${m}/${a}`;
}
function nomeFrente(id) {
  return estado.dados?.frentes.find((f) => f.id === id)?.nome || id;
}
function curtoFrente(id) {
  return { qa: 'QA', agtech: 'Agtech', agricola: 'Agrícola' }[id] || id;
}

function contar(el, alvo, sufixo = '') {
  if (reduzMovimento()) { el.textContent = `${alvo}${sufixo}`; return; }
  const ini = performance.now();
  const dur = 900;
  const passo = (t) => {
    const p = Math.min(1, (t - ini) / dur);
    const e = 1 - (1 - p) ** 3;
    el.textContent = `${Math.round(alvo * e)}${sufixo}`;
    if (p < 1) requestAnimationFrame(passo);
  };
  requestAnimationFrame(passo);
}

function toast(texto, erro = false) {
  const t = h('div', { class: `toast${erro ? ' erro' : ''}`, role: erro ? 'alert' : 'status' }, texto);
  $('#toasts').append(t);
  setTimeout(() => t.remove(), 3800);
}

function anel(nota, grande = false) {
  const r = 26;
  const c = 2 * Math.PI * r;
  const arco = s('circle', { class: 'arco', cx: 32, cy: 32, r, fill: 'none', 'stroke-width': 5, 'stroke-linecap': 'round', 'stroke-dasharray': c, 'stroke-dashoffset': c });
  const el = h('div', { class: `anel${grande ? ' grande' : ''}`, estilo: { '--cor-nota': corNota(nota) }, role: 'img', 'aria-label': `Nota ${nota}%` },
    s('svg', { viewBox: '0 0 64 64', 'aria-hidden': 'true' },
      s('circle', { class: 'trilho-anel', cx: 32, cy: 32, r, fill: 'none', 'stroke-width': 5 }),
      arco),
    h('div', { class: 'valor-anel', 'aria-hidden': 'true' }, String(nota), h('small', {}, '%')));
  requestAnimationFrame(() => requestAnimationFrame(() => arco.setAttribute('stroke-dashoffset', c * (1 - nota / 100))));
  return el;
}

// ── API ──────────────────────────────────────────────────────────────────

async function api(caminho, corpo) {
  const opts = corpo === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) };
  const r = await fetch(caminho, opts);
  if (!r.ok) {
    const e = await r.json().catch(() => ({}));
    throw new Error(e.erro || `HTTP ${r.status}`);
  }
  return r;
}

async function carregar() {
  try {
    estado.dados = await (await api('/api/dados')).json();
    if (!estado.filtros.status) estado.filtros.status = [...estado.dados.status];
    atualizarSistema();
    renderTudo();
  } catch (err) {
    $('#estado-sistema').textContent = `erro: ${err.message}`;
    $('.pulso').classList.add('erro');
  }
}

function atualizarSistema(texto) {
  const pulso = $('.pulso');
  pulso.classList.toggle('ocupado', estado.varrendo);
  pulso.classList.remove('erro');
  if (texto) { $('#estado-sistema').textContent = texto; return; }
  const u = estado.dados?.ultimaVarredura;
  $('#estado-sistema').textContent = u ? `online · última varredura ${dataBr(u)}` : 'online · nenhuma varredura ainda';
}

// ── Render ───────────────────────────────────────────────────────────────

function renderTudo() {
  renderKpis();
  renderHistograma();
  renderFunil();
  renderControles();
  renderLista();
}

function renderKpis() {
  const { vagas, destaque, totalDescartadas, trackerMinima } = estado.dados;
  const n = vagas.length;
  const top = vagas.filter((v) => v.destaque).length;
  const media = n ? Math.round(vagas.reduce((a, v) => a + v.nota, 0) / n) : 0;
  const ativas = vagas.filter((v) => ['aplicada', 'entrevista'].includes(v.status)).length;
  const entrevistas = vagas.filter((v) => v.status === 'entrevista').length;
  const melhor = vagas[0];
  const kpis = [
    { rotulo: 'Vagas avaliadas', valor: n, detalhe: `${vagas.filter((v) => v.noTracker).length} no tracker (≥ ${trackerMinima}%)`, cor: '#38e8ff' },
    { rotulo: `Destaques ≥ ${destaque}%`, valor: top, detalhe: melhor ? `melhor: ${melhor.nota}%, ${melhor.empresa}` : '—', cor: '#a8ff60', classe: 'destaque' },
    { rotulo: 'Nota média', valor: media, sufixo: '%', detalhe: 'entre as vagas avaliadas', cor: '#a26bff' },
    { rotulo: 'Em andamento', valor: ativas, detalhe: `${entrevistas} em entrevista`, cor: '#ffc857' },
    { rotulo: 'Descartadas', valor: totalDescartadas, detalhe: 'senioridade, local, idade, teste', cor: '#ff5c7a' },
  ];
  const raiz = $('#kpis');
  raiz.replaceChildren();
  for (const k of kpis) {
    const valor = h('div', { class: 'valor' }, '0');
    raiz.append(h('div', { class: `vidro kpi ${k.classe || ''}`, estilo: { '--cor': k.cor } },
      h('div', { class: 'rotulo' }, k.rotulo), valor, h('div', { class: 'detalhe' }, k.detalhe), h('span', { class: 'barra-kpi', 'aria-hidden': 'true' })));
    contar(valor, k.valor, k.sufixo || '');
  }
}

function renderHistograma() {
  const { vagas, frentes, destaque } = estado.dados;
  const caixa = $('#histograma');
  const L = Math.max(320, Math.floor(caixa.clientWidth || 640));
  const A = Math.max(240, Math.floor(caixa.clientHeight || 240));
  const mE = 30, mB = 26, mT = 14;
  const larguraUtil = L - mE - 6;
  const faixas = Array.from({ length: 10 }, () => Object.fromEntries(frentes.map((f) => [f.id, 0])));
  for (const v of vagas) faixas[Math.min(9, Math.floor(v.nota / 10))][v.frente] += 1;
  const maior = Math.max(1, ...faixas.map((b) => Object.values(b).reduce((a, x) => a + x, 0)));
  const passo = Math.max(1, Math.ceil(maior / 4));
  const max = passo * 4; // eixo com marcações inteiras e iguais
  const bw = larguraUtil / 10;
  const y = (n) => A - mB - (n / max) * (A - mB - mT);

  const svg = s('svg', { width: L, height: A, viewBox: `0 0 ${L} ${A}`, role: 'img', 'aria-label': 'Histograma de notas por frente' });
  for (let i = 0; i <= 4; i++) {
    const val = passo * i;
    svg.append(s('line', { x1: mE, x2: L - 6, y1: y(val), y2: y(val), stroke: 'rgba(120,170,255,0.07)' }));
    svg.append(s('text', { class: 'eixo', x: mE - 8, y: y(val) + 3, 'text-anchor': 'end' }, String(val)));
  }
  faixas.forEach((b, i) => {
    let base = 0;
    for (const f of frentes) {
      const qtd = b[f.id];
      if (!qtd) continue;
      const y1 = y(base + qtd), y0 = y(base);
      const r = s('rect', { class: 'barra', x: mE + i * bw + 5, y: y1, width: bw - 10, height: Math.max(0, y0 - y1 - 1), rx: 4, fill: COR_FRENTE[f.id] || '#888', 'fill-opacity': 0.85 });
      r.style.setProperty('animation-delay', `${i * 40}ms`);
      r.append(s('title', {}, `${f.nome}: ${qtd} vaga(s) entre ${i * 10}% e ${i === 9 ? 100 : i * 10 + 9}%`));
      svg.append(r);
      base += qtd;
    }
    svg.append(s('text', { class: 'eixo', x: mE + i * bw + bw / 2, y: A - 8, 'text-anchor': 'middle' }, `${i * 10}`));
  });
  svg.append(s('line', { class: 'linha-base', x1: mE, x2: L - 6, y1: A - mB, y2: A - mB }));
  const xd = mE + (destaque / 100) * larguraUtil;
  svg.append(s('line', { class: 'linha-destaque', x1: xd, x2: xd, y1: mT - 4, y2: A - mB }));
  svg.append(s('text', { class: 'rotulo-destaque', x: xd + 6, y: mT + 6 }, `destaque ≥ ${destaque}%`));
  caixa.replaceChildren(svg);

  $('#legenda').replaceChildren(...frentes.map((f) =>
    h('span', {}, h('i', { estilo: { '--c': COR_FRENTE[f.id] || '#888' } }), f.nome)));
}

function barraLinha(nome, n, total, c1, c2) {
  return h('div', { class: 'barra-linha' },
    h('span', { class: 'nome' }, nome),
    h('span', { class: 'trilho' }, h('span', { class: 'enche', estilo: { width: `${total ? (n / total) * 100 : 0}%`, '--c1': c1, '--c2': c2 } })),
    h('span', { class: 'num' }, String(n)));
}

function renderFunil() {
  const { vagas, descartes } = estado.dados;
  const conta = (st) => vagas.filter((v) => v.status === st).length;
  const etapas = [
    ['avaliadas', vagas.length, '#38e8ff', '#a26bff'],
    ['no tracker', vagas.filter((v) => v.noTracker).length, '#38e8ff', '#a26bff'],
    ['aplicadas', conta('aplicada') + conta('entrevista'), '#38e8ff', '#a8ff60'],
    ['entrevistas', conta('entrevista'), '#a8ff60', '#a8ff60'],
    ['recusadas', conta('recusada'), '#ff5c7a', '#ff5c7a'],
  ];
  $('#funil').replaceChildren(...etapas.map(([n, q, a, b]) => barraLinha(n, q, vagas.length, a, b)));
  const tot = Object.values(descartes).reduce((a, b) => a + b, 0);
  const ent = Object.entries(descartes).sort((a, b) => b[1] - a[1]);
  $('#descartes').replaceChildren(...(ent.length ? ent.map(([c, q]) => barraLinha(c, q, tot, '#ff5c7a', '#ffc857')) : [h('p', { class: 'dica' }, 'Nenhum descarte ainda.')]));
}

function renderControles() {
  const { frentes, status } = estado.dados;
  const f = estado.filtros;

  const opcoes = [{ id: 'todas', nome: 'Todas' }, ...frentes.map((x) => ({ id: x.id, nome: curtoFrente(x.id) }))];
  $('#filtro-frente').replaceChildren(...opcoes.map((o) => h('button', {
    type: 'button', 'aria-pressed': String(f.frente === o.id), title: o.id === 'todas' ? 'Todas as frentes' : nomeFrente(o.id),
    onclick: () => { f.frente = o.id; salvarFiltros(); renderControles(); renderLista(); },
  }, o.nome)));

  $('#filtro-status').replaceChildren(...status.map((st) => h('button', {
    type: 'button', 'aria-pressed': String(f.status.includes(st)),
    onclick: () => {
      f.status = f.status.includes(st) ? f.status.filter((x) => x !== st) : [...f.status, st];
      salvarFiltros(); renderControles(); renderLista();
    },
  }, st)));

  $('#filtro-nota').value = f.notaMin;
  $('#saida-nota').textContent = `${f.notaMin}%`;
  $('#busca').value = f.busca;
  $('#ordem').value = f.ordem;
}

function vagasFiltradas() {
  const f = estado.filtros;
  const termo = normalizar(f.busca.trim());
  const lista = estado.dados.vagas.filter((v) =>
    (f.frente === 'todas' || v.frente === f.frente)
    && v.nota >= f.notaMin
    && f.status.includes(v.status)
    && (!termo || normalizar([v.titulo, v.empresa, v.local, ...v.motivos, ...v.faltas].join(' ')).includes(termo)));
  const ord = {
    nota: (a, b) => b.nota - a.nota,
    recente: (a, b) => String(b.publicadaEm || '').localeCompare(String(a.publicadaEm || '')) || b.nota - a.nota,
    empresa: (a, b) => a.empresa.localeCompare(b.empresa, 'pt-BR'),
  }[f.ordem];
  return lista.sort(ord);
}

function renderLista() {
  const lista = vagasFiltradas();
  const total = estado.dados.vagas.length;
  $('#contagem').textContent = `Vagas · ${lista.length} de ${total}`;
  const raiz = $('#lista');
  raiz.replaceChildren();
  $('#vazio').hidden = lista.length > 0;
  $('#vazio-texto').textContent = total === 0
    ? 'Nenhuma vaga avaliada ainda. Clique em "Executar varredura" para buscar.'
    : 'Nenhuma vaga com estes filtros.';
  lista.forEach((v, i) => raiz.append(card(v, i)));
}

function card(v, i) {
  const chips = [
    h('span', { class: 'chip frente' }, curtoFrente(v.frente)),
    h('span', { class: 'chip' }, v.local),
    h('span', { class: 'chip', title: 'CV base usado na avaliação' }, v.cv),
    v.fonte === 'colado' ? h('span', { class: 'chip', title: 'Vaga colada por você' }, `✎ ${v.site}`) : null,
    v.provisoria ? h('span', { class: 'chip aviso', title: 'Sem descrição: nota só pelo título' }, 'nota provisória') : null,
    ...v.marcacoes.map((m) => h('span', { class: 'chip aviso', title: m }, m.split(':')[0])),
  ];
  if (v.alertas.length) chips.push(h('span', { class: 'chip aviso' }, `${v.alertas.length} alerta${v.alertas.length > 1 ? 's' : ''}`));
  return h('button', {
    type: 'button',
    class: `card${v.destaque ? ' destaque' : ''}`,
    estilo: { '--cor-frente': COR_FRENTE[v.frente] || '#888', '--i': Math.min(i, 20) },
    'aria-label': `${v.titulo}, ${v.empresa}, nota ${v.nota}%, ${v.recomendacao}, status ${v.status}`,
    onclick: (ev) => abrirDetalhe(v.chave, ev.currentTarget),
  },
  anel(v.nota),
  h('div', {},
    h('h3', {}, v.titulo),
    h('div', { class: 'empresa' }, v.empresa),
    h('div', { class: 'chips' }, chips),
    h('div', { class: 'rec' }, v.recomendacao),
    h('div', { class: 'rodape-card' },
      h('span', { class: `status status-${v.status}` }, v.status),
      h('span', { class: 'data' }, v.publicadaEm ? `publicada ${dataBr(v.publicadaEm)}` : ''))));
}

// ── Detalhe ──────────────────────────────────────────────────────────────

function abrirDetalhe(chave, origem) {
  const v = estado.dados.vagas.find((x) => x.chave === chave);
  if (!v) return;
  estado.aberta = chave;
  estado.focoAnterior = origem || document.activeElement;
  const gaveta = $('#detalhe');
  const c = v.componentes;
  const somaPos = ['cv', 'titulo', 'nivel', 'local'].reduce((a, k) => a + c[k], 0);

  const lista = (classe, itens) => h('ul', { class: `itens ${classe}` }, itens.map((t) => h('li', {}, t)));

  const fechar = h('button', { class: 'btn-icone-so', type: 'button', 'aria-label': 'Fechar detalhe', onclick: fecharDetalhe }, '✕');
  gaveta.replaceChildren(...[
    h('div', { class: 'gaveta-topo' }, h('span', {}, `${v.chave}${v.trackerNum ? ` · tracker #${v.trackerNum}` : ''}`), fechar),
    h('div', { class: 'det-cabeca', estilo: { '--cor-nota': corNota(v.nota) } },
      anel(v.nota, true),
      h('div', {},
        h('h2', { id: 'det-titulo' }, v.titulo),
        h('div', { class: 'empresa' }, v.empresa),
        h('div', { class: 'rec' }, `${v.recomendacao}${v.destaque ? ' ★' : ''}`))),
    h('div', { class: 'secao' },
      h('h3', {}, 'Composição da nota'),
      h('div', { class: 'composicao', role: 'img', 'aria-label': `CV ${c.cv}, título ${c.titulo}, nível ${c.nivel}, local ${c.local}, penalidade ${c.penalidade}` },
        ['cv', 'titulo', 'nivel', 'local'].map((k) => h('span', { estilo: { width: `${c[k]}%`, background: COR_COMPONENTE[k] }, title: `${ROTULO_COMPONENTE[k]}: ${c[k]}` }))),
      h('div', { class: 'composicao-legenda' },
        ['cv', 'titulo', 'nivel', 'local'].map((k) => h('div', {}, h('i', { estilo: { '--c': COR_COMPONENTE[k] } }), ROTULO_COMPONENTE[k], h('b', {}, String(c[k])))),
        h('div', {}, h('i', { estilo: { '--c': '#ff5c7a' } }), 'Alertas', h('b', {}, String(c.penalidade))),
        h('div', {}, h('i', { estilo: { '--c': '#e6edff' } }), 'Total', h('b', {}, `${Math.round(somaPos + c.penalidade)}`)))),
    h('div', { class: 'secao' }, h('h3', {}, 'Por que esta nota'), lista('motivos', v.motivos)),
    v.alertas.length ? h('div', { class: 'secao' }, h('h3', {}, 'Alertas'), lista('alertas', v.alertas)) : null,
    v.marcacoes.length ? h('div', { class: 'secao' }, h('h3', {}, 'Marcações'), lista('alertas', v.marcacoes)) : null,
    h('div', { class: 'secao' },
      h('h3', {}, 'O que falta para ficar mais competitivo'),
      v.faltas.length ? lista('faltas', v.faltas) : h('p', { class: 'dica' }, 'Nada do vocabulário da frente. Confira a descrição completa da vaga.'),
      h('p', { class: 'nota-humana' }, 'Só inclua algo no CV se for verdade. O sistema aponta, mas nunca escreve no seu CV.')),
    h('div', { class: 'secao' },
      h('h3', {}, 'Dados da vaga'),
      h('dl', { class: 'meta' },
        h('div', {}, h('dt', {}, 'Frente'), h('dd', {}, nomeFrente(v.frente))),
        h('div', {}, h('dt', {}, 'CV base'), h('dd', {}, v.cv)),
        h('div', {}, h('dt', {}, 'Local'), h('dd', {}, v.local)),
        h('div', {}, h('dt', {}, 'Publicada'), h('dd', {}, dataBr(v.publicadaEm))),
        h('div', {}, h('dt', {}, 'Prazo'), h('dd', {}, dataBr(v.prazo))),
        h('div', {}, h('dt', {}, 'Encontrada em'), h('dd', {}, dataBr(v.vistaEm))))),
    h('div', { class: 'secao' },
      h('h3', { id: 'rot-mudar-status' }, 'Status da candidatura'),
      h('div', { class: 'acoes-status', role: 'group', 'aria-labelledby': 'rot-mudar-status' },
        estado.dados.status.map((st) => h('button', {
          type: 'button', 'aria-pressed': String(v.status === st), onclick: () => mudarStatus(v.chave, st),
        }, st)))),
    h('div', { class: 'acoes-detalhe' },
      h('button', { class: 'btn-primario', type: 'button', onclick: (ev) => abrirCandidatura(v.chave, ev.currentTarget) },
        h('span', { 'aria-hidden': 'true' }, '◆'), ' Preparar candidatura'),
      v.fonte === 'colado'
        ? h('button', { class: 'btn-secundario', type: 'button', onclick: (ev) => abrirColar(ev.currentTarget, v) }, v.semDescricao ? '✎ Colar texto completo' : '✎ Atualizar texto')
        : null,
      linkVaga(v.url, v.site)),
  ].filter(Boolean));
  gaveta.hidden = false;
  $('#veu').hidden = false;
  document.body.style.setProperty('overflow', 'hidden');
  fechar.focus();
}

function fecharDetalhe() {
  $('#detalhe').hidden = true;
  $('#veu').hidden = true;
  document.body.style.removeProperty('overflow');
  estado.aberta = null;
  if (estado.focoAnterior?.isConnected) estado.focoAnterior.focus();
}

async function mudarStatus(chave, status) {
  try {
    await api('/api/status', { chave, status });
    const v = estado.dados.vagas.find((x) => x.chave === chave);
    v.status = status;
    v.noTracker = true;
    toast(`Status atualizado: ${status}`);
    renderKpis(); renderFunil(); renderLista();
    abrirDetalhe(chave, null);
    const btn = [...document.querySelectorAll('.acoes-status button')].find((b) => b.textContent === status);
    btn?.focus();
  } catch (err) {
    toast(`Não foi possível mudar o status: ${err.message}`, true);
  }
}

// ── Candidatura assistida e perfil Gupy ──────────────────────────────────

/** Texto com os trechos [entre colchetes] destacados para preencher. */
function textoComMarcas(texto) {
  const partes = String(texto).split(/(\[[^\]]+\])/);
  return partes.filter(Boolean).map((p) => (/^\[.*\]$/.test(p) ? h('mark', { class: 'preencher' }, p) : document.createTextNode(p)));
}

async function copiar(texto, botao) {
  try {
    await navigator.clipboard.writeText(texto);
  } catch {
    const area = h('textarea', {}, texto);
    document.body.append(area);
    area.select();
    document.execCommand('copy');
    area.remove();
  }
  if (botao) {
    const antes = botao.textContent;
    botao.classList.add('copiado');
    botao.textContent = '✓ Copiado';
    setTimeout(() => { botao.classList.remove('copiado'); botao.textContent = antes; }, 1600);
  }
  if (/\[[^\]]+\]/.test(texto)) toast('Copiado. Lembre de completar o trecho entre colchetes.');
}

function blocoCopiavel(rotulo, texto, dica) {
  return h('div', { class: 'bloco' },
    h('div', { class: 'bloco-topo' },
      h('strong', {}, rotulo),
      h('button', { class: 'btn-copiar', type: 'button', 'aria-label': `Copiar: ${rotulo}`, onclick: (ev) => copiar(texto, ev.currentTarget) }, '⧉ Copiar')),
    h('div', { class: 'bloco-texto' }, textoComMarcas(texto)),
    dica ? h('div', { class: 'bloco-dica' }, dica) : null);
}

function abrirModal({ titulo, sub, acoes = [], corpo = [] }, origem) {
  if (!estado.modalAberto) estado.focoAntesModal = origem || document.activeElement;
  estado.modalAberto = true;
  const fechar = h('button', { class: 'btn-icone-so', type: 'button', 'aria-label': 'Fechar', onclick: fecharModal }, '✕');
  $('#modal').replaceChildren(...[
    h('div', { class: 'modal-cabeca' }, h('div', {}, h('h2', { id: 'modal-titulo' }, titulo), sub ? h('div', { class: 'sub' }, sub) : null), fechar),
    acoes.length ? h('div', { class: 'modal-acoes' }, acoes) : null,
    h('div', { class: 'modal-corpo' }, corpo),
  ].filter(Boolean));
  $('#modal').hidden = false;
  $('#veu-modal').hidden = false;
  fechar.focus();
}

function fecharModal() {
  $('#modal').hidden = true;
  $('#veu-modal').hidden = true;
  estado.modalAberto = false;
  if (estado.focoAntesModal?.isConnected) estado.focoAntesModal.focus();
}

async function abrirCandidatura(chave, origem) {
  abrirModal({ titulo: 'Preparando candidatura…', corpo: [h('div', { class: 'carregando' }, 'montando o kit a partir do seu CV…')] }, origem);
  try {
    const kit = await (await api(`/api/candidatura?chave=${encodeURIComponent(chave)}`)).json();
    const v = estado.dados.vagas.find((x) => x.chave === chave);
    const tudo = kit.blocos.map((b) => `${b.rotulo}\n${b.texto}`).join('\n\n');
    abrirModal({
      titulo: `Candidatura: ${kit.titulo}`,
      sub: `${kit.empresa} · nota ${kit.nota}% · CV base ${kit.cv} · salvo em ${kit.arquivo}`,
      acoes: [
        linkVaga(kit.url, v?.site),
        h('button', { class: 'btn-copiar', type: 'button', onclick: (ev) => copiar(tudo, ev.currentTarget) }, '⧉ Copiar tudo'),
        v && v.status !== 'aplicada'
          ? h('button', { class: 'btn-secundario', type: 'button', onclick: async () => { await mudarStatus(chave, 'aplicada'); fecharModal(); } }, '✓ Já me candidatei')
          : null,
      ].filter(Boolean),
      corpo: [
        h('div', { class: 'aviso-humano' }, h('span', { 'aria-hidden': 'true' }, '◆'),
          'Nada é enviado automaticamente. Revise cada texto, complete o que está destacado, cole no site da vaga e clique em Candidatar-se você mesmo.'),
        h('div', { class: 'grupo-titulo' }, 'Respostas prontas para copiar'),
        ...kit.blocos.map((b) => blocoCopiavel(b.rotulo, b.texto, b.dica)),
        h('div', { class: 'grupo-titulo' }, 'Checklist'),
        h('ul', { class: 'checklist' }, kit.checklist.map((c) => h('li', {}, h('label', {}, h('input', { type: 'checkbox' }), h('span', {}, c))))),
      ],
    });
  } catch (err) {
    fecharModal();
    toast(`Não foi possível preparar: ${err.message}`, true);
  }
}

async function abrirPerfil(origem) {
  abrirModal({ titulo: 'Perfil Gupy', corpo: [h('div', { class: 'carregando' }, 'lendo cv-geral.md e cv-agro.md…')] }, origem);
  try {
    const perfil = await (await api('/api/perfil-gupy')).json();
    abrirModal({
      titulo: 'Perfil Gupy: texto para colar',
      sub: 'Montado a partir dos seus CVs base. Atualize o perfil uma vez; ele vale para todas as empresas.',
      acoes: estado.dados?.perfilUrl
        ? [h('a', { class: 'btn-link', href: estado.dados.perfilUrl, target: '_blank', rel: 'noopener noreferrer' }, 'Abrir meu perfil na Gupy ↗')]
        : [],
      corpo: [
        h('div', { class: 'aviso-humano' }, h('span', { 'aria-hidden': 'true' }, '◆'),
          'Cole campo por campo e confira antes de salvar. Tudo aqui vem dos seus CVs, nada foi inventado.'),
        ...perfil.avisos.map((a) => blocoCopiavel('⚠ Confira', a)),
        ...perfil.secoes.flatMap((sec) => [
          h('div', { class: 'grupo-titulo' }, sec.titulo),
          sec.dica ? h('div', { class: 'grupo-dica' }, sec.dica) : null,
          ...sec.campos.map((c) => blocoCopiavel(c.rotulo, c.valor)),
        ].filter(Boolean)),
      ],
    });
  } catch (err) {
    fecharModal();
    toast(`Não foi possível gerar o perfil: ${err.message}`, true);
  }
}

// ── Colar vaga (LinkedIn, Agrobase, qualquer site) ───────────────────────

function linkVaga(url, site) {
  if (!url) return null;
  const onde = !site || site === 'Gupy' ? 'na Gupy' : site === 'LinkedIn' ? 'no LinkedIn' : site === 'Agrobase' ? 'no Agrobase' : `em ${site}`;
  return h('a', { class: 'btn-link', href: url, target: '_blank', rel: 'noopener noreferrer' }, `Abrir vaga ${onde} ↗`);
}

function campo(rotulo, el, dica) {
  return h('label', { class: 'campo' }, h('span', { class: 'campo-rotulo' }, rotulo), el, dica ? h('span', { class: 'campo-dica' }, dica) : null);
}

function resumoColagem(r) {
  const itens = [];
  for (const v of [...r.avaliadas, ...r.atualizadas]) {
    itens.push(h('li', {}, h('button', { class: 'link-vaga', type: 'button', onclick: () => { fecharModal(); abrirDetalhe(v.chave, null); } },
      `${v.nota}%${v.provisoria ? " (provisória)" : ""} · ${v.titulo} · ${v.empresa}`)));
  }
  for (const v of r.descartadas) itens.push(h('li', { class: 'descartada' }, `✗ ${v.titulo} · ${v.empresa}: ${v.motivo}`));
  for (const v of r.repetidas) itens.push(h('li', { class: 'descartada' }, `↺ ${v.titulo} · ${v.empresa}: já estava na lista (${v.status})`));
  return h('div', { class: 'resultado-colagem' },
    h('p', {}, `${r.lidas} vaga(s) lida(s): ${r.avaliadas.length} nova(s), ${r.atualizadas.length} reavaliada(s), ${r.descartadas.length} descartada(s) pelos filtros, ${r.repetidas.length} repetida(s).`),
    h('ul', {}, itens));
}

function abrirColar(origem, base = null) {
  let modo = 'vaga';
  const el = {
    titulo: h('input', { type: 'text', required: 'required', autocomplete: 'off', value: base?.titulo || '' }),
    empresa: h('input', { type: 'text', autocomplete: 'off', value: base?.empresa === 'Empresa não informada' ? '' : base?.empresa || '' }),
    local: h('input', { type: 'text', autocomplete: 'off', placeholder: 'ex.: Pelotas, RS (Presencial) ou Remoto', value: base ? (base.modelo === 'remoto' ? 'Remoto' : [base.cidade, base.estado].filter(Boolean).join(', ')) : '' }),
    url: h('input', { type: 'url', autocomplete: 'off', placeholder: 'https://…', value: base?.url || '' }),
    texto: h('textarea', { rows: '10', placeholder: 'Cole aqui a descrição completa da vaga (requisitos, atividades, benefícios).' }, base?.descricao || ''),
    lista: h('textarea', { rows: '14', placeholder: 'Cole o e-mail de alerta do LinkedIn, ou uma vaga por linha:\nTécnico Agrícola | Cooperativa X | Pelotas, RS | https://…' }),
  };
  const painelVaga = h('div', { class: 'form-colar' },
    campo('Título da vaga *', el.titulo),
    h('div', { class: 'linha-campos' }, campo('Empresa', el.empresa), campo('Local e modelo', el.local, 'Escreva "Remoto", "Híbrido" ou "Presencial" se souber.')),
    campo('Link da vaga', el.url, 'Só é guardado; o sistema não abre o link.'),
    campo('Texto da vaga', el.texto, 'Sem o texto, a nota usa só o título.'));
  const painelLista = h('div', { class: 'form-colar', hidden: 'hidden' },
    campo('Alerta ou lista de vagas', el.lista, 'Funciona com o e-mail de alerta copiado com os links, ou com uma vaga por linha separada por "|".'));
  const resultado = h('div', { class: 'resultado-wrap' });
  const abaVaga = h('button', { type: 'button', role: 'tab', 'aria-selected': 'true', onclick: () => trocar('vaga') }, 'Uma vaga');
  const abaLista = h('button', { type: 'button', role: 'tab', 'aria-selected': 'false', onclick: () => trocar('lista') }, 'Alerta / lista');
  function trocar(m) {
    modo = m;
    abaVaga.setAttribute('aria-selected', String(m === 'vaga'));
    abaLista.setAttribute('aria-selected', String(m === 'lista'));
    painelVaga.hidden = m !== 'vaga';
    painelLista.hidden = m !== 'lista';
    (m === 'vaga' ? el.titulo : el.lista).focus();
  }
  const enviar = h('button', { class: 'btn-primario', type: 'submit' }, h('span', { 'aria-hidden': 'true' }, '◆'), ' Avaliar');
  const form = h('form', { novalidate: 'novalidate' },
    h('div', { class: 'abas', role: 'tablist' }, abaVaga, abaLista),
    painelVaga, painelLista,
    h('div', { class: 'acoes-detalhe' }, enviar),
    resultado);
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const corpo = modo === 'vaga'
      ? { modo, vaga: { titulo: el.titulo.value, empresa: el.empresa.value, local: el.local.value, url: el.url.value, texto: el.texto.value } }
      : { modo, texto: el.lista.value };
    if (modo === 'vaga' && !el.titulo.value.trim()) { toast('Informe o título da vaga.', true); el.titulo.focus(); return; }
    if (modo === 'lista' && !el.lista.value.trim()) { toast('Cole o alerta ou a lista.', true); el.lista.focus(); return; }
    enviar.disabled = true;
    try {
      const r = await (await api('/api/colar', corpo)).json();
      resultado.replaceChildren(resumoColagem(r));
      toast(`${r.avaliadas.length + r.atualizadas.length} vaga(s) avaliada(s).`);
      await carregar();
    } catch (err) {
      toast(`Não foi possível avaliar: ${err.message}`, true);
    } finally {
      enviar.disabled = false;
    }
  });
  abrirModal({
    titulo: base ? `Texto completo: ${base.titulo}` : 'Colar vaga',
    sub: 'LinkedIn, Agrobase ou qualquer site. Nenhum site é acessado: você cola, o painel avalia.',
    corpo: [form],
  }, origem);
  (base ? el.texto : el.titulo).focus();
}

// ── Varredura ao vivo ────────────────────────────────────────────────────

function logLinha(texto, classe = '') {
  const pre = $('#log');
  pre.querySelector('.cursor')?.remove();
  const hora = new Date().toLocaleTimeString('pt-BR');
  pre.append(h('span', { class: 'ts' }, `[${hora}] `), h('span', { class: classe }, texto), '\n', h('span', { class: 'cursor' }));
  pre.scrollTop = pre.scrollHeight;
}

async function varrer() {
  if (estado.varrendo) return;
  estado.varrendo = true;
  const btn = $('#btn-varredura');
  btn.disabled = true;
  btn.querySelector('.btn-texto').textContent = 'Varrendo…';
  $('#terminal').hidden = false;
  $('#log').replaceChildren();
  logLinha('iniciando varredura (Gupy · pausa de 1,5 s entre requisições)');
  atualizarSistema('varrendo a Gupy…');
  try {
    const r = await api('/api/varredura', {});
    const leitor = r.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    for (;;) {
      const { value, done } = await leitor.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const linha = buf.slice(0, i).trim();
        buf = buf.slice(i + 1);
        if (!linha) continue;
        const ev = JSON.parse(linha);
        if (ev.tipo === 'log') logLinha(ev.texto);
        else if (ev.tipo === 'erro') { logLinha(`✗ ${ev.mensagem}`, 'err'); toast(`Varredura falhou: ${ev.mensagem}`, true); }
        else if (ev.tipo === 'fim') {
          logLinha(`✓ ${ev.novas} novas · ${ev.avaliadas} avaliadas · ${ev.descartadas} descartadas · ${ev.noTracker} no tracker`, 'ok');
          logLinha(`  ${ev.requisicoes} requisições, ${ev.doCache} do cache`, 'ok');
          for (const e of ev.erros) logLinha(`⚠ ${e}`, 'err');
          toast(ev.novas ? `${ev.avaliadas} vagas novas avaliadas` : 'Nenhuma vaga nova desde a última varredura');
        }
      }
    }
  } catch (err) {
    logLinha(`✗ ${err.message}`, 'err');
    toast(err.message, true);
  } finally {
    estado.varrendo = false;
    btn.disabled = false;
    btn.querySelector('.btn-texto').textContent = 'Executar varredura';
    await carregar();
  }
}

// ── Filtros persistentes e eventos ───────────────────────────────────────

function salvarFiltros() {
  try { localStorage.setItem(FILTROS_SALVOS, JSON.stringify(estado.filtros)); } catch { /* sem storage */ }
}
function lerFiltros() {
  try {
    const f = JSON.parse(localStorage.getItem(FILTROS_SALVOS) || 'null');
    if (f && typeof f === 'object') Object.assign(estado.filtros, f);
  } catch { /* ignora */ }
}

function ligarEventos() {
  $('#btn-varredura').addEventListener('click', varrer);
  $('#btn-perfil').addEventListener('click', (ev) => abrirPerfil(ev.currentTarget));
  $('#btn-colar').addEventListener('click', (ev) => abrirColar(ev.currentTarget));
  $('#veu-modal').addEventListener('click', fecharModal);
  $('#fechar-terminal').addEventListener('click', () => { $('#terminal').hidden = true; });
  $('#veu').addEventListener('click', fecharDetalhe);
  let redesenho;
  window.addEventListener('resize', () => {
    clearTimeout(redesenho);
    redesenho = setTimeout(() => { if (estado.dados) { $('#histograma').replaceChildren(); renderHistograma(); } }, 150);
  });
  $('#filtro-nota').addEventListener('input', (e) => {
    estado.filtros.notaMin = Number(e.target.value);
    $('#saida-nota').textContent = `${estado.filtros.notaMin}%`;
    salvarFiltros(); renderLista();
  });
  let espera;
  $('#busca').addEventListener('input', (e) => {
    clearTimeout(espera);
    espera = setTimeout(() => { estado.filtros.busca = e.target.value; salvarFiltros(); renderLista(); }, 120);
  });
  $('#ordem').addEventListener('change', (e) => { estado.filtros.ordem = e.target.value; salvarFiltros(); renderLista(); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && estado.modalAberto) { e.preventDefault(); fecharModal(); return; }
    if (e.key === 'Escape' && estado.aberta) { e.preventDefault(); fecharDetalhe(); return; }
    const digitando = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName);
    if (e.key === '/' && !digitando && !estado.aberta && !estado.modalAberto) { e.preventDefault(); $('#busca').focus(); }
    // Mantém o foco dentro da gaveta aberta (Tab circular).
    if (e.key === 'Tab' && (estado.modalAberto || estado.aberta)) {
      const caixa = estado.modalAberto ? $('#modal') : $('#detalhe');
      const focaveis = [...caixa.querySelectorAll('button, a[href], input, textarea')];
      if (!focaveis.length) return;
      const [primeiro, ultimo] = [focaveis[0], focaveis[focaveis.length - 1]];
      if (e.shiftKey && document.activeElement === primeiro) { e.preventDefault(); ultimo.focus(); }
      else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primeiro.focus(); }
    }
  });
}

lerFiltros();
ligarEventos();
carregar();
