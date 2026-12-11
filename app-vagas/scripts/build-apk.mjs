#!/usr/bin/env node
// Gera o APK localmente (sem serviço de build na nuvem: seus dados não saem do PC).
//
//   npm run apk
//
// Compila numa cópia em C:\v\a (nomes curtos): caminhos com acento/espaço ("Área de
// Trabalho") quebram ferramentas nativas do Android, e o OneDrive não precisa
// sincronizar gigabytes de arquivos de build. O APK final volta para
// app-vagas/dist/Vagas.apk (fora do git: ele contém seus dados).

import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, copyFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const app = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const raiz = resolve(app, '..');
const destino = process.env.VAGAS_BUILD_DIR || 'C:\\v';
const appBuild = join(destino, 'a'); // nomes curtos: o C++ do Android esbarra no limite de 260 caracteres do Windows
const javaHome = process.env.JAVA_HOME_VAGAS || 'C:\\Program Files\\Android\\Android Studio\\jbr';
const androidHome = process.env.ANDROID_HOME || join(process.env.LOCALAPPDATA || '', 'Android', 'Sdk');
const abis = process.env.VAGAS_ABIS || 'arm64-v8a';

function rodar(cmd, args, cwd, env = {}) {
  console.log(`\n▶ ${cmd} ${args.join(' ')}  (em ${cwd})`);
  const r = spawnSync(cmd, args, { cwd, stdio: 'inherit', shell: true, env: { ...process.env, ...env } });
  if (r.status !== 0) {
    console.error(`✗ falhou: ${cmd} ${args.join(' ')}`);
    process.exit(r.status || 1);
  }
}

if (!existsSync(join(app, 'src', 'dados-pessoais.json'))) {
  console.error('✗ src/dados-pessoais.json não existe. Rode: npm run dados');
  process.exit(1);
}
if (!existsSync(join(javaHome, 'bin', 'java.exe')) && !existsSync(join(javaHome, 'bin', 'java'))) {
  console.error(`✗ JDK não encontrado em ${javaHome}. Defina JAVA_HOME_VAGAS.`);
  process.exit(1);
}

// 1. Copia app + núcleo (br/ sem testes e sem painel, lib/score-action.mjs).
const ignorar = new Set(['node_modules', 'android', 'ios', 'dist', '.expo']);
mkdirSync(appBuild, { recursive: true });
cpSync(app, appBuild, {
  recursive: true,
  force: true,
  filter: (orig) => !orig.slice(app.length + 1).split(/[\\/]/).some((p) => ignorar.has(p)),
});
rmSync(join(destino, 'br'), { recursive: true, force: true });
cpSync(join(raiz, 'br'), join(destino, 'br'), {
  recursive: true,
  filter: (orig) => !/[\\/]br[\\/](tests|painel)([\\/]|$)/.test(orig),
});
mkdirSync(join(destino, 'lib'), { recursive: true });
copyFileSync(join(raiz, 'lib', 'score-action.mjs'), join(destino, 'lib', 'score-action.mjs'));
console.log(`✓ código copiado para ${destino}`);

// 2. Dependências (só quando o package-lock mudar).
const marca = join(appBuild, 'node_modules', '.lock-copiado');
const lock = readFileSync(join(app, 'package-lock.json'), 'utf8');
if (!existsSync(marca) || readFileSync(marca, 'utf8') !== lock) {
  rodar('npm', ['ci', '--no-audit', '--no-fund'], appBuild);
  writeFileSync(marca, lock);
}

// 3. Projeto nativo (gerado pelo Expo a partir do app.json) e 4. compilação.
const env = { JAVA_HOME: javaHome, ANDROID_HOME: androidHome, ANDROID_SDK_ROOT: androidHome, NODE_ENV: 'production' };
rodar('npx', ['expo', 'prebuild', '--platform', 'android', '--clean', '--no-install'], appBuild, env);

// Pouca RAM livre: limita a memória do Gradle/Kotlin e as tarefas em paralelo.
const props = join(appBuild, 'android', 'gradle.properties');
const memoria = process.env.VAGAS_GRADLE_XMX || '1800m';
let gp = readFileSync(props, 'utf8').replace(/^org\.gradle\.jvmargs=.*$/m, '').replace(/^org\.gradle\.parallel=.*$/m, '');
gp += `\norg.gradle.jvmargs=-Xmx${memoria} -XX:MaxMetaspaceSize=512m -XX:+HeapDumpOnOutOfMemoryError\n`
  + 'org.gradle.parallel=false\norg.gradle.workers.max=2\nkotlin.daemon.jvmargs=-Xmx768m\nkotlin.compiler.execution.strategy=in-process\n';
writeFileSync(props, gp);

rodar(`"${join(appBuild, 'android', 'gradlew.bat')}"`, ['assembleRelease', `-PreactNativeArchitectures=${abis}`, '--no-daemon'], join(appBuild, 'android'), env);

const apk = join(appBuild, 'android', 'app', 'build', 'outputs', 'apk', 'release', 'app-release.apk');
mkdirSync(join(app, 'dist'), { recursive: true });
const final = join(app, 'dist', 'Vagas.apk');
copyFileSync(apk, final);
console.log(`\n✓ APK pronto: ${final} (${(statSync(final).size / 1e6).toFixed(1)} MB)`);
console.log('  Ele contém seus CVs e vagas: instale só no seu celular e não compartilhe o arquivo.');
