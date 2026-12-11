import { carregarConfig, CAMINHOS } from '../config.mjs';

/** Config de exemplo versionada (nunca a config pessoal). */
export function cfgExemplo() {
  return structuredClone(carregarConfig(CAMINHOS.buscaExemplo).cfg);
}

/** CVs fictícios, com o mesmo tipo de conteúdo dos CVs base reais. */
export const CVS = {
  'cv-geral.md': 'Estagiário em QA e Performance. Jira, Git, Postman, K6, JMeter, testes exploratórios, testes de performance, automação, Scrum Agile, AWS, Power BI. CNH B.',
  'cv-agro.md': 'Inspetor Agrícola: visitas técnicas em engenhos, suporte ao software para operadores. Analista de Campo: produtores rurais, levantamento de dados, logística e planejamento de rotas. Técnico em Agropecuária. Power BI, Jira.',
};

export function vaga(extra = {}) {
  return {
    fonte: 'gupy', id: '1', titulo: 'Analista de QA', empresa: 'Empresa X', url: 'https://x.gupy.io/job/1',
    cidade: '', estado: '', modelo: 'remoto', tipo: 'vacancy_type_effective',
    publicadaEm: '2026-12-01', prazo: null, descricao: '', afirmativa: false, frentesBusca: ['qa'],
    ...extra,
  };
}
