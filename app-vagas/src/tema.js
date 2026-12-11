// Identidade visual do app Vagas: o mesmo neon do painel do PC.

export const cores = {
  fundo: '#05070E',
  fundo2: '#0A0F1E',
  vidro: 'rgba(255,255,255,0.045)',
  vidroForte: 'rgba(255,255,255,0.08)',
  borda: 'rgba(140,170,255,0.14)',
  bordaForte: 'rgba(140,170,255,0.3)',
  texto: '#EAF0FF',
  texto2: '#A9B4D0',
  texto3: '#6B7696',
  ciano: '#38E8FF',
  violeta: '#A26BFF',
  lima: '#A8FF60',
  ambar: '#FFC857',
  rosa: '#FF5C8A',
};

export const gradienteMarca = [cores.ciano, cores.violeta, cores.lima];

export const corFrente = { qa: cores.ciano, agtech: cores.violeta, agricola: cores.lima };
export const nomeCurtoFrente = { qa: 'QA', agtech: 'Agtech', agricola: 'Agrícola' };

export function corNota(n) {
  if (n >= 80) return cores.lima;
  if (n >= 60) return cores.ciano;
  if (n >= 40) return cores.ambar;
  return cores.rosa;
}

export const fontes = {
  titulo: 'SpaceGrotesk_700Bold',
  tituloMedio: 'SpaceGrotesk_600SemiBold',
  texto: 'DMSans_400Regular',
  textoMedio: 'DMSans_500Medium',
  textoForte: 'DMSans_700Bold',
};

export const raio = { p: 10, m: 16, g: 24 };
