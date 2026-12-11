# career-ops-br: busca de vagas no Brasil

Adaptação do [career-ops](https://github.com/santifer/career-ops), de Santiago Fernández de Valderrama ([@santifer](https://github.com/santifer)) e contribuidores, licença MIT, para uma busca de emprego no Brasil. O projeto original continua inteiro neste repositório; o código da adaptação fica em `br/` e não altera os arquivos de sistema do career-ops.

**O que faz (Fase 1):** busca vagas na Gupy, descarta o que não serve (senioridade, local, anúncios velhos ou de teste), dá uma nota de 0 a 100% para cada vaga, comparando com o seu CV base certo, mostra o que falta no seu perfil e gera um relatório do dia, ordenado pela nota.

**O que não faz:** não se candidata, não envia e-mail, não faz login em lugar nenhum e não mexe no seu CV. Quem lê, decide e aplica é você.

## Requisitos

- Node.js 22.13 ou mais novo (`node --version`)
- Git

## Instalação

```bash
git clone <este repositório> cv.code
cd cv.code
npm install
```

Depois, crie os seus arquivos pessoais a partir dos exemplos. Eles ficam **fora do git**:

```bash
cp cv-geral.example.md cv-geral.md          # CV base para QA/tecnologia e vagas gerais
cp cv-agro.example.md cv-agro.md            # CV base para agtech e técnico agrícola
cp config/busca.example.yml config/busca.yml   # opcional: sem ele, vale o exemplo
```

Preencha os dois CVs só com fatos reais. A nota compara a vaga com o texto do CV, então tudo que você sabe fazer e consegue comprovar deve estar escrito lá.

## Uso

```bash
npm run varredura
```

Leva cerca de 1 minuto: são ~40 requisições à Gupy, com pausa de 1,5 s entre elas. Ao final:

- `reports/AAAA-MM-DD.md`: o relatório do dia. Traz um resumo, os destaques (nota de 80% ou mais), a tabela de todas as vagas e o detalhe das que têm 60% ou mais: motivos, alertas, o que falta e se vale aplicar.
- `data/applications.md`: o tracker, com as vagas que tiveram 60% ou mais.
- `data/pipeline.md`: todas as vagas novas avaliadas, no formato de pipeline do career-ops.

Rodar de novo no mesmo dia não repete vagas: a deduplicação usa o ID da vaga. As respostas da Gupy ficam 6 horas em cache, então uma segunda execução logo em seguida nem chega a acessar a internet.

### Painel visual

```bash
npm run painel
```

Abre um servidor local em **http://127.0.0.1:4321** (outra porta: `PAINEL_PORTA=5000 npm run painel`). No painel você encontra:

- indicadores: vagas avaliadas, destaques, nota média, candidaturas em andamento e descartes;
- um histograma de notas por frente, com a linha de destaque;
- o funil de candidaturas e os motivos de descarte;
- filtros por frente, nota mínima e status, com busca (atalho `/`) e ordenação. Os filtros ficam salvos no navegador;
- um card por vaga, com anel de nota, frente, local, CV base e alertas;
- ao clicar numa vaga, uma gaveta com a composição da nota, os motivos, os alertas, o que falta, os dados da vaga, os botões de status e o link para a Gupy;
- o botão **Executar varredura**, que roda a mesma varredura do terminal e mostra o log ao vivo.

**Segurança.** O servidor só escuta em `127.0.0.1`, ou seja, não é acessível por outros aparelhos da rede. Ele recusa:

- requisições com outro `Host` (proteção contra DNS rebinding);
- POSTs vindos de outros sites (CSRF).

Os arquivos servidos vêm de uma lista fixa, e a página usa Content-Security-Policy sem scripts externos. Também não há CDN: as fontes vêm da pasta `fonts/` do career-ops.

Mudar o status de uma vaga abaixo de 60% pelo painel faz ela entrar no tracker.

### Colar vagas (LinkedIn, Agrobase e qualquer site)

Para sites que não têm uma forma permitida de leitura automática, você cola o texto e o painel avalia. Nenhum site é acessado: os links são só guardados.

- **Painel → Colar vaga → Uma vaga:** título, empresa, local, link e o texto da vaga.
- **Painel → Colar vaga → Alerta / lista:** cole o e-mail de alerta do LinkedIn (copiado com os links) ou uma vaga por linha, assim: `Título | Empresa | Local | link`. Blocos separados por linha em branco (título, empresa, local) também funcionam.
- **Terminal:** `npm run colar -- alerta.txt`.

As vagas coladas passam pelos mesmos filtros (Pelotas para presencial e híbrido, remoto de qualquer lugar) e pela mesma nota, e entram no pipeline, no tracker e no relatório do dia. Escreva "Remoto", "Híbrido" ou "Presencial" no local: sem isso, uma vaga fora de Pelotas é descartada com um aviso.

**Nota provisória.** Alerta de e-mail só traz título, empresa e local. Sem o texto da vaga, a nota usa só o título e tende a sair alta, então ela fica marcada como **provisória** e não entra em destaque. Abra a vaga no site, copie a descrição e use **Colar texto completo** na gaveta da vaga: ela é reavaliada (a mesma vaga do LinkedIn é reconhecida pelo número no link).

Links do LinkedIn são guardados na forma `linkedin.com/jobs/view/<número>/`, sem os parâmetros de rastreio do e-mail.

**Por que o Agrobase não tem busca automática?** O `robots.txt` dele não bloqueia as páginas de vagas, mas os termos de uso (seção 5) proíbem usar os textos do site "para uso pessoal ou comercial", e parte das vagas é liberada antes só para assinantes premium. Por isso ele entra só colando. O mesmo vale para o LinkedIn, cujos termos proíbem coleta automatizada.

### Candidatura assistida

Na gaveta de cada vaga, o botão **Preparar candidatura** monta um kit com textos para copiar:

- **Fale sobre você**: o perfil do CV base da vaga, as experiências mais ligadas a ela e a formação.
- **Por que você quer esta vaga?**: um começo de resposta com um trecho [entre colchetes] para você completar com um motivo seu.
- **Experiência com X?**: para cada competência que a vaga cita, responde "Sim" citando a frase do seu CV que prova isso (experiência ou curso).
- **Lacunas**: o que a vaga pede e o seu CV não tem fica listado num bloco sem resposta pronta. Responda com honestidade.
- CNH (só quando a vaga fala em CNH, veículo ou viagens), estudo atual e pretensão salarial (o sistema não sugere valor).
- Um checklist e o link da vaga.

O kit também é salvo em `data/candidaturas/<fonte>-<id>.md` (fora do git). **Nada é enviado**: o sistema não faz login na Gupy, não preenche formulário e não clica em nada. Você revisa, cola, clica em Candidatar-se e depois marca a vaga como "aplicada" (botão **Já me candidatei**).

### Texto do perfil da Gupy

O botão **Perfil Gupy**, no topo do painel, ou `npm run perfil-gupy` (que grava `data/perfil-gupy.md`) gera o conteúdo de cada campo do perfil: resumo, experiências, formação, cursos e habilidades. Ele junta os dois CVs base: a mesma experiência vira uma entrada só, com os itens dos dois e o período mais completo (ex.: Kuhlmann "2022 e 2026"). Se os períodos realmente divergirem, aparece um aviso para conferir.

A Gupy pede mês de início e fim, e o CV só tem o ano: preencha os meses reais. O link do botão "Abrir meu perfil na Gupy" vem de `gupy.perfil_url` na config e só aparece se for `https://<algo>.gupy.io/`.

### Atualizar o status de uma candidatura

Os status são: `nova`, `avaliada`, `aplicada`, `entrevista` e `recusada`.

```bash
npm run status -- 3 aplicada               # pelo número da linha (#)
npm run status -- gupy:12920492 entrevista # pelo ID da vaga
```

Também dá para editar a coluna Status direto em `data/applications.md`. A varredura só acrescenta linhas novas e nunca reescreve as que já existem.

### App para celular (Android): "Vagas"

A pasta `app-vagas/` tem um app Expo que faz tudo sozinho no celular: busca na Gupy (com as mesmas boas maneiras do PC), filtros, nota, kit de candidatura, colar vagas, texto do perfil Gupy e status das candidaturas. Ele usa **o mesmo código** de `br/`: `br/tests/nucleo.test.mjs` garante que esses módulos não dependam de Node.

**Gerar o APK** (no PC, sem serviço de build na nuvem):

```bash
cd app-vagas
npm install          # só na primeira vez
npm run apk          # embute seus dados e gera dist/Vagas.apk
```

Precisa do Android SDK e do JDK que vêm com o Android Studio. O build roda numa cópia em `C:\vagas-build`, porque caminhos com acento ou espaço quebram as ferramentas nativas do Android. Para instalar, copie o `dist/Vagas.apk` para o celular e abra (o Android pede para permitir "instalar apps desconhecidos").

**Seus dados vão dentro do APK.** `npm run dados` (chamado pelo `npm run apk`) gera `app-vagas/src/dados-pessoais.json` com a config, os CVs base, as vagas e os status do PC. O arquivo fica fora do git, e o APK também: não compartilhe o APK.

**Sincronizar com o PC:** no PC, rode `npm run painel -- --celular`. O terminal mostra o endereço na rede de casa e um código de pareamento (guardado em `data/celular.json`; apague o arquivo para gerar outro). No app, abra Ajustes, coloque endereço e código e toque em Sincronizar. O celular manda as vagas novas e as mudanças de status, e recebe tudo o que o PC tem; uma mudança de status feita no celular vence. Só as rotas `/api/celular/*` aceitam conexões da rede, e só com o código (5 erros seguidos bloqueiam por 1 minuto). A página do painel continua só no PC. A conexão é HTTP na rede local, então use só em Wi-Fi de confiança e permita o Node.js apenas em redes privadas no firewall do Windows.

### Testes

```bash
npm run test:br
```

Os testes cobrem o parser da Gupy (com resposta simulada), o cliente (pausa, cache, nova tentativa, falhas), a deduplicação, os filtros de senioridade, localização, idade e anúncio de teste, o cálculo da nota, a escolha do CV base, o tracker e uma varredura de ponta a ponta com fonte simulada. Nenhum teste acessa a internet nem lê os seus CVs reais.

## Como a nota funciona

A nota é calculada por regras, sem IA. Ela adapta as dimensões de avaliação do career-ops (`modes/_shared.md`) a uma fórmula com pesos por frente:

| Dimensão | O que mede | QA | Agtech | Técnico agrícola |
|---|---|---:|---:|---:|
| CV | competências citadas na vaga que constam no seu CV base | 40 | 35 | 30 |
| Título | o título combina com a frente | 25 | 25 | 25 |
| Nível | estágio, júnior, assistente e técnico pontuam mais | 20 | 15 | 15 |
| Local | remoto ou Pelotas; pedir CNH, veículo ou viagens **conta a favor** | 15 | 25 | 30 |

**Penalidades** (pontos subtraídos):

| Alerta | Pontos |
|---|---:|
| exige ensino superior completo, sem aceitar quem está cursando | 10 |
| exige mais anos de experiência do que o limite da frente | 10 |
| exige inglês fluente ou avançado | 5 |
| banco de talentos ou vaga temporária (entram na lista, mas marcadas) | 10 |
| estágio fora da sua área de curso (frentes agro) | 40 |
| frente agro, mas nada de agro no título nem na descrição | 20 |

- **Sem evidência, a nota fica neutra.** Uma dimensão sem informação (por exemplo, uma vaga que não cita nenhuma ferramenta) fica em 70%, nunca em zero. É a mesma regra do `prescore.mjs` do career-ops: só evidência derruba a nota.
- **"Vale aplicar?"** usa as faixas de decisão do career-ops (`lib/score-action.mjs`), com nota ÷ 20 na escala 0–5:

| Nota | Recomendação |
|---|---|
| 90% ou mais | Aplicar com prioridade |
| 80% a 89% | Vale aplicar |
| 60% a 79% | Talvez: só se tiver interesse |
| abaixo de 60% | Não vale aplicar |

- **O que falta** lista as competências que a vaga cita e que não aparecem no seu CV. O sistema só aponta; quem decide se aquilo é verdade e se deve entrar no CV é você.

### Frente e CV base

Cada vaga é classificada na frente cujo título combina melhor e é avaliada contra o CV base dessa frente:

| Frente | CV base |
|---|---|
| QA / testes / performance | `cv-geral.md` |
| Agtech (implantação, suporte, inspeção, CS) | `cv-agro.md` |
| Técnico agrícola (campo) | `cv-agro.md` |

### Filtros eliminatórios

Aplicados nesta ordem:

1. **Anúncio de teste da plataforma:** empresa com "teste" ou "homologação" no nome, ou título com "(CÓPIA)".
2. **Idade:** publicada há mais de 60 dias. A Gupy mantém no ar anúncios de anos atrás.
3. **Senioridade pelo título:** pleno, sênior, especialista, coordenação, gerência, manager, head, líder, lead e mid-level. Um título misto que inclui júnior ou estágio ("QA Jr/Pl") é mantido.
4. **Localização:**
   - remoto é aceito de qualquer lugar;
   - presencial e híbrido, só em Pelotas/RS;
   - uma vaga "remota" cujo título indica outro estado ("Consultor Técnico - Recife/PE") é descartada.

## Ajustes

Tudo fica em `config/busca.yml`:

- palavras-chave de busca de cada frente (`palavras_busca`);
- cidades aceitas para presencial e híbrido;
- pesos de cada frente (precisam somar 100);
- penalidades;
- vocabulário de competências e termos de título;
- nota de destaque e nota mínima para entrar no tracker;
- idade máxima das vagas;
- pausa, cache e número de páginas por busca.

Um termo pode ter variações separadas por `|`, por exemplo `produtor rural|produtores rurais`. Acentos e maiúsculas são ignorados na comparação.

## Sobre a API da Gupy

A varredura usa o endpoint público que o próprio portal da Gupy usa na busca: `GET https://portal.gupy.io/api/job-search/jobs`. Ele **não é oficial e pode mudar sem aviso**. Os parâmetros foram conferidos com chamadas reais em dezembro de 2026: `jobName`, `city`, `state`, `workplaceType`, `limit` (até 100) e `offset`.

Boas maneiras adotadas: poucas requisições, pausa entre elas, user-agent identificável, cache local, nenhum login e nenhuma tentativa de contornar proteção. Se a API mudar, a varredura avisa no relatório em vez de falhar em silêncio. O parser fica em `br/gupy/parser.mjs`.

## Privacidade

Ficam fora do git (ver `.gitignore`):

- `cv-geral.md` e `cv-agro.md`;
- `config/profile.yml` e `config/busca.yml`;
- `data/` (tracker, pipeline, cache, `vagas.json`, kits de candidatura e `perfil-gupy.md`);
- `reports/`;
- `app-vagas/src/dados-pessoais.json` e `app-vagas/dist/` (o APK tem seus dados).

No git ficam só os arquivos de exemplo, com dados fictícios.

## Estrutura

```
br/
  varredura.mjs        comando principal (npm run varredura)
  painel/servidor.mjs  painel local (npm run painel) e API JSON
  painel/public/       interface: HTML, CSS e JS puros, sem dependências
  status.mjs           npm run status
  candidatura.mjs      kit de candidatura assistida (textos para copiar)
  colado.mjs           vagas coladas: alerta do LinkedIn, lista, vaga avulsa (npm run colar)
  perfil-gupy.mjs      texto do perfil Gupy (npm run perfil-gupy)
  cv.mjs               leitura estruturada dos CVs base
  config.mjs           leitura e validação de config/busca.yml
  fontes/index.mjs     registro das fontes de vagas
  gupy/cliente.mjs     requisições: pausa, cache, nova tentativa
  gupy/parser.mjs      resposta da API → vaga normalizada
  filtros.mjs          anúncio de teste, idade, senioridade, localização
  frentes.mjs          classificação da frente e escolha do CV base
  nota.mjs             nota 0–100%, motivos, alertas, o que falta
  tracker.mjs          data/vagas.json, pipeline.md, applications.md
  relatorio.mjs        reports/AAAA-MM-DD.md
  texto.mjs            normalização e busca de termos
  registro.mjs         filtros + nota + deduplicação em memória (PC e app)
  colado-texto.mjs     leitura de vagas coladas (PC e app)
  perfil.mjs           texto do perfil Gupy (PC e app)
  gupy/busca.mjs       busca com cache injetável (PC e app); gupy/seguranca.mjs: regras do career-ops
  painel/celular.mjs   sincronização com o app (modo celular)
  tests/               node --test (npm run test:br)

app-vagas/             app Android (Expo): App.js, src/telas, src/componentes, scripts/
```

## Próximas fases

- **Fase 2: CV otimizado para ATS por vaga, em PDF.** Partirá de `cv-geral.md` ou `cv-agro.md`, conforme a frente indicada em cada avaliação, usando o gerador de PDF do career-ops (`generate-pdf.mjs`). Só reorganiza e destaca o que já está no CV.
- ~~Fase 3: alertas do LinkedIn colados como texto.~~ Feita: ver "Colar vagas".
- **Fase 4: outras fontes** (Indeed, Vagas.com, sites de empresas da região), só onde houver uma forma permitida de acesso.

Toda fonte nova entrega vagas no mesmo formato normalizado. Filtros, nota, tracker e relatório não mudam.

## Licença e créditos

MIT, a mesma do projeto original (ver [`LICENSE`](../LICENSE)). O career-ops é criação de [@santifer](https://github.com/santifer) e da comunidade de contribuidores. Esta adaptação reaproveita dele as regras de segurança do provider Gupy (`providers/gupy.mjs`), as faixas de decisão (`lib/score-action.mjs`) e o formato do pipeline.
