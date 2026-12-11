// Filtros eliminatórios: anúncio de teste, idade, senioridade e localização.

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
    if (!loc.remoto) return { aceita: false, motivo: 'remoto não aceito na config' };
    // Vaga de campo marcada "remoto" na Gupy, mas com local no título
    // ("Consultor Técnico - Recife/PE", "sede em Bom Jesus/PI").
    const noTitulo = localNoTitulo(vaga.titulo);
    if (noTitulo) {
      const ufAceita = UF_POR_ESTADO[normalizar(loc.estado)];
      const tituloNorm = normalizar(vaga.titulo);
      const cidadeAceita = (loc.cidades || []).some((c) => contemTermo(tituloNorm, c));
      if (!cidadeAceita && noTitulo !== ufAceita) {
        return { aceita: false, motivo: `remoto só no anúncio: o título indica ${noTitulo === 'local' ? 'um local específico' : noTitulo}` };
      }
    }
    return { aceita: true, motivo: 'remoto' };
  }
  const cidade = normalizar(vaga.cidade);
  const naCidade = (loc.cidades || []).some((c) => normalizar(c) === cidade);
  const estadoOk = !vaga.estado || normalizar(vaga.estado) === normalizar(loc.estado);
  if (naCidade && estadoOk) return { aceita: true, motivo: `${vaga.modelo} em ${vaga.cidade}` };
  const onde = [vaga.cidade, vaga.estado].filter(Boolean).join('/') || 'local não informado';
  if (vaga.modeloInformado === false) {
    return { aceita: false, motivo: `modelo de trabalho não informado e local fora das cidades aceitas (${onde}); se for remoto, cole de novo com "Remoto" no local` };
  }
  return { aceita: false, motivo: `${vaga.modelo} fora das cidades aceitas (${onde})` };
}

export const UF_POR_ESTADO = {
  acre: 'AC', alagoas: 'AL', amapa: 'AP', amazonas: 'AM', bahia: 'BA', ceara: 'CE', 'distrito federal': 'DF',
  'espirito santo': 'ES', goias: 'GO', maranhao: 'MA', 'mato grosso': 'MT', 'mato grosso do sul': 'MS',
  'minas gerais': 'MG', para: 'PA', paraiba: 'PB', parana: 'PR', pernambuco: 'PE', piaui: 'PI',
  'rio de janeiro': 'RJ', 'rio grande do norte': 'RN', 'rio grande do sul': 'RS', rondonia: 'RO',
  roraima: 'RR', 'santa catarina': 'SC', 'sao paulo': 'SP', sergipe: 'SE', tocantins: 'TO',
};
const UFS = Object.values(UF_POR_ESTADO).join('|');
// Sigla em maiúsculas depois de espaço/"/"/"-"/","/"(" e antes do fim ou de outro separador.
const RE_UF = new RegExp(String.raw`(?:^|[\s/\-–,(])(${UFS})\s*(?=$|[)/\-–,|])`);
const RE_LOCAL_FRASE = /\b(sede em|vaga remota em|remot[oa] em|atuacao em|baseado em|residir em)\b/;

/**
 * Local indicado no título: a sigla do estado ("PE"), 'local' para frases como
 * "sede em ..." sem sigla, ou null.
 */
export function localNoTitulo(titulo) {
  const t = String(titulo ?? '');
  const uf = t.match(RE_UF);
  if (uf) return uf[1];
  return RE_LOCAL_FRASE.test(normalizar(t)) ? 'local' : null;
}

/** Anúncio de teste da plataforma (empresa "Vagas Testes", título "(CÓPIA)"). */
export function filtroAnuncioTeste(vaga, cfg) {
  const empresa = normalizar(vaga.empresa);
  const termo = (cfg.filtros?.empresas_de_teste || []).find((t) => contemTermo(empresa, t));
  if (termo) return { descartar: true, motivo: `anúncio de teste (empresa "${vaga.empresa}")` };
  const titulo = normalizar(vaga.titulo);
  if (/\(copia\)|\bvaga teste\b|^teste (vaga|correcao)\b/.test(titulo)) {
    return { descartar: true, motivo: `anúncio de teste (título "${vaga.titulo}")` };
  }
  return { descartar: false };
}

/** Descarta vaga publicada há mais de `filtros.idade_maxima_dias`. Sem data: mantém. */
export function filtroIdade(vaga, cfg, hoje) {
  const max = Number(cfg.filtros?.idade_maxima_dias);
  if (!Number.isFinite(max) || max <= 0 || !vaga.publicadaEm) return { descartar: false };
  const dias = Math.floor((Date.parse(`${hoje}T00:00:00Z`) - Date.parse(`${vaga.publicadaEm}T00:00:00Z`)) / 86_400_000);
  return dias > max ? { descartar: true, motivo: `publicada há ${dias} dias (${vaga.publicadaEm})` } : { descartar: false };
}
