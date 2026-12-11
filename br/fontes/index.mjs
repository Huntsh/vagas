// Registro das fontes de vagas.
//
// Toda fonte devolve vagas no MESMO formato normalizado (ver
// br/gupy/parser.mjs → parseVagaGupy), com `fonte`, `id` e `frentesBusca`.
// A partir daí filtros, nota, tracker e relatório não mudam.
//
// Fase 1: gupy.
// Fase 3 (planejada): `linkedin-colado`, que lê alertas do LinkedIn colados
//   como texto em um arquivo local (sem scraping do LinkedIn).
// Fase 4 (planejada): outras fontes (Indeed, Vagas.com, sites de empresas da
//   região), só onde houver forma permitida (API pública/feed/robots.txt).

import { buscarGupy } from '../gupy/cliente.mjs';

export const FONTES = {
  gupy: {
    nome: 'Gupy',
    /** @returns {Promise<{ vagas: any[], requisicoes: number, doCache: number, erros: string[] }>} */
    buscar: ({ cfg, dirCache, log }) => buscarGupy({ cfg, dirCache, log }),
  },
};
