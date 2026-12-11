// Barra de abas de vidro com uma pílula que desliza até a aba ativa.

import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Texto, Toque } from './base';
import { cores } from '../tema';

export const ABAS = [
  { id: 'vagas', icone: '◆', rotulo: 'Vagas' },
  { id: 'colar', icone: '✎', rotulo: 'Colar' },
  { id: 'perfil', icone: '◈', rotulo: 'Perfil' },
  { id: 'ajustes', icone: '⟳', rotulo: 'Ajustes' },
];

export default function BarraAbas({ aba, mudar }) {
  const insets = useSafeAreaInsets();
  const [largura, setLargura] = useState(0);
  const x = useSharedValue(0);
  const indice = ABAS.findIndex((a) => a.id === aba);
  const larguraAba = largura / ABAS.length;

  useEffect(() => {
    x.value = withSpring(indice * larguraAba, { damping: 18, stiffness: 210, mass: 0.8 });
  }, [indice, larguraAba, x]);

  const estiloPilula = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  return (
    <View style={[estilos.envolve, { paddingBottom: Math.max(insets.bottom, 10) }]} pointerEvents="box-none">
      <View style={estilos.barra} onLayout={(e) => setLargura(e.nativeEvent.layout.width - 12)}>
        {largura > 0 ? <Animated.View style={[estilos.pilula, { width: larguraAba }, estiloPilula]} /> : null}
        {ABAS.map((a) => {
          const ativa = a.id === aba;
          return (
            <Toque key={a.id} onPress={() => mudar(a.id)} externo={{ flex: 1 }} style={estilos.aba} rotulo={a.rotulo}>
              <Texto tamanho={17} cor={ativa ? cores.ciano : cores.texto3}>{a.icone}</Texto>
              <Texto tamanho={11.5} forte={ativa} cor={ativa ? cores.texto : cores.texto3}>{a.rotulo}</Texto>
            </Toque>
          );
        })}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  envolve: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16 },
  barra: {
    flexDirection: 'row', padding: 6, borderRadius: 24,
    backgroundColor: 'rgba(12,17,34,0.92)', borderWidth: 1, borderColor: cores.bordaForte,
    shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: 20, elevation: 16,
  },
  pilula: {
    position: 'absolute', top: 6, bottom: 6, left: 6, borderRadius: 18,
    backgroundColor: 'rgba(56,232,255,0.12)', borderWidth: 1, borderColor: 'rgba(56,232,255,0.35)',
  },
  aba: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 8, gap: 2 },
});
