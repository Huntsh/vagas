// O app usa o mesmo código do PC (../br e ../lib). O Metro só precisa enxergar
// essas duas pastas; os pacotes vêm sempre do node_modules do app.
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
const raiz = path.resolve(__dirname, '..');

config.watchFolders = [...(config.watchFolders || []), path.join(raiz, 'br'), path.join(raiz, 'lib')];
config.resolver.nodeModulesPaths = [path.join(__dirname, 'node_modules')];
// Nada de testes nem do painel do PC dentro do app.
config.resolver.blockList = [/[\\/]br[\\/](tests|painel)[\\/].*/];

module.exports = config;
