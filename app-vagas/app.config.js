// Dois apps a partir do mesmo código:
//  - pessoal (padrão): com os seus dados, build local (npm run apk);
//  - público (VAGAS_PUBLICO=1, perfil "publico" do eas.json): sem dados, cada
//    pessoa configura o próprio CV. Identificador diferente: dá para ter os dois.
module.exports = ({ config }) => {
  if (process.env.VAGAS_PUBLICO !== '1') return config;
  return {
    ...config,
    android: { ...config.android, package: 'br.careeropsbr.vagas.app' },
    extra: { ...(config.extra || {}), publico: true },
  };
};
