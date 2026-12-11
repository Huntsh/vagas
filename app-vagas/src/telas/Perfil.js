// Texto do perfil da Gupy para colar campo por campo (gerado dos seus CVs).

import { useMemo } from 'react';
import { Linking } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useVagas } from '../estado';
import Pagina from '../componentes/Pagina';
import { Botao, Texto } from '../componentes/base';
import { BlocoCopiavel } from './Kit';
import { cores } from '../tema';

export default function TelaPerfil() {
  const d = useVagas();
  const perfil = useMemo(() => d.perfil(), [d]);
  const url = d.cfg.gupy?.perfil_url;
  let i = 0;
  return (
    <Pagina titulo="Perfil Gupy" subtitulo="Montado a partir dos seus CVs. Atualize uma vez: vale para todas as empresas. Nada foi inventado.">
      {/^https:\/\/[a-z0-9-]+\.gupy\.io\//.test(url || '') ? (
        <Botao tipo="secundario" titulo="Abrir meu perfil na Gupy ↗" onPress={() => Linking.openURL(url)} style={{ marginBottom: 12 }} />
      ) : null}
      {perfil.avisos.map((a) => <BlocoCopiavel key={a} rotulo="⚠ Confira" texto={a} />)}
      {perfil.secoes.map((s) => (
        <Animated.View key={s.titulo} entering={FadeInDown.springify().damping(18)}>
          <Texto tamanho={11.5} cor={cores.texto3} style={{ letterSpacing: 1.8, marginTop: 18, marginBottom: 6 }}>{s.titulo.toUpperCase()}</Texto>
          {s.dica ? <Texto tamanho={12.5} cor={cores.texto3} style={{ marginBottom: 10 }}>{s.dica}</Texto> : null}
          {s.campos.map((c) => <BlocoCopiavel key={c.rotulo} i={i++} rotulo={c.rotulo} texto={c.valor} />)}
        </Animated.View>
      ))}
    </Pagina>
  );
}
