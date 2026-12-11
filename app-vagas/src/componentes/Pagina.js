// Moldura das abas: título com entrada animada, rolagem e espaço para a barra de abas.

import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Texto } from './base';
import { cores, fontes } from '../tema';

export default function Pagina({ titulo, subtitulo, children }) {
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 16, paddingHorizontal: 16, paddingBottom: 140 }} keyboardShouldPersistTaps="handled">
        <Animated.View entering={FadeInDown.springify().damping(17)}>
          <Texto titulo tamanho={28}>{titulo}</Texto>
          {subtitulo ? <Texto cor={cores.texto3} tamanho={13.5} style={{ marginTop: 4, lineHeight: 19 }}>{subtitulo}</Texto> : null}
        </Animated.View>
        <View style={{ marginTop: 18 }}>{children}</View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function Campo({ rotulo, dica, multilinha, linhas = 8, ...props }) {
  return (
    <View style={{ marginBottom: 14 }}>
      <Texto forte tamanho={13} cor={cores.texto2} style={{ marginBottom: 6 }}>{rotulo}</Texto>
      <TextInput
        placeholderTextColor={cores.texto3}
        multiline={multilinha}
        textAlignVertical={multilinha ? 'top' : 'center'}
        style={[estilos.input, multilinha && { minHeight: linhas * 20, fontFamily: 'monospace', fontSize: 13 }]}
        {...props}
      />
      {dica ? <Texto tamanho={12} cor={cores.texto3} style={{ marginTop: 5 }}>{dica}</Texto> : null}
    </View>
  );
}

export const estilos = StyleSheet.create({
  input: {
    color: cores.texto, fontFamily: fontes.texto, fontSize: 15, paddingHorizontal: 14, paddingVertical: 11,
    borderRadius: 14, borderWidth: 1, borderColor: cores.borda, backgroundColor: 'rgba(0,0,0,0.3)',
  },
});
