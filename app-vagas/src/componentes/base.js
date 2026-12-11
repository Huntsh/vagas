// Peças básicas: fundo animado, botão com mola, chip, anel de nota, texto.

import { useEffect } from 'react';
import { Pressable, StyleSheet, Text as RNText, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing, useAnimatedProps, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withSpring, withTiming, withDelay,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import { cores, fontes, corNota } from '../tema';

export function Texto({ estilo, forte, titulo, cor, tamanho, style, ...props }) {
  return (
    <RNText
      {...props}
      style={[
        { color: cor || cores.texto, fontFamily: titulo ? fontes.titulo : forte ? fontes.textoForte : fontes.texto, fontSize: tamanho || 15 },
        estilo,
        style,
      ]}
    />
  );
}

/** Fundo com três brilhos que flutuam devagar (dá vida sem distrair). */
export function Fundo() {
  const { width, height } = useWindowDimensions();
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <View style={[StyleSheet.absoluteFill, { backgroundColor: cores.fundo }]} />
      <Orbe cor={cores.ciano} tamanho={width * 1.1} x={-width * 0.45} y={-height * 0.18} duracao={9000} />
      <Orbe cor={cores.violeta} tamanho={width * 1.2} x={width * 0.35} y={height * 0.3} duracao={11000} atraso={800} />
      <Orbe cor={cores.lima} tamanho={width * 0.8} x={-width * 0.2} y={height * 0.72} duracao={13000} atraso={1600} forca={0.07} />
    </View>
  );
}

function Orbe({ cor, tamanho, x, y, duracao, atraso = 0, forca = 0.13 }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withDelay(atraso, withRepeat(withTiming(1, { duration: duracao, easing: Easing.inOut(Easing.sin) }), -1, true));
  }, [t, duracao, atraso]);
  const estilo = useAnimatedStyle(() => ({
    transform: [{ translateX: x + t.value * 40 }, { translateY: y - t.value * 60 }, { scale: 1 + t.value * 0.12 }],
  }));
  const id = `g${cor.slice(1)}`;
  return (
    <Animated.View style={[{ position: 'absolute', width: tamanho, height: tamanho }, estilo]}>
      <Svg width="100%" height="100%">
        <Defs>
          <RadialGradient id={id} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={cor} stopOpacity={forca} />
            <Stop offset="1" stopColor={cor} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Circle cx="50%" cy="50%" r="50%" fill={`url(#${id})`} />
      </Svg>
    </Animated.View>
  );
}

/** Pressable que afunda com mola e dá um toque leve no celular. */
export function Toque({ onPress, style, externo, children, haptico = true, desativado, rotulo, ...props }) {
  const s = useSharedValue(1);
  const estilo = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <Pressable
      style={externo}
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      disabled={desativado}
      onPressIn={() => { s.value = withSpring(0.95, { damping: 18, stiffness: 420 }); }}
      onPressOut={() => { s.value = withSpring(1, { damping: 12, stiffness: 260 }); }}
      onPress={(ev) => {
        if (haptico) Haptics.selectionAsync().catch(() => {});
        onPress?.(ev);
      }}
      {...props}
    >
      <Animated.View style={[estilo, desativado && { opacity: 0.5 }, style]}>{children}</Animated.View>
    </Pressable>
  );
}

export function Botao({ titulo, onPress, tipo = 'primario', icone, desativado, style }) {
  const primario = tipo === 'primario';
  return (
    <Toque onPress={onPress} desativado={desativado} rotulo={titulo}
      style={[estilos.botao, primario ? estilos.botaoPrimario : estilos.botaoSecundario, style]}>
      {icone ? <Texto forte cor={primario ? '#03141A' : cores.ciano} tamanho={15}>{icone} </Texto> : null}
      <Texto forte cor={primario ? '#03141A' : cores.texto} tamanho={15}>{titulo}</Texto>
    </Toque>
  );
}

export function Chip({ texto, cor = cores.texto2, ativo, onPress }) {
  const conteudo = (
    <View style={[estilos.chip, { borderColor: ativo ? cor : cores.borda, backgroundColor: ativo ? `${cor}22` : 'transparent' }]}>
      <Texto cor={ativo ? cor : cores.texto2} tamanho={12.5} forte={ativo}>{texto}</Texto>
    </View>
  );
  return onPress ? <Toque onPress={onPress}>{conteudo}</Toque> : conteudo;
}

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** Anel com a nota, que se enche ao aparecer. */
export function AnelNota({ nota, tamanho = 58, espessura = 5, atraso = 0, provisoria }) {
  const r = (tamanho - espessura) / 2;
  const c = 2 * Math.PI * r;
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withDelay(atraso, withTiming(nota / 100, { duration: 900, easing: Easing.out(Easing.cubic) }));
  }, [nota, atraso, p]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: c * (1 - p.value) }));
  const cor = provisoria ? cores.ambar : corNota(nota);
  return (
    <View style={{ width: tamanho, height: tamanho, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={tamanho} height={tamanho} style={StyleSheet.absoluteFill}>
        <Circle cx={tamanho / 2} cy={tamanho / 2} r={r} stroke="rgba(255,255,255,0.08)" strokeWidth={espessura} fill="none" />
        <AnimatedCircle cx={tamanho / 2} cy={tamanho / 2} r={r} stroke={cor} strokeWidth={espessura} fill="none"
          strokeLinecap="round" strokeDasharray={c} animatedProps={props}
          transform={`rotate(-90 ${tamanho / 2} ${tamanho / 2})`} />
      </Svg>
      <Texto titulo tamanho={tamanho * 0.3} cor={cores.texto}>{nota}<Texto tamanho={tamanho * 0.16} cor={cores.texto3}>%</Texto></Texto>
    </View>
  );
}

/** Ponto que pulsa (sinal de "ao vivo"). */
export function Pulso({ cor = cores.lima, tamanho = 8 }) {
  const s = useSharedValue(1);
  useEffect(() => {
    s.value = withRepeat(withSequence(withTiming(1.8, { duration: 900 }), withTiming(1, { duration: 0 })), -1);
  }, [s]);
  const anel = useAnimatedStyle(() => ({ transform: [{ scale: s.value }], opacity: 2 - s.value }));
  return (
    <View style={{ width: tamanho, height: tamanho }}>
      <Animated.View style={[{ position: 'absolute', width: tamanho, height: tamanho, borderRadius: tamanho, backgroundColor: cor }, anel]} />
      <View style={{ width: tamanho, height: tamanho, borderRadius: tamanho, backgroundColor: cor }} />
    </View>
  );
}

export const estilos = StyleSheet.create({
  botao: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 14, paddingHorizontal: 18, borderRadius: 14 },
  botaoPrimario: { backgroundColor: cores.ciano, shadowColor: cores.ciano, shadowOpacity: 0.6, shadowRadius: 16, elevation: 8 },
  botaoSecundario: { backgroundColor: cores.vidro, borderWidth: 1, borderColor: cores.bordaForte },
  chip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, borderWidth: 1, marginRight: 6, marginBottom: 6 },
  vidro: { backgroundColor: cores.vidro, borderWidth: 1, borderColor: cores.borda, borderRadius: 18 },
});
