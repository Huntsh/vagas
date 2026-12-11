// Kit de candidatura assistida: textos do seu CV para copiar, checklist e link.
// Nada é enviado: você revisa, cola no site e clica em Candidatar-se.

import { useMemo, useState } from 'react';
import { Linking, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { useVagas } from '../estado';
import { Botao, Texto, Toque, estilos as base } from '../componentes/base';
import { cores } from '../tema';

/** Destaca os trechos [entre colchetes] que você precisa completar. */
export function TextoComMarcas({ texto }) {
  const partes = String(texto).split(/(\[[^\]]+\])/).filter(Boolean);
  return (
    <Texto tamanho={14.5} cor={cores.texto} style={{ lineHeight: 22 }} selectable>
      {partes.map((p, i) => (/^\[.*\]$/.test(p)
        ? <Texto key={i} tamanho={14.5} cor={cores.ambar} style={{ backgroundColor: 'rgba(255,200,87,0.14)' }}>{p}</Texto>
        : p))}
    </Texto>
  );
}

export function BlocoCopiavel({ rotulo, texto, dica, i = 0 }) {
  const [copiado, setCopiado] = useState(false);
  async function copiar() {
    await Clipboard.setStringAsync(texto);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setCopiado(true);
    setTimeout(() => setCopiado(false), 1600);
  }
  return (
    <Animated.View entering={FadeInDown.delay(Math.min(i, 10) * 50).springify().damping(18)} style={[base.vidro, estilos.bloco]}>
      <View style={estilos.blocoTopo}>
        <Texto forte tamanho={13} cor={cores.texto2} style={{ flex: 1 }}>{rotulo}</Texto>
        <Toque onPress={copiar} haptico={false} rotulo={`Copiar: ${rotulo}`} style={[estilos.copiar, copiado && estilos.copiado]}>
          {copiado
            ? <Animated.View entering={ZoomIn.springify()}><Texto forte tamanho={12.5} cor="#06140A">✓ Copiado</Texto></Animated.View>
            : <Texto forte tamanho={12.5} cor={cores.ciano}>⧉ Copiar</Texto>}
        </Toque>
      </View>
      <TextoComMarcas texto={texto} />
      {dica ? <Texto tamanho={12.5} cor={cores.texto3} style={{ marginTop: 8 }}>{dica}</Texto> : null}
    </Animated.View>
  );
}

export default function Kit({ vaga, fechar }) {
  const d = useVagas();
  const kit = useMemo(() => d.kit(vaga), [d, vaga]);
  const [feitos, setFeitos] = useState({});
  const tudo = kit.blocos.map((b) => `${b.rotulo}\n${b.texto}`).join('\n\n');

  return (
    <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 6, paddingBottom: 40 }}>
      <Texto titulo tamanho={21}>Candidatura</Texto>
      <Texto cor={cores.texto2} tamanho={14} style={{ marginTop: 2 }}>{kit.titulo} · {kit.empresa}</Texto>
      <Texto cor={cores.texto3} tamanho={12.5} style={{ marginTop: 2 }}>nota {kit.nota}% · CV base {kit.cv}</Texto>

      <View style={estilos.aviso}>
        <Texto cor={cores.lima} forte>◆ </Texto>
        <Texto cor="#D9FFC2" tamanho={13.5} style={{ flex: 1, lineHeight: 19 }}>
          Nada é enviado automaticamente. Revise, complete o que está em amarelo, cole no site da vaga e clique em Candidatar-se você mesmo.
        </Texto>
      </View>

      <View style={{ flexDirection: 'row', gap: 10, marginBottom: 6 }}>
        {kit.url ? <Botao titulo="Abrir vaga ↗" onPress={() => Linking.openURL(kit.url)} style={{ flex: 1 }} /> : null}
        <Botao tipo="secundario" titulo="Copiar tudo" icone="⧉" onPress={async () => {
          await Clipboard.setStringAsync(tudo);
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        }} style={{ flex: 1 }} />
      </View>

      <Texto tamanho={11.5} cor={cores.texto3} style={estilos.secao}>RESPOSTAS PRONTAS PARA COPIAR</Texto>
      {kit.blocos.map((b, i) => <BlocoCopiavel key={b.id} i={i} rotulo={b.rotulo} texto={b.texto} dica={b.dica} />)}

      <Texto tamanho={11.5} cor={cores.texto3} style={estilos.secao}>CHECKLIST</Texto>
      {kit.checklist.map((c, i) => (
        <Toque key={i} onPress={() => setFeitos((f) => ({ ...f, [i]: !f[i] }))} rotulo={c} style={[base.vidro, estilos.check]}>
          <View style={[estilos.caixa, feitos[i] && estilos.caixaFeita]}>{feitos[i] ? <Texto forte tamanho={12} cor="#06140A">✓</Texto> : null}</View>
          <Texto tamanho={14} cor={feitos[i] ? cores.texto3 : cores.texto2} style={[{ flex: 1 }, feitos[i] && { textDecorationLine: 'line-through' }]}>{c}</Texto>
        </Toque>
      ))}

      {vaga.status !== 'aplicada' ? (
        <Botao titulo="✓ Já me candidatei" tipo="secundario" style={{ marginTop: 16 }} onPress={() => {
          d.mudarStatus(vaga.chave, 'aplicada');
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
          fechar();
        }} />
      ) : null}
    </ScrollView>
  );
}

const estilos = StyleSheet.create({
  aviso: { flexDirection: 'row', padding: 12, borderRadius: 14, marginVertical: 16, borderWidth: 1, borderColor: 'rgba(168,255,96,0.3)', backgroundColor: 'rgba(168,255,96,0.06)' },
  secao: { letterSpacing: 1.8, marginTop: 18, marginBottom: 10 },
  bloco: { padding: 14, marginBottom: 10, borderRadius: 16 },
  blocoTopo: { flexDirection: 'row', alignItems: 'center', marginBottom: 8, gap: 10 },
  copiar: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10, borderWidth: 1, borderColor: 'rgba(56,232,255,0.35)', backgroundColor: 'rgba(56,232,255,0.06)' },
  copiado: { backgroundColor: cores.lima, borderColor: cores.lima },
  check: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, marginBottom: 8, borderRadius: 14 },
  caixa: { width: 22, height: 22, borderRadius: 7, borderWidth: 1.5, borderColor: cores.bordaForte, alignItems: 'center', justifyContent: 'center' },
  caixaFeita: { backgroundColor: cores.lima, borderColor: cores.lima },
});
