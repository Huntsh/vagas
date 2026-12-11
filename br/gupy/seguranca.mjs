// Regras de segurança do career-ops para vagas da Gupy (providers/gupy.mjs →
// normalizeGupyApiJob), copiadas aqui sem dependência de Node para o app do
// celular também usar. br/tests/parser.test.mjs confere que as duas versões
// dão o mesmo resultado. Crédito: career-ops (MIT), @santifer e contribuidores.

const CONFIDENCIAL_EMPRESA = /^(?:empresa\s+)?confidencial$/i;
const CONFIDENCIAL_LOGO = '/confidencial_logo.png';
const CONFIDENCIAL_TENANT = /confidencia/i;

export function urlGupySegura(valor) {
  if (typeof valor !== 'string' || !valor.trim()) return false;
  try {
    const u = new URL(valor);
    const host = u.hostname.toLowerCase();
    return u.protocol === 'https:' && (host === 'gupy.io' || host.endsWith('.gupy.io'));
  } catch {
    return false;
  }
}

/** Mesmo contrato de normalizeGupyApiJob: { title, url, company } ou null. */
export function normalizarVagaGupy(j) {
  if (!j || typeof j !== 'object') return null;
  if (j.isConfidentialCareerPage === true) return null;
  const title = typeof j.name === 'string' ? j.name.trim() : '';
  if (!title) return null;
  const url = typeof j.jobUrl === 'string' ? j.jobUrl.trim() : '';
  if (!urlGupySegura(url)) return null;
  const company = typeof j.careerPageName === 'string' ? j.careerPageName.trim() : '';
  if (!company || CONFIDENCIAL_EMPRESA.test(company)) return null;
  const logo = typeof j.careerPageLogo === 'string' ? j.careerPageLogo.trim() : '';
  if (logo.endsWith(CONFIDENCIAL_LOGO)) return null;
  if (CONFIDENCIAL_TENANT.test(new URL(url).hostname.split('.')[0])) return null;
  return { title, url, company };
}
