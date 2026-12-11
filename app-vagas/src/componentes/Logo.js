// Logo do app Vagas: um "V" cujo braço direito sobe e vira seta (vaga → conquista).
// Com `animado`, o traço é desenhado, a seta aparece e o brilho pulsa.

import { useEffect } from 'react';
import Svg, { Defs, LinearGradient, Stop, Rect, Path, Circle } from 'react-native-svg';
import Animated, { Easing, useAnimatedProps, useSharedValue, withDelay, withTiming, withRepeat, withSequence } from 'react-native-reanimated';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export const CAMINHO_V = 'M28 38 L57 86 L95 26';
export const CAMINHO_SETA = 'M78 25 L95 26 L94 43';
const COMPRIMENTO_V = 58 + 72;
const COMPRIMENTO_SETA = 36;

export default function Logo({ tamanho = 96, animado = false, fundo = true, atraso = 0 }) {
  const traco = useSharedValue(animado ? 0 : 1);
  const seta = useSharedValue(animado ? 0 : 1);
  const brilho = useSharedValue(animado ? 0 : 0.55);

  useEffect(() => {
    if (!animado) return;
    traco.value = withDelay(atraso, withTiming(1, { duration: 750, easing: Easing.bezier(0.65, 0, 0.35, 1) }));
    seta.value = withDelay(atraso + 620, withTiming(1, { duration: 320, easing: Easing.out(Easing.cubic) }));
    brilho.value = withDelay(atraso + 850, withSequence(
      withTiming(1, { duration: 260 }),
      withRepeat(withSequence(withTiming(0.4, { duration: 1100 }), withTiming(0.8, { duration: 1100 })), -1, true),
    ));
  }, [animado, atraso, traco, seta, brilho]);

  const propsV = useAnimatedProps(() => ({ strokeDashoffset: COMPRIMENTO_V * (1 - traco.value) }));
  const propsSeta = useAnimatedProps(() => ({ strokeDashoffset: COMPRIMENTO_SETA * (1 - seta.value) }));
  const propsBrilhoV = useAnimatedProps(() => ({ strokeDashoffset: COMPRIMENTO_V * (1 - traco.value), strokeOpacity: brilho.value * 0.55 }));
  const propsPonto = useAnimatedProps(() => ({ r: 5.5 * seta.value, opacity: seta.value }));

  return (
    <Svg width={tamanho} height={tamanho} viewBox="0 0 120 120">
      <Defs>
        <LinearGradient id="traco" x1="0" y1="1" x2="1" y2="0">
          <Stop offset="0" stopColor="#38E8FF" />
          <Stop offset="0.55" stopColor="#A26BFF" />
          <Stop offset="1" stopColor="#A8FF60" />
        </LinearGradient>
        <LinearGradient id="caixa" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#111A33" />
          <Stop offset="1" stopColor="#05070E" />
        </LinearGradient>
        <LinearGradient id="borda" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#38E8FF" stopOpacity="0.7" />
          <Stop offset="1" stopColor="#A26BFF" stopOpacity="0.25" />
        </LinearGradient>
      </Defs>
      {fundo ? <Rect x="4" y="4" width="112" height="112" rx="30" fill="url(#caixa)" stroke="url(#borda)" strokeWidth="2" /> : null}
      <AnimatedPath d={CAMINHO_V} stroke="url(#traco)" strokeWidth="22" strokeLinecap="round" strokeLinejoin="round" fill="none"
        strokeDasharray={COMPRIMENTO_V} animatedProps={propsBrilhoV} />
      <AnimatedPath d={CAMINHO_V} stroke="url(#traco)" strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" fill="none"
        strokeDasharray={COMPRIMENTO_V} animatedProps={propsV} />
      <AnimatedPath d={CAMINHO_SETA} stroke="#A8FF60" strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" fill="none"
        strokeDasharray={COMPRIMENTO_SETA} animatedProps={propsSeta} />
      <AnimatedCircle cx="28" cy="38" fill="#38E8FF" animatedProps={propsPonto} />
    </Svg>
  );
}
