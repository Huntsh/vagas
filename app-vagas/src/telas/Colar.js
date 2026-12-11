// Colar vaga (LinkedIn, Agrobase, qualquer site). Nenhum site é acessado:
// você cola o texto e o app avalia com as mesmas regras da Gupy.

import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeIn, LinearTransition } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { useVagas } from '../estado';
import Pagina, { Campo } from '../componentes/Pagina';
import { Botao, Texto, Toque, estilos as base } from '../componentes/base';
import { cores } from '../tema';

const VAZIO = { titulo: '', empresa: '', local: '', url: '', texto: '' };

export default function TelaColar({ base: vagaBase, limparBase, abrir }) {
  const d = useVagas();
  const [modo, setModo] = useState('vaga');
  const [f, setF] = useState(VAZIO);
  const [lista, setLista] = useState('');
  const [resultado, setResultado] = useState(null);
  const [erro, setErro] = useState('');

  useEffect(() => {
    if (!vagaBase) return;
    setModo('vaga');
    setF({
      titulo: vagaBase.titulo,
      empresa: vagaBase.empresa === 'Empresa não informada' ? '' : vagaBase.empresa,
      local: vagaBase.modelo === 'remoto' ? 'Remoto' : [vagaBase.cidade, vagaBase.estado].filter(Boolean).join(', '),
      url: vagaBase.url || '',
      texto: vagaBase.descricao || '',
    });
    limparBase();
  }, [vagaBase, limparBase]);

  const muda = (k) => (v) => setF((x) => ({ ...x, [k]: v }));

  function avaliar() {
    setErro('');
    try {
      let r;
      if (modo === 'vaga') {
        if (!f.titulo.trim()) throw new Error('Informe o título da vaga.');
        r = { lidas: 1, ...d.colarVaga(f) };
      } else {
        if (!lista.trim()) throw new Error('Cole o alerta ou a lista.');
        r = d.colarLista(lista);
      }
      setResultado(r);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      if (modo === 'vaga') setF(VAZIO); else setLista('');
    } catch (e) {
      setErro(e.message);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
    }
  }

  return (
    <Pagina titulo="Colar vaga" subtitulo="LinkedIn, Agrobase ou qualquer site. Nenhum site é acessado: você cola, o app avalia.">
      <View style={estilos.abas}>
        {[['vaga', 'Uma vaga'], ['lista', 'Alerta / lista']].map(([id, nome]) => (
          <Toque key={id} onPress={() => setModo(id)} externo={{ flex: 1 }} style={[estilos.aba, modo === id && estilos.abaAtiva]}>
            <Texto forte={modo === id} cor={modo === id ? cores.ciano : cores.texto2} tamanho={14}>{nome}</Texto>
          </Toque>
        ))}
      </View>

      <Animated.View key={modo} entering={FadeIn.duration(250)} layout={LinearTransition}>
        {modo === 'vaga' ? (
          <>
            <Campo rotulo="Título da vaga *" value={f.titulo} onChangeText={muda('titulo')} />
            <Campo rotulo="Empresa" value={f.empresa} onChangeText={muda('empresa')} />
            <Campo rotulo="Local e modelo" value={f.local} onChangeText={muda('local')} placeholder="Pelotas, RS (Presencial) ou Remoto"
              dica='Escreva "Remoto", "Híbrido" ou "Presencial" se souber.' />
            <Campo rotulo="Link da vaga" value={f.url} onChangeText={muda('url')} placeholder="https://…" autoCapitalize="none" keyboardType="url"
              dica="Só é guardado; o app não abre o link sozinho." />
            <Campo rotulo="Texto da vaga" value={f.texto} onChangeText={muda('texto')} multilinha linhas={9}
              placeholder="Cole a descrição completa (requisitos, atividades…)" dica="Sem o texto, a nota fica provisória (só pelo título)." />
          </>
        ) : (
          <Campo rotulo="Alerta ou lista de vagas" value={lista} onChangeText={setLista} multilinha linhas={14}
            placeholder={'Cole o e-mail de alerta do LinkedIn, ou uma vaga por linha:\nTécnico Agrícola | Cooperativa X | Pelotas, RS | https://…'}
            dica='Funciona com o e-mail copiado com os links, linhas separadas por "|" ou blocos (título, empresa, local).' />
        )}
      </Animated.View>

      {erro ? <Animated.View entering={FadeInDown}><Texto cor={cores.rosa} style={{ marginBottom: 10 }}>{erro}</Texto></Animated.View> : null}
      <Botao titulo="Avaliar" icone="◆" onPress={avaliar} />

      {resultado ? (
        <Animated.View entering={FadeInDown.springify().damping(17)} style={[base.vidro, { padding: 14, marginTop: 16 }]}>
          <Texto cor={cores.texto2} tamanho={13.5} style={{ marginBottom: 8 }}>
            {resultado.lidas} lida(s): {resultado.avaliadas.length} nova(s), {resultado.atualizadas.length} reavaliada(s), {resultado.descartadas.length} descartada(s), {resultado.repetidas.length} repetida(s).
          </Texto>
          {[...resultado.avaliadas, ...resultado.atualizadas].map(({ vaga, aval }) => (
            <Toque key={`${vaga.fonte}:${vaga.id}`} onPress={() => abrir(`${vaga.fonte}:${vaga.id}`)} style={{ paddingVertical: 6 }}>
              <Texto cor={cores.ciano} tamanho={14}>{aval.nota}%{aval.provisoria ? ' (provisória)' : ''} · {vaga.titulo} · {vaga.empresa}</Texto>
            </Toque>
          ))}
          {resultado.descartadas.map(({ vaga, motivo }, i) => (
            <Texto key={`d${i}`} cor={cores.texto3} tamanho={13} style={{ paddingVertical: 4 }}>✗ {vaga.titulo}: {motivo}</Texto>
          ))}
          {resultado.repetidas.map(({ chave, vaga }) => (
            <Texto key={chave} cor={cores.texto3} tamanho={13} style={{ paddingVertical: 4 }}>↺ {vaga.titulo}: já estava na lista</Texto>
          ))}
        </Animated.View>
      ) : null}
    </Pagina>
  );
}

const estilos = StyleSheet.create({
  abas: { flexDirection: 'row', padding: 4, borderRadius: 14, borderWidth: 1, borderColor: cores.borda, backgroundColor: 'rgba(0,0,0,0.25)', marginBottom: 16 },
  aba: { alignItems: 'center', paddingVertical: 9, borderRadius: 10 },
  abaAtiva: { backgroundColor: 'rgba(56,232,255,0.14)', borderWidth: 1, borderColor: 'rgba(56,232,255,0.35)' },
});
