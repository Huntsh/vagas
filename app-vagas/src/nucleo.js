// O mesmo código do PC (pasta br/ do career-ops-br), sem dependência de Node.
// br/tests/nucleo.test.mjs garante que estes módulos continuem assim.

export { registrarNoStore, chaveVaga } from '../../br/registro.mjs';
export { avaliarVaga } from '../../br/nota.mjs';
export { buscarGupyCom, montarConsultas } from '../../br/gupy/busca.mjs';
export { prepararCandidatura } from '../../br/candidatura.mjs';
export { gerarPerfilGupy } from '../../br/perfil.mjs';
export { vagaColada, lerListaColada, substituirColada } from '../../br/colado-texto.mjs';
export { dataLocal, hashTexto } from '../../br/datas.mjs';

// Mesmos status do tracker do PC (br/tracker.mjs).
export const STATUS = ['nova', 'avaliada', 'aplicada', 'entrevista', 'recusada'];
