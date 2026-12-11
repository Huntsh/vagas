// Folha que sobe de baixo com mola; fecha tocando fora, arrastando para baixo
// ou com o botão voltar. Mantém o conteúdo durante a animação de saída.

import { useEffect, useRef, useState } from 'react';
import { PanResponder, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { cores } from '../tema';

export default function Folha({ visivel, fechar, children, altura = 0.9 }) {
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const alto = height * altura;
  const y = useSharedValue(alto);
  const veu = useSharedValue(0);
  const [montado, setMontado] = useState(visivel);
  const [conteudo, setConteudo] = useState(children);
  const fecharRef = useRef(fechar);
  fecharRef.current = fechar;

  useEffect(() => { if (visivel) setConteudo(children); }, [visivel, children]);

  useEffect(() => {
    if (visivel) {
      setMontado(true);
      y.value = withSpring(0, { damping: 22, stiffness: 190, mass: 0.9 });
      veu.value = withTiming(1, { duration: 260 });
      return undefined;
    }
    y.value = withTiming(alto, { duration: 260, easing: Easing.in(Easing.cubic) });
    veu.value = withTiming(0, { duration: 260 });
    const t = setTimeout(() => setMontado(false), 280);
    return () => clearTimeout(t);
  }, [visivel, alto, y, veu]);

  const arrasto = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => g.dy > 8 && Math.abs(g.dy) > Math.abs(g.dx),
    onPanResponderMove: (_, g) => { y.value = Math.max(0, g.dy); },
    onPanResponderRelease: (_, g) => {
      if (g.dy > 120 || g.vy > 1.1) fecharRef.current();
      else y.value = withSpring(0, { damping: 20, stiffness: 220 });
    },
  })).current;

  const estiloFolha = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  const estiloVeu = useAnimatedStyle(() => ({ opacity: veu.value * (1 - Math.min(1, y.value / alto)) }));

  if (!montado) return null;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents={visivel ? 'auto' : 'none'}>
      <Animated.View style={[StyleSheet.absoluteFill, estilos.veu, estiloVeu]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={fechar} accessibilityLabel="Fechar" />
      </Animated.View>
      <Animated.View style={[estilos.folha, { height: alto, paddingBottom: insets.bottom }, estiloFolha]}>
        <View {...arrasto.panHandlers} style={estilos.alca}>
          <View style={estilos.alcaBarra} />
        </View>
        <View style={{ flex: 1 }}>{conteudo}</View>
      </Animated.View>
    </View>
  );
}

const estilos = StyleSheet.create({
  veu: { backgroundColor: 'rgba(2,4,10,0.72)' },
  folha: {
    position: 'absolute', left: 0, right: 0, bottom: 0, overflow: 'hidden',
    backgroundColor: cores.fundo2, borderTopLeftRadius: 28, borderTopRightRadius: 28,
    borderWidth: 1, borderColor: cores.bordaForte, borderBottomWidth: 0,
    shadowColor: cores.violeta, shadowOpacity: 0.35, shadowRadius: 30, elevation: 24,
  },
  alca: { alignItems: 'center', paddingTop: 10, paddingBottom: 6 },
  alcaBarra: { width: 44, height: 5, borderRadius: 3, backgroundColor: cores.bordaForte },
});
