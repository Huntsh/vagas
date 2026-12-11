// Filtros eliminatórios: senioridade (pelo título) e localização.

import { normalizar, contemTermo, termosPresentes } from './texto.mjs';

/**
 * Descarta vagas pleno/sênior/especialista/coordenação/gerência pelo título.
 * Um título que também diz júnior/estágio/trainee ("QA Jr/Pl") é mantido.
 *
 * @returns {{ descartar: boolean, termo?: string }}
 */
export function filtroSenioridade(titulo, cfg) {
  // "PL/SQL" é tecnologia, não nível.
  const t = normalizar(titulo).replace(/pl\s*\/\s*sql/g, 'plsql');
  const f = cfg.filtros || {};
  const [termo] = termosPresentes(t, f.senioridade_excluida);
  if (!termo) return { descartar: false };
  const aceita = (f.senioridade_aceita_no_titulo || []).some((a) => contemTermo(t, a));
  return aceita ? { descartar: false } : { descartar: true, termo };
}

/**
 * Remoto: aceita de qualquer lugar (se `localizacao.remoto`).
 * Presencial ou híbrido: só nas cidades da config, no estado da config.
 *
 * @returns {{ aceita: boolean, motivo: string }}
 */
export function filtroLocalizacao(vaga, cfg) {
  const loc = cfg.localizacao;
  if (vaga.modelo === 'remoto') {
    return loc.remoto ? { aceita: true, motivo: 'remoto' } : { aceita: false, motivo: 'remoto não aceito na config' };
  }
  const cidade = normalizar(vaga.cidade);
  const naCidade = (loc.cidades || []).some((c) => normalizar(c) === cidade);
  const estadoOk = !vaga.estado || normalizar(vaga.estado) === normalizar(loc.estado);
  if (naCidade && estadoOk) return { aceita: true, motivo: `${vaga.modelo} em ${vaga.cidade}` };
  const onde = [vaga.cidade, vaga.estado].filter(Boolean).join('/') || 'local não informado';
  return { aceita: false, motivo: `${vaga.modelo} fora das cidades aceitas (${onde})` };
}
