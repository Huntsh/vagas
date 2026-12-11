// Abertura: o logo se desenha, o nome "Vagas" entra letra a letra e a tela
// se abre para o app (que já está montado por baixo).

import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming, withSpring } from 'react-native-reanimated';
import Logo from '../componentes/Logo';
import { Texto } from '../componentes/base';
import { cores, fontes } from '../tema';

const NOME = 'Vagas';
const DURACAO = 2100;

function Letra({ letra, i }) {
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withDelay(850 + i * 70, withSpring(1, { damping: 13, stiffness: 160 }));
  }, [p, i]);
  const estilo = useAnimatedStyle(() => ({
    opacity: Math.min(1, p.value * 1.4),
    transform: [{ translateY: (1 - p.value) * 22 }, { scale: 0.85 + p.value * 0.15 }],
  }));
  return <Animated.Text style={[estilos.letra, estilo]}>{letra}</Animated.Text>;
}

export default function Abertura({ aoTerminar }) {
  const saida = useSharedValue(0);
  const logo = useSharedValue(0);
  const sub = useSharedValue(0);

  useEffect(() => {
    logo.value = withSpring(1, { damping: 14, stiffness: 120 });
    sub.value = withDelay(1250, withTiming(1, { duration: 500 }));
    const t1 = setTimeout(() => { saida.value = withTiming(1, { duration: 520, easing: Easing.bezier(0.7, 0, 0.3, 1) }); }, DURACAO);
    const t2 = setTimeout(aoTerminar, DURACAO + 520);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [aoTerminar, saida, logo, sub]);

  const estiloTela = useAnimatedStyle(() => ({ opacity: 1 - saida.value }));
  const estiloConteudo = useAnimatedStyle(() => ({ transform: [{ scale: 1 + saida.value * 0.35 }], opacity: 1 - saida.value * 1.2 }));
  const estiloLogo = useAnimatedStyle(() => ({ transform: [{ scale: 0.6 + logo.value * 0.4 }] }));
  const estiloSub = useAnimatedStyle(() => ({ opacity: sub.value, transform: [{ translateY: (1 - sub.value) * 8 }] }));

  return (
    <Animated.View style={[StyleSheet.absoluteFill, estilos.tela, estiloTela]}>
      <Pressable style={StyleSheet.absoluteFill} onPress={aoTerminar} accessibilityLabel="Pular abertura" />
      <Animated.View style={[estilos.centro, estiloConteudo]} pointerEvents="none">
        <Animated.View style={estiloLogo}>
          <Logo tamanho={132} animado atraso={150} />
        </Animated.View>
        <View style={estilos.nome}>
          {NOME.split('').map((l, i) => <Letra key={i} letra={l} i={i} />)}
        </View>
        <Animated.View style={estiloSub}>
          <Texto cor={cores.texto3} tamanho={13} style={{ letterSpacing: 3 }}>SUAS VAGAS · SUA NOTA</Texto>
        </Animated.View>
      </Animated.View>
    </Animated.View>
  );
}

const estilos = StyleSheet.create({
  tela: { backgroundColor: cores.fundo, zIndex: 100, elevation: 100 },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  nome: { flexDirection: 'row', marginTop: 22, marginBottom: 10 },
  letra: { fontFamily: fontes.titulo, fontSize: 46, color: cores.texto, letterSpacing: 1 },
});
