// Classifica a vaga numa frente (qa | agtech | agricola) e escolhe o CV base.

import { normalizar, termosPresentes } from './texto.mjs';

/**
 * Pontua o quanto o título combina com cada frente (0 a 1):
 *   - 1.0 se o título tem um termo da frente;
 *   - 0.4 se não tem, mas a vaga veio de uma busca dessa frente;
 *   - 0 caso contrário.
 * Frentes com `contexto` (agro) exigem um termo do contexto no título ou na
 * descrição; sem ele, a pontuação é multiplicada por `fator_sem_contexto`.
 */
export function pontuarFrente(vaga, id, frente) {
  const titulo = normalizar(vaga.titulo);
  const termos = termosPresentes(titulo, frente.titulo);
  let score = termos.length > 0 ? 1 : (vaga.frentesBusca || []).includes(id) ? 0.4 : 0;
  let semContexto = false;
  if (score > 0 && Array.isArray(frente.contexto) && frente.contexto.length) {
    const texto = normalizar(`${vaga.titulo} ${vaga.descricao}`);
    if (termosPresentes(texto, frente.contexto).length === 0) {
      score *= Number(frente.fator_sem_contexto ?? 1);
      semContexto = true;
    }
  }
  return { id, score, termos, semContexto };
}

/**
 * Escolhe a frente de maior pontuação. Empate: mais termos no título,
 * depois a frente que encontrou a vaga na busca, depois a ordem da config.
 *
 * @returns {{ frente: string, nome: string, cv: string, score: number, termos: string[], semContexto: boolean }}
 */
export function classificarFrente(vaga, cfg) {
  const ids = Object.keys(cfg.frentes);
  const candidatas = ids.map((id) => pontuarFrente(vaga, id, cfg.frentes[id]));
  candidatas.sort((a, b) =>
    b.score - a.score
    || b.termos.length - a.termos.length
    || Number((vaga.frentesBusca || []).includes(b.id)) - Number((vaga.frentesBusca || []).includes(a.id))
    || ids.indexOf(a.id) - ids.indexOf(b.id));
  const melhor = candidatas[0];
  const f = cfg.frentes[melhor.id];
  return { frente: melhor.id, nome: f.nome, cv: f.cv, score: melhor.score, termos: melhor.termos, semContexto: melhor.semContexto };
}
