import { useCallback, useEffect, useState } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import * as SystemUI from 'expo-system-ui';
import { useFonts } from 'expo-font';
import { SpaceGrotesk_600SemiBold } from '@expo-google-fonts/space-grotesk/600SemiBold';
import { SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk/700Bold';
import { DMSans_400Regular } from '@expo-google-fonts/dm-sans/400Regular';
import { DMSans_500Medium } from '@expo-google-fonts/dm-sans/500Medium';
import { DMSans_700Bold } from '@expo-google-fonts/dm-sans/700Bold';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ProvedorEstado, useVagas } from './src/estado';
import { Fundo } from './src/componentes/base';
import BarraAbas from './src/componentes/BarraAbas';
import Folha from './src/componentes/Folha';
import Abertura from './src/telas/Abertura';
import TelaVagas from './src/telas/Vagas';
import TelaColar from './src/telas/Colar';
import TelaPerfil from './src/telas/Perfil';
import TelaAjustes from './src/telas/Ajustes';
import Detalhe from './src/telas/Detalhe';
import Kit from './src/telas/Kit';
import Configurar from './src/telas/Configurar';
import { cores } from './src/tema';

SplashScreen.preventAutoHideAsync().catch(() => {});
SystemUI.setBackgroundColorAsync(cores.fundo).catch(() => {});

function Conteudo() {
  const dados = useVagas();
  const [aba, setAba] = useState('vagas');
  const [detalhe, setDetalhe] = useState(null); // chave da vaga
  const [kit, setKit] = useState(null); // chave da vaga
  const [colarBase, setColarBase] = useState(null);
  const [editandoPerfil, setEditandoPerfil] = useState(false);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (editandoPerfil) { setEditandoPerfil(false); return true; }
      if (kit) { setKit(null); return true; }
      if (detalhe) { setDetalhe(null); return true; }
      if (aba !== 'vagas') { setAba('vagas'); return true; }
      return false;
    });
    return () => sub.remove();
  }, [kit, detalhe, aba, editandoPerfil]);

  if (!dados) return null;
  // App público: primeiro a pessoa configura o próprio perfil.
  if (dados.precisaConfigurar || editandoPerfil) return <Configurar aoConcluir={() => setEditandoPerfil(false)} />;
  const vagaDetalhe = detalhe && dados.vagas.find((v) => v.chave === detalhe);
  const vagaKit = kit && dados.vagas.find((v) => v.chave === kit);

  return (
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1 }}>
        {aba === 'vagas' && <TelaVagas abrir={setDetalhe} />}
        {aba === 'colar' && <TelaColar base={colarBase} limparBase={() => setColarBase(null)} abrir={setDetalhe} />}
        {aba === 'perfil' && <TelaPerfil />}
        {aba === 'ajustes' && <TelaAjustes editarPerfil={() => setEditandoPerfil(true)} />}
      </View>
      <BarraAbas aba={aba} mudar={setAba} />
      <Folha visivel={Boolean(vagaDetalhe)} fechar={() => setDetalhe(null)}>
        {vagaDetalhe ? (
          <Detalhe
            vaga={vagaDetalhe}
            prepararKit={() => setKit(vagaDetalhe.chave)}
            colarTexto={() => { setColarBase(vagaDetalhe); setDetalhe(null); setAba('colar'); }}
          />
        ) : null}
      </Folha>
      <Folha visivel={Boolean(vagaKit)} fechar={() => setKit(null)} altura={0.94}>
        {vagaKit ? <Kit vaga={vagaKit} fechar={() => setKit(null)} /> : null}
      </Folha>
    </View>
  );
}

export default function App() {
  const [fontesProntas, erroFontes] = useFonts({
    SpaceGrotesk_600SemiBold, SpaceGrotesk_700Bold, DMSans_400Regular, DMSans_500Medium, DMSans_700Bold,
  });
  const [abertura, setAbertura] = useState(true);
  const pronto = fontesProntas || erroFontes;

  useEffect(() => {
    if (pronto) SplashScreen.hideAsync().catch(() => {});
  }, [pronto]);

  const fimAbertura = useCallback(() => setAbertura(false), []);
  if (!pronto) return null;

  return (
    <SafeAreaProvider>
      <ProvedorEstado>
        <View style={estilos.raiz}>
          <StatusBar style="light" />
          <Fundo />
          <Conteudo />
          {abertura ? <Abertura aoTerminar={fimAbertura} /> : null}
        </View>
      </ProvedorEstado>
    </SafeAreaProvider>
  );
}

const estilos = StyleSheet.create({
  raiz: { flex: 1, backgroundColor: cores.fundo },
});
