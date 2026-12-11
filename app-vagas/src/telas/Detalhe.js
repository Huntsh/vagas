// Detalhe da vaga: nota, composição animada, motivos, alertas, o que falta e status.

import { useEffect } from 'react';
import { Linking, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, useAnimatedStyle, useSharedValue, withDelay, withTiming, Easing } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { useVagas } from '../estado';
import { AnelNota, Botao, Chip, Texto, Toque, estilos as base } from '../componentes/base';
import { cores, corFrente, nomeCurtoFrente } from '../tema';
import { STATUS } from '../nucleo';

const PARTES = [['cv', 'CV', cores.ciano], ['titulo', 'Título', cores.violeta], ['nivel', 'Nível', cores.ambar], ['local', 'Local', cores.lima]];

function Segmento({ valor, cor, i }) {
  const w = useSharedValue(0);
  useEffect(() => {
    w.value = withDelay(250 + i * 110, withTiming(valor, { duration: 700, easing: Easing.out(Easing.cubic) }));
  }, [valor, i, w]);
  const estilo = useAnimatedStyle(() => ({ width: `${w.value}%` }));
  return <Animated.View style={[{ height: '100%', backgroundColor: cor }, estilo]} />;
}

function Lista({ titulo, itens, marca, cor, atraso }) {
  if (!itens?.length) return null;
  return (
    <Animated.View entering={FadeInDown.delay(atraso).springify().damping(18)} style={{ marginTop: 22 }}>
      <Texto tamanho={11.5} cor={cores.texto3} style={estilos.secao}>{titulo}</Texto>
      {itens.map((t, i) => (
        <View key={i} style={[base.vidro, estilos.item]}>
          <Texto forte cor={cor} style={{ width: 18 }}>{marca}</Texto>
          <Texto tamanho={14} cor={cores.texto2} style={{ flex: 1, lineHeight: 20 }}>{t}</Texto>
        </View>
      ))}
    </Animated.View>
  );
}

export default function Detalhe({ vaga: v, prepararKit, colarTexto }) {
  const d = useVagas();
  const c = v.componentes;
  const cor = corFrente[v.frente] || cores.ciano;
  const site = v.site || 'Gupy';

  return (
    <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 6, paddingBottom: 40 }}>
      <Animated.View entering={FadeInDown.springify().damping(17)} style={estilos.topo}>
        <AnelNota nota={v.nota} tamanho={92} espessura={7} atraso={120} provisoria={v.provisoria} />
        <View style={{ flex: 1, marginLeft: 16 }}>
          <Texto titulo tamanho={20} style={{ lineHeight: 25 }}>{v.titulo}</Texto>
          <Texto cor={cores.texto2} tamanho={14.5} style={{ marginTop: 4 }}>{v.empresa}</Texto>
          <Texto forte cor={v.provisoria ? cores.ambar : v.destaque ? cores.lima : cores.ciano} tamanho={13.5} style={{ marginTop: 6 }}>
            {v.recomendacao}{v.destaque ? ' ★' : ''}
          </Texto>
        </View>
      </Animated.View>

      <View style={estilos.chips}>
        <Chip texto={nomeCurtoFrente[v.frente] || v.frente} cor={cor} ativo />
        <Chip texto={v.modelo === 'remoto' ? 'Remoto' : [v.modelo, v.cidade].filter(Boolean).join(' · ')} />
        <Chip texto={`CV: ${v.cv}`} />
        {v.publicadaEm ? <Chip texto={`publicada ${v.publicadaEm.split('-').reverse().join('/')}`} /> : null}
      </View>

      <Animated.View entering={FadeInDown.delay(80).springify().damping(18)} style={{ marginTop: 18 }}>
        <Texto tamanho={11.5} cor={cores.texto3} style={estilos.secao}>COMPOSIÇÃO DA NOTA</Texto>
        <View style={estilos.barra}>
          {PARTES.map(([k, , corParte], i) => <Segmento key={k} valor={Math.max(0, c[k])} cor={corParte} i={i} />)}
        </View>
        <View style={estilos.legenda}>
          {PARTES.map(([k, nome, corParte]) => (
            <View key={k} style={estilos.legendaItem}>
              <View style={[estilos.ponto, { backgroundColor: corParte }]} />
              <Texto tamanho={12} cor={cores.texto2}>{nome} {Math.round(c[k] * 10) / 10}</Texto>
            </View>
          ))}
          {c.penalidade ? <Texto tamanho={12} cor={cores.rosa}>Alertas −{c.penalidade}</Texto> : null}
        </View>
      </Animated.View>

      <Lista titulo="POR QUE ESTA NOTA" itens={v.motivos} marca="✓" cor={cores.lima} atraso={140} />
      <Lista titulo="ALERTAS" itens={[...(v.alertas || []), ...(v.marcacoes || [])]} marca="!" cor={cores.ambar} atraso={200} />
      <Lista titulo="O QUE FALTA PARA FICAR MAIS COMPETITIVO" itens={v.faltas} marca="+" cor={cores.violeta} atraso={260} />
      {v.faltas?.length ? <Texto tamanho={12} cor={cores.texto3} style={{ marginTop: 6 }}>Só inclua algo no CV se for verdade. O app aponta, mas nunca escreve no seu CV.</Texto> : null}

      <Animated.View entering={FadeInDown.delay(320).springify().damping(18)} style={{ marginTop: 24 }}>
        <Texto tamanho={11.5} cor={cores.texto3} style={estilos.secao}>STATUS DA CANDIDATURA</Texto>
        <View style={estilos.status}>
          {STATUS.map((st) => {
            const ativo = v.status === st;
            return (
              <Toque key={st} onPress={() => { d.mudarStatus(v.chave, st); Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); }}
                rotulo={`Status ${st}`} style={[estilos.botaoStatus, ativo && estilos.botaoStatusAtivo]}>
                <Texto tamanho={13} forte={ativo} cor={ativo ? cores.ciano : cores.texto2}>{st}</Texto>
              </Toque>
            );
          })}
        </View>
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(380).springify().damping(18)} style={{ marginTop: 24, gap: 10 }}>
        <Botao titulo="Preparar candidatura" icone="◆" onPress={prepararKit} />
        {v.url ? <Botao tipo="secundario" titulo={`Abrir vaga ${site === 'Gupy' ? 'na Gupy' : site === 'LinkedIn' ? 'no LinkedIn' : site === 'Agrobase' ? 'no Agrobase' : `em ${site}`} ↗`} onPress={() => Linking.openURL(v.url)} /> : null}
        {v.fonte === 'colado' ? <Botao tipo="secundario" titulo={v.provisoria ? 'Colar texto completo' : 'Atualizar texto'} icone="✎" onPress={colarTexto} /> : null}
      </Animated.View>
    </ScrollView>
  );
}

const estilos = StyleSheet.create({
  topo: { flexDirection: 'row', alignItems: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 16 },
  secao: { letterSpacing: 1.8, marginBottom: 8 },
  barra: { flexDirection: 'row', height: 12, borderRadius: 6, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.06)' },
  legenda: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 10 },
  legendaItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  ponto: { width: 9, height: 9, borderRadius: 3 },
  item: { flexDirection: 'row', padding: 12, marginBottom: 8, borderRadius: 14 },
  status: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  botaoStatus: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 12, borderWidth: 1, borderColor: cores.borda, backgroundColor: cores.vidro },
  botaoStatusAtivo: { borderColor: cores.ciano, backgroundColor: 'rgba(56,232,255,0.12)' },
});
