// Lista de vagas: números do dia, busca na Gupy ao vivo, filtros e cartões animados.

import { useMemo, useRef, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, TextInput, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut, LinearTransition } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { useVagas } from '../estado';
import Logo from '../componentes/Logo';
import { AnelNota, Botao, Chip, Pulso, Texto, Toque, estilos as base } from '../componentes/base';
import { cores, corFrente, nomeCurtoFrente, fontes } from '../tema';

const FRENTES = [['todas', 'Todas'], ['qa', 'QA'], ['agtech', 'Agtech'], ['agricola', 'Agrícola']];
const FILTROS_STATUS = [['abertas', 'Em aberto'], ['aplicada', 'Aplicadas'], ['entrevista', 'Entrevista'], ['todas', 'Todas']];

function quando(iso) {
  if (!iso) return 'nunca';
  const min = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (min < 1) return 'agora';
  if (min < 60) return `há ${min} min`;
  if (min < 1440) return `há ${Math.round(min / 60)} h`;
  return `há ${Math.round(min / 1440)} dias`;
}

function Kpi({ valor, rotulo, cor, i }) {
  return (
    <Animated.View entering={FadeInDown.delay(120 + i * 70).springify().damping(16)} style={[base.vidro, estilos.kpi]}>
      <Texto titulo tamanho={26} cor={cor}>{valor}</Texto>
      <Texto tamanho={11.5} cor={cores.texto3}>{rotulo}</Texto>
    </Animated.View>
  );
}

function Cartao({ v, i, abrir }) {
  const cor = corFrente[v.frente] || cores.ciano;
  return (
    <Animated.View entering={FadeInDown.delay(Math.min(i, 8) * 55).springify().damping(17)} layout={LinearTransition.springify().damping(18)}>
      <Toque onPress={() => abrir(v.chave)} rotulo={`${v.titulo}, ${v.empresa}, nota ${v.nota}`}
        style={[base.vidro, estilos.cartao, v.destaque && estilos.cartaoDestaque]}>
        <View style={[estilos.faixa, { backgroundColor: cor }]} />
        <AnelNota nota={v.nota} atraso={150 + Math.min(i, 8) * 55} provisoria={v.provisoria} />
        <View style={{ flex: 1, marginLeft: 14 }}>
          <Texto forte tamanho={15.5} numberOfLines={2}>{v.titulo}</Texto>
          <Texto cor={cores.texto2} tamanho={13.5} numberOfLines={1} style={{ marginTop: 2 }}>{v.empresa}</Texto>
          <View style={estilos.chips}>
            <Chip texto={nomeCurtoFrente[v.frente] || v.frente} cor={cor} ativo />
            <Chip texto={v.modelo === 'remoto' ? 'Remoto' : [v.modelo, v.cidade].filter(Boolean).join(' · ')} />
            {v.fonte === 'colado' ? <Chip texto={`✎ ${v.site}`} /> : null}
            {v.provisoria ? <Chip texto="provisória" cor={cores.ambar} ativo /> : null}
            {['aplicada', 'entrevista', 'recusada'].includes(v.status) ? <Chip texto={v.status} cor={v.status === 'recusada' ? cores.rosa : cores.lima} ativo /> : null}
          </View>
        </View>
        {v.destaque ? <Texto tamanho={16} cor={cores.lima} style={estilos.estrela}>★</Texto> : null}
      </Toque>
    </Animated.View>
  );
}

