// App público: a pessoa configura o próprio perfil (CV, cidade, áreas).
// Tudo fica só no celular dela.

import { useState } from 'react';
import { StyleSheet, Switch, View } from 'react-native';
import Animated, { FadeInDown, FadeIn } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { useVagas } from '../estado';
import Pagina, { Campo } from '../componentes/Pagina';
import Logo from '../componentes/Logo';
import { Botao, Chip, Texto, estilos as base } from '../componentes/base';
import { cores, corFrente } from '../tema';

const lista = (t) => String(t).split(/[,;\n]/).map((x) => x.trim()).filter(Boolean);

export default function Configurar({ aoConcluir }) {
  const d = useVagas();
  const atual = d.perfil;
  const frentesCfg = d.cfgBase.frentes;
  const [cv, setCv] = useState(atual?.cv || '');
  const [cidades, setCidades] = useState((atual?.cidades || []).join(', '));
  const [estado, setEstado] = useState(atual?.estado || '');
  const [remoto, setRemoto] = useState(atual?.remoto ?? true);
  const [frentes, setFrentes] = useState(atual?.frentes || Object.keys(frentesCfg));
  const [palavras, setPalavras] = useState(() => Object.fromEntries(Object.entries(frentesCfg).map(([id, f]) => [
    id, (atual?.palavras?.[id] || f.palavras_busca || []).join(', '),
  ])));
  const [erro, setErro] = useState('');

  function salvar() {
    const cidadesLista = lista(cidades);
    if (cv.trim().length < 150) return setErro('Cole o seu CV completo (experiências, formação, cursos e competências).');
    if (!frentes.length) return setErro('Escolha pelo menos uma área.');
    if (!remoto && !cidadesLista.length) return setErro('Informe uma cidade para vagas presenciais ou aceite vagas remotas.');
    if (cidadesLista.length && !estado.trim()) return setErro('Informe o estado da sua cidade (ex.: Rio Grande do Sul).');
    d.salvarPerfil({
      cv: cv.trim(),
      cidades: cidadesLista,
      estado: estado.trim(),
      remoto,
      frentes,
      palavras: Object.fromEntries(Object.entries(palavras).map(([id, t]) => [id, lista(t)])),
    });
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    aoConcluir?.();
    return undefined;
  }

  return (
    <Pagina titulo={atual ? 'Meu perfil' : 'Bem-vindo'} subtitulo="Configure uma vez. Seu CV fica só neste celular: o app não envia seus dados para lugar nenhum.">
      {!atual ? (
        <Animated.View entering={FadeIn.duration(600)} style={{ alignItems: 'center', marginBottom: 18 }}>
          <Logo tamanho={84} animado />
        </Animated.View>
      ) : null}

      <Animated.View entering={FadeInDown.delay(80).springify().damping(18)} style={[base.vidro, estilos.caixa]}>
        <Texto titulo tamanho={16}>1. Seu CV</Texto>
        <Texto cor={cores.texto3} tamanho={12.5} style={estilos.ajuda}>
          {'Cole o texto do seu CV. Para o kit de candidatura ficar melhor, use títulos como "## Experiência", "## Escolaridade", "## Cursos" e "## Competências".'}
        </Texto>
        <Campo rotulo="Texto do CV" value={cv} onChangeText={setCv} multilinha linhas={12}
          placeholder={'# Seu Nome\n**CNH:** categoria B\n\n## Experiência\n### Empresa\n**Cargo**\n2024–2025\n- O que você fez…'} />
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(140).springify().damping(18)} style={[base.vidro, estilos.caixa]}>
        <Texto titulo tamanho={16}>2. Onde você quer trabalhar</Texto>
        <Campo rotulo="Cidade(s) para vagas presenciais ou híbridas" value={cidades} onChangeText={setCidades} placeholder="Pelotas, Rio Grande"
          dica="Separe por vírgula. Vagas presenciais de outras cidades são descartadas." />
        <Campo rotulo="Estado" value={estado} onChangeText={setEstado} placeholder="Rio Grande do Sul" />
        <View style={estilos.linha}>
          <Texto cor={cores.texto2} style={{ flex: 1 }}>Aceito vagas remotas (de qualquer lugar)</Texto>
          <Switch value={remoto} onValueChange={setRemoto} trackColor={{ true: cores.ciano, false: cores.borda }} thumbColor={cores.texto} />
        </View>
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(200).springify().damping(18)} style={[base.vidro, estilos.caixa]}>
        <Texto titulo tamanho={16}>3. Áreas e palavras de busca</Texto>
        <Texto cor={cores.texto3} tamanho={12.5} style={estilos.ajuda}>O app busca na Gupy por estas palavras e dá a nota pelo vocabulário de cada área.</Texto>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 10 }}>
          {Object.entries(frentesCfg).map(([id, f]) => (
            <Chip key={id} texto={f.nome} cor={corFrente[id] || cores.ciano} ativo={frentes.includes(id)}
              onPress={() => setFrentes((x) => (x.includes(id) ? x.filter((y) => y !== id) : [...x, id]))} />
          ))}
        </View>
        {Object.entries(frentesCfg).filter(([id]) => frentes.includes(id)).map(([id, f]) => (
          <Campo key={id} rotulo={`Palavras: ${f.nome}`} value={palavras[id]} onChangeText={(t) => setPalavras((p) => ({ ...p, [id]: t }))}
            dica="Separe por vírgula." />
        ))}
      </Animated.View>

      {erro ? <Texto cor={cores.rosa} style={{ marginVertical: 8 }}>{erro}</Texto> : null}
      <Botao titulo={atual ? 'Salvar e reavaliar vagas' : 'Começar'} icone="◆" onPress={salvar} style={{ marginTop: 6 }} />
    </Pagina>
  );
}

const estilos = StyleSheet.create({
  caixa: { padding: 16, marginBottom: 14 },
  ajuda: { marginTop: 6, marginBottom: 12, lineHeight: 18 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
