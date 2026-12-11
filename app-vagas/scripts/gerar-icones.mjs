#!/usr/bin/env node
// Gera os PNG do app (ícone, ícone adaptativo do Android, splash) a partir do
// mesmo desenho de src/componentes/Logo.js, renderizado pelo Playwright do career-ops.

import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const app = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = createRequire(join(app, '..', 'package.json'))('playwright');

const V = 'M28 38 L57 86 L95 26';
const SETA = 'M78 25 L95 26 L94 43';
const defs = `
  <linearGradient id="t" x1="0" y1="1" x2="1" y2="0">
    <stop offset="0" stop-color="#38E8FF"/><stop offset="0.55" stop-color="#A26BFF"/><stop offset="1" stop-color="#A8FF60"/>
  </linearGradient>
  <linearGradient id="c" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#111A33"/><stop offset="1" stop-color="#05070E"/></linearGradient>
  <linearGradient id="b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#38E8FF" stop-opacity="0.7"/><stop offset="1" stop-color="#A26BFF" stop-opacity="0.25"/></linearGradient>
  <filter id="brilho" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="5"/></filter>`;

function tracos(cor = 'url(#t)', seta = '#A8FF60', brilho = true) {
  return `
    ${brilho ? `<path d="${V}" stroke="${cor}" stroke-width="16" stroke-linecap="round" stroke-linejoin="round" fill="none" opacity="0.55" filter="url(#brilho)"/>` : ''}
    <path d="${V}" stroke="${cor}" stroke-width="11" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <path d="${SETA}" stroke="${seta}" stroke-width="11" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <circle cx="28" cy="38" r="5.5" fill="${seta === '#FFFFFF' ? '#FFFFFF' : '#38E8FF'}"/>`;
}

const comCaixa = (fundoCheio) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><defs>${defs}</defs>
  ${fundoCheio ? '<rect width="120" height="120" fill="#05070E"/>' : ''}
  <rect x="4" y="4" width="112" height="112" rx="30" fill="url(#c)" stroke="url(#b)" stroke-width="2"/>${tracos()}</svg>`;

// Ícone adaptativo: o Android corta em círculo/forma; o desenho fica nos 60% centrais.
const primeiroPlano = (cor, seta, brilho) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><defs>${defs}</defs>
  <g transform="translate(60 60) scale(0.66) translate(-61 -56)">${tracos(cor, seta, brilho)}</g></svg>`;

const fundo = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><defs>${defs}
  <radialGradient id="r" cx="30%" cy="25%" r="90%"><stop offset="0" stop-color="#16224A"/><stop offset="1" stop-color="#05070E"/></radialGradient></defs>
  <rect width="120" height="120" fill="url(#r)"/></svg>`;

const arquivos = [
  ['assets/icon.png', comCaixa(true), 1024],
  ['assets/splash-icon.png', comCaixa(false), 512],
  ['assets/android-icon-foreground.png', primeiroPlano('url(#t)', '#A8FF60', true), 1024],
  ['assets/android-icon-background.png', fundo, 1024],
  ['assets/android-icon-monochrome.png', primeiroPlano('#FFFFFF', '#FFFFFF', false), 1024],
  ['assets/favicon.png', comCaixa(false), 64],
];

const navegador = await chromium.launch();
const pagina = await navegador.newPage();
for (const [arq, svg, lado] of arquivos) {
  await pagina.setViewportSize({ width: lado, height: lado });
  await pagina.setContent(`<html><body style="margin:0;background:transparent">${svg.replace('<svg ', `<svg width="${lado}" height="${lado}" `)}</body></html>`);
  await pagina.screenshot({ path: join(app, arq), omitBackground: true, clip: { x: 0, y: 0, width: lado, height: lado } });
  console.log(`✓ ${arq} (${lado}px)`);
}
await navegador.close();