export default function TelaVagas({ abrir }) {
  const d = useVagas();
  const insets = useSafeAreaInsets();
  const [frente, setFrente] = useState('todas');
  const [filtroStatus, setFiltroStatus] = useState('abertas');
  const [busca, setBusca] = useState('');
  const [buscando, setBuscando] = useState(false);
  const [log, setLog] = useState([]);
  const lista = useRef(null);

  const vagas = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return d.vagas.filter((v) => {
      if (frente !== 'todas' && v.frente !== frente) return false;
      if (filtroStatus === 'abertas' && ['aplicada', 'entrevista', 'recusada'].includes(v.status)) return false;
      if (!['abertas', 'todas'].includes(filtroStatus) && v.status !== filtroStatus) return false;
      return !termo || `${v.titulo} ${v.empresa}`.toLowerCase().includes(termo);
    });
  }, [d.vagas, frente, filtroStatus, busca]);

  const destaques = d.vagas.filter((v) => v.destaque).length;
  const aplicadas = d.vagas.filter((v) => ['aplicada', 'entrevista'].includes(v.status)).length;

  async function buscar() {
    if (buscando) return;
    setBuscando(true);
    setLog(['Iniciando…']);
    try {
      const r = await d.buscar((linha) => setLog((l) => [...l.slice(-4), String(linha).trim()]));
      setLog((l) => [...l.slice(-3), `✓ ${r.avaliadas.length} novas avaliadas · ${r.descartadas.length} descartadas · ${r.requisicoes} requisições (${r.doCache} do cache)`]);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      if (r.erros.length) setLog((l) => [...l, `⚠ ${r.erros.length} consulta(s) falharam`]);
    } catch (e) {
      setLog((l) => [...l, `✗ ${e.message}`]);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
    } finally {
      setBuscando(false);
    }
  }

  const cabecalho = (
    <View>
      <Animated.View entering={FadeIn.duration(500)} style={estilos.topo}>
        <Logo tamanho={40} />
        <View style={{ marginLeft: 12, flex: 1 }}>
          <Texto titulo tamanho={28}>Vagas</Texto>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Pulso cor={buscando ? cores.ciano : cores.lima} tamanho={7} />
            <Texto tamanho={12.5} cor={cores.texto3}>{buscando ? 'buscando na Gupy…' : `última busca ${quando(d.ultimaBusca)}`}</Texto>
          </View>
        </View>
      </Animated.View>

      <View style={estilos.kpis}>
        <Kpi i={0} valor={d.vagas.length} rotulo="avaliadas" cor={cores.texto} />
        <Kpi i={1} valor={destaques} rotulo="destaques ≥80%" cor={cores.lima} />
        <Kpi i={2} valor={aplicadas} rotulo="em andamento" cor={cores.violeta} />
      </View>

      <Botao titulo={buscando ? 'Buscando…' : 'Buscar novas vagas'} icone="◆" onPress={buscar} desativado={buscando} style={{ marginTop: 14 }} />
      {log.length ? (
        <Animated.View entering={FadeInDown.springify()} exiting={FadeOut} style={[base.vidro, estilos.log]}>
          {log.map((l, i) => (
            <Texto key={`${i}-${l}`} tamanho={11.5} cor={i === log.length - 1 ? cores.ciano : cores.texto3} style={{ fontFamily: 'monospace' }} numberOfLines={2}>{l}</Texto>
          ))}
        </Animated.View>
      ) : null}

      <View style={[base.vidro, estilos.campoBusca]}>
        <Texto cor={cores.texto3}>⌕ </Texto>
        <TextInput value={busca} onChangeText={setBusca} placeholder="Buscar por cargo ou empresa" placeholderTextColor={cores.texto3}
          style={estilos.input} />
      </View>
      <View style={estilos.linhaChips}>
        {FRENTES.map(([id, nome]) => <Chip key={id} texto={nome} cor={corFrente[id] || cores.ciano} ativo={frente === id} onPress={() => setFrente(id)} />)}
      </View>
      <View style={estilos.linhaChips}>
        {FILTROS_STATUS.map(([id, nome]) => <Chip key={id} texto={nome} cor={cores.violeta} ativo={filtroStatus === id} onPress={() => setFiltroStatus(id)} />)}
      </View>
      <Texto tamanho={12} cor={cores.texto3} style={{ marginBottom: 10, letterSpacing: 1.5 }}>
        {vagas.length} VAGA{vagas.length === 1 ? '' : 'S'} · {d.descartadas.length} DESCARTADAS PELOS FILTROS
      </Texto>
    </View>
  );

  return (
    <FlatList
      ref={lista}
      data={vagas}
      keyExtractor={(v) => v.chave}
      renderItem={({ item, index }) => <Cartao v={item} i={index} abrir={abrir} />}
      ListHeaderComponent={cabecalho}
      ListEmptyComponent={(
        <Animated.View entering={FadeIn} style={[base.vidro, { padding: 22, alignItems: 'center' }]}>
          <Texto cor={cores.texto2}>Nenhuma vaga com esses filtros.</Texto>
        </Animated.View>
      )}
      contentContainerStyle={{ paddingTop: insets.top + 12, paddingHorizontal: 16, paddingBottom: 130 }}
      refreshControl={<RefreshControl refreshing={false} onRefresh={buscar} tintColor={cores.ciano} colors={[cores.ciano]} progressBackgroundColor={cores.fundo2} />}
      keyboardShouldPersistTaps="handled"
    />
  );
}

const estilos = StyleSheet.create({
  topo: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
  kpis: { flexDirection: 'row', gap: 10 },
  kpi: { flex: 1, paddingVertical: 12, paddingHorizontal: 12 },
  log: { marginTop: 10, padding: 12, gap: 3 },
  campoBusca: { flexDirection: 'row', alignItems: 'center', marginTop: 14, paddingHorizontal: 14, borderRadius: 14 },
  input: { flex: 1, color: cores.texto, fontFamily: fontes.texto, fontSize: 15, paddingVertical: 11 },
  linhaChips: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 10 },
  cartao: { flexDirection: 'row', alignItems: 'center', padding: 14, paddingLeft: 18, marginBottom: 10, overflow: 'hidden' },
  cartaoDestaque: { borderColor: 'rgba(168,255,96,0.45)', backgroundColor: 'rgba(168,255,96,0.05)' },
  faixa: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 8 },
  estrela: { position: 'absolute', top: 10, right: 12 },
});
