// O app usa o mesmo código do PC (../br e ../lib). O Metro só precisa enxergar
// essas duas pastas; os pacotes vêm sempre do node_modules do app.
const fs = require('fs');
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
const raiz = path.resolve(__dirname, '..');

config.watchFolders = [...(config.watchFolders || []), path.join(raiz, 'br'), path.join(raiz, 'lib')];
config.resolver.nodeModulesPaths = [path.join(__dirname, 'node_modules')];
// Nada de testes nem do painel do PC dentro do app.
config.resolver.blockList = [/[\\/]br[\\/](tests|painel)[\\/].*/];

// "dados-embutidos": seus dados (src/dados-pessoais.json, fora do git) no build
// pessoal; a versão pública, sem dados, quando VAGAS_PUBLICO=1 ou no build na
// nuvem (lá o arquivo pessoal nem existe, porque está no .gitignore).
// No build "pessoal" da Expo, as partes VAGAS_DADOS_1..N (arquivos secretos
// enviados por npm run dados:expo) viram o JSON. O Metro só lê
// arquivos do projeto, então ele é copiado para src/ (fora do git).
const pessoal = path.join(__dirname, 'src', 'dados-pessoais.json');
if (process.env.VAGAS_DADOS_1 && process.env.VAGAS_PUBLICO !== '1') {
  // Partes compactadas enviadas por scripts/enviar-dados-expo.mjs.
  const partes = [];
  for (let i = 1; process.env[`VAGAS_DADOS_${i}`] && fs.existsSync(process.env[`VAGAS_DADOS_${i}`]); i++) {
    partes.push(fs.readFileSync(process.env[`VAGAS_DADOS_${i}`]));
  }
  const json = require('zlib').brotliDecompressSync(Buffer.concat(partes));
  JSON.parse(json); // falha cedo se alguma parte estiver faltando
  fs.writeFileSync(pessoal, json);
}
const publico = path.join(__dirname, 'src', 'dados-publicos.json');
const resolverPadrao = config.resolver.resolveRequest;
config.resolver.resolveRequest = (contexto, nome, plataforma) => {
  if (nome === 'dados-embutidos') {
    const usarPublico = process.env.VAGAS_PUBLICO === '1' || !fs.existsSync(pessoal);
    return { type: 'sourceFile', filePath: usarPublico ? publico : pessoal };
  }
  return (resolverPadrao || contexto.resolveRequest)(contexto, nome, plataforma);
};

module.exports = config;
