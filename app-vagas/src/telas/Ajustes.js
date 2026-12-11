// Ajustes: sincronizar com o PC e informações do app.

import { useState } from 'react';
import { View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { useVagas } from '../estado';
import Pagina, { Campo } from '../componentes/Pagina';
import Logo from '../componentes/Logo';
import { Botao, Pulso, Texto, estilos as base } from '../componentes/base';
import { cores } from '../tema';

function dataHora(iso) {
  if (!iso) return 'nunca';
  const d = new Date(iso);
  return `${d.toLocaleDateString('pt-BR')} ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
}

export default function TelaAjustes({ editarPerfil }) {
  const d = useVagas();
  const [pcUrl, setPcUrl] = useState(d.ajustes.pcUrl || 'http://');
  const [codigo, setCodigo] = useState(d.ajustes.codigo || '');
  const [sincronizando, setSincronizando] = useState(false);
  const [msg, setMsg] = useState(null);

  async function sincronizar() {
    setSincronizando(true);
    setMsg(null);
    try {
      const r = await d.sincronizar({ pcUrl: pcUrl.trim(), codigo: codigo.trim().toUpperCase() });
      setMsg({ ok: true, texto: `✓ Sincronizado. ${r.novasNoCelular} vaga(s) vieram do PC, ${r.recebidas} foram para o PC, ${r.aplicados} status atualizados no tracker.` });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } catch (e) {
      setMsg({ ok: false, texto: e.message });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
    } finally {
      setSincronizando(false);
    }
  }

  return (
    <Pagina titulo="Ajustes" subtitulo={d.publico ? 'Seu CV e suas vagas ficam só neste celular.' : 'O app funciona sozinho. Quando quiser, junte tudo com o PC.'}>
      {d.publico ? (
        <Animated.View entering={FadeInDown.delay(60).springify().damping(18)} style={[base.vidro, { padding: 16 }]}>
          <Texto titulo tamanho={17}>Meu perfil</Texto>
          <Texto cor={cores.texto3} tamanho={13} style={{ marginTop: 6, marginBottom: 14, lineHeight: 19 }}>
            {`CV, cidade (${(d.perfil?.cidades || []).join(', ') || 'só remoto'}) e áreas de busca. Ao salvar, as vagas são reavaliadas.`}
          </Texto>
          <Botao tipo="secundario" titulo="Editar meu perfil" icone="✎" onPress={editarPerfil} />
        </Animated.View>
      ) : (
      <Animated.View entering={FadeInDown.delay(60).springify().damping(18)} style={[base.vidro, { padding: 16 }]}>
        <Texto titulo tamanho={17}>Sincronizar com o PC</Texto>
        <Texto cor={cores.texto3} tamanho={13} style={{ marginTop: 6, marginBottom: 14, lineHeight: 19 }}>
          No PC, rode "npm run painel -- --celular". O terminal mostra o endereço e o código. Celular e PC precisam estar no mesmo Wi-Fi.
        </Texto>
        <Campo rotulo="Endereço do PC" value={pcUrl} onChangeText={setPcUrl} autoCapitalize="none" keyboardType="url" placeholder="http://192.168.0.10:4321" />
        <Campo rotulo="Código de pareamento" value={codigo} onChangeText={setCodigo} autoCapitalize="characters" placeholder="ABCD-EFGH-IJKL-MNOP" />
        <Botao titulo={sincronizando ? 'Sincronizando…' : 'Sincronizar agora'} icone="⟳" onPress={sincronizar} desativado={sincronizando} />
        {msg ? (
          <Animated.View entering={FadeInDown.springify()}>
            <Texto cor={msg.ok ? cores.lima : cores.rosa} tamanho={13.5} style={{ marginTop: 12, lineHeight: 19 }}>{msg.texto}</Texto>
          </Animated.View>
        ) : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14 }}>
          <Pulso cor={d.pendentes.length ? cores.ambar : cores.lima} tamanho={7} />
          <Texto cor={cores.texto3} tamanho={12.5}>
            última sincronização: {dataHora(d.ultimaSync)} · {d.pendentes.length} mudança(s) de status para enviar
          </Texto>
        </View>
      </Animated.View>
      )}

      <Animated.View entering={FadeInDown.delay(140).springify().damping(18)} style={[base.vidro, { padding: 16, marginTop: 14 }]}>
        <Texto titulo tamanho={17}>Seus dados</Texto>
        <Texto cor={cores.texto2} tamanho={13.5} style={{ marginTop: 8, lineHeight: 21 }}>
          {d.publico ? '' : `CVs: ${Object.values(d.cfg.frentes).map((f) => f.cv).filter((v, i, a) => a.indexOf(v) === i).join(', ')}\n`}
          {`Vagas salvas: ${Object.keys(d.store.vagas).length} (${d.vagas.length} avaliadas)\n`}
          {d.publico ? '' : `Dados do PC embutidos em: ${dataHora(d.embutidoEm)}\n`}
          {`Busca: Gupy, pausa de ${(Number(d.cfg.gupy?.pausa_ms) || 1500) / 1000}s entre requisições, cache de ${d.cfg.gupy?.cache_horas || 6}h`}
        </Texto>
        <Texto cor={cores.texto3} tamanho={12.5} style={{ marginTop: 10, lineHeight: 18 }}>
          {d.publico ? 'Tudo fica só neste celular.' : 'Tudo fica só neste celular e no seu PC.'} O app nunca envia candidatura: quem aplica é você.
        </Texto>
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(220).springify().damping(18)} style={{ alignItems: 'center', marginTop: 28, gap: 8 }}>
        <Logo tamanho={56} />
        <Texto titulo tamanho={18}>Vagas</Texto>
        <Texto cor={cores.texto3} tamanho={12} style={{ textAlign: 'center', lineHeight: 17 }}>
          {'Baseado no career-ops de @santifer (licença MIT).\nAdaptação Brasil.'}
        </Texto>
      </Animated.View>
    </Pagina>
  );
}
