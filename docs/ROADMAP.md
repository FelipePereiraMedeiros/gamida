# Gamida: roadmap e contexto para retomar

> **Leia isto primeiro ao abrir uma conversa nova.** Este arquivo resume o projeto, o que já está pronto, o que falta e as armadilhas conhecidas, para ninguém precisar reler conversas antigas. Mantenha-o atualizado: ao terminar uma etapa, mova-a de "Pendências" para "Estado atual" e anote decisões novas em "Decisões tomadas".
>
> Última atualização: 24/12/2026 · versão publicada: **2.68.0** (foi para a `dev` em 24/12/2026) · versão proposta: **3.1.0**, na branch `proposta/3.0`, que espera a conferência manual do Felipe.

---

## 1. O que é o Gamida

Treinador de **hebraico bíblico** (lições do Kelley) e **grego koiné** (lições do Bergmann); desde a 3.0.0, também de outra gramática que o aluno importe ou, desde a 3.1.0, crie. Tem:

- prática de vocabulário e frases (digitação, escolha, cartões);
- revisão espaçada;
- simulados e análise morfológica palavra por palavra;
- três jogos: Sobrevivência, Chuva de Pedras e o RPG **Crônicas do Escriba**.

Quem é quem:

- **Dono:** Felipe Pereira Medeiros. Software **proprietário**; os termos estão em `LICENSE`.
- **Crônicas do Escriba:** obra em **coautoria** de José Henrique Rosseto e Felipe (`LICENSE` cláusula 1.5, `CREDITOS.md`).
- **Usuários:** alunos de seminário. Eles usam o app em semana de prova, então **estabilidade vem antes de novidade**.
- **Idioma:** tudo em **português do Brasil**: interface, documentação, commits e conversa. O Felipe prefere explicações em linguagem simples, com passo a passo clicável.
- **Contato público:** `gamida.app@gmail.com` (em `LICENSE`, `README.md`, `privacidade.html` e `termos.html`).

## 2. Como trabalhar neste repositório

As regras completas estão em `AGENTS.md` e `docs/desenvolvimento.md`. O essencial:

- **Branch:**
  - trabalhe e envie só na **`dev`**: ela é a publicada nos dois sites;
  - a `main` é espelho da `dev`: em 01/12/2026 foi igualada à 2.64.4 e, desde então, recebe o mesmo conteúdo a cada envio;
  - não mexa na `main` sem autorização.
- **Versão a cada mudança:** `node scripts/bump-version.js X.Y.Z`. O script atualiza `package.json`, `js/boot.js`, `index.html` (rodapé), `js/modules/state.js`, `js/app.js`, `js/data-loader.js` e o teste de integridade. Também refaz o `sw.js` e o `css/tailwind.css`.
- **Testes antes de enviar:**
  - `npm run test:unit` (378 casos);
  - `npm run test:py` (5);
  - `npm run e2e` (70, Playwright), sempre que mexer em telas, jogos ou perfis;
  - o CI (`.github/workflows/testes.yml`) roda tudo e também `npm run build`.
- **Cabeçalho de copyright** em todo arquivo novo: `node scripts/license-headers.js`.
- **Sem CDN.** Tailwind compilado em `css/tailwind.css`, sempre com as classes escritas por extenso.
- **Segurança (CSP):**
  - nada de `onclick="..."`: use `data-on-click="funcao('arg')"`;
  - texto vindo de dado sempre passa por `escapeHTML`.
- **Crônicas:**
  - registre a autoria de cada acréscimo em `CREDITOS.md` e na tela de créditos;
  - `js/modules/scribe-graphics.js` é gerado por script: não edite à mão.
- **Gramáticas (PDFs com direitos autorais)** ficam em `referencias/`, que é ignorada pelo git. Nunca versione. Ver `docs/referencias.md`.
- **Credenciais nunca entram no repositório.** O `.gitignore` cobre `credenciais/`, `client_secret*.json`, `.env*`, `.dev.vars`, chaves e certificados, e um teste (módulo 27) garante isso.
- **Modos temporários** (de prova, por exemplo) ficam **isolados num módulo próprio**, marcados e com **roteiro de remoção** escrito. Foi assim com "Prova de amanhã" e "Estudo para exame", já removidos.
- **Commits:** mensagem em português, começando por `vX.Y.Z: ...`, com o resumo das mudanças.

## 3. Mapa do código

| Onde | O quê |
|---|---|
| `index.html` | Página única do app; CSP na meta; scripts clássicos (sem módulos ES) carregados em ordem |
| `js/app.js`, `js/screens/*.js` | Inicialização e telas (praticar, revisar, consultar, gerenciar) |
| `js/modules/state.js` | Estado, seleção de lições (inclui a regra de lição `special` sozinha: `standaloneSpecial`) |
| `js/modules/grammars.js` | **Registro único das gramáticas**: arquivo de dados, lição do alfabeto, marcos gramaticais, história das Crônicas, qual está em uso e a chave de armazenamento de cada uma (`scope`) |
| `js/modules/grammar-packs.js` | Pacotes importados: conferência, instalação, exclusão. Formato em `docs/gramaticas.md` |
| `js/modules/grammar-draft.js`, `js/screens/grammar-editor.js` | Editor de gramática em formulário: regras do rascunho e tela |
| `js/modules/progress-store.js` | Gravação do progresso: o que não couber fica na memória, com aviso e nova tentativa |
| `js/modules/favorites.js` | Favoritas por perfil e a migração das antigas |
| `js/data-loader.js` | Carrega as lições da gramática em uso (`data/*_chapters.json` ou o pacote); migra dados do aparelho; tira do aparelho lições `special` que saíram do padrão |
| `data/hebrew_chapters.json`, `data/greek_chapters.json` | Material (29 lições de hebraico, 22 de grego); `data/data-bundle.js` só serve para abrir do disco (`npm run build:bundle`) |
| `js/modules/profiles.js` | Perfis locais, arquivo de perfil, cópia de segurança ("Voltar à cópia anterior") |
| `js/modules/cloud-sync.js` + `oauth-callback.html` | Login com Google e cópia do perfil no Drive do aluno (pasta oculta `appDataFolder`), sem bibliotecas externas |
| `js/modules/new-home.js` | Aviso de endereço novo no site antigo (`github.io`) |
| `js/modules/scribe-*.js` | Crônicas do Escriba (`scribe-rules.js` = regras puras; `scribe-chronicles.js` = motor, inclui a "batalha extra" `window.ScribeExtra`) |
| `js/modules/stone-rain.js`, `morph-drill.js`, `assessment.js`, `survival.js` | Jogos e simulados |
| `sw.js` + `js/modules/pwa.js` + `manifest.webmanifest` | App instalável e sem internet (cache primeiro, versão por cache) |
| `scripts/build-dist.js` | `npm run build` monta `dist/` só com o que vai ao ar |
| `_headers`, `_redirects`, `wrangler.jsonc` | Publicação no Cloudflare (cabeçalhos de segurança, raiz → `index.html`, servir `dist/`) |
| `privacidade.html`, `termos.html` | Páginas legais (exigidas pelo Google) |
| `tests/NN-*.test.js`, `tests/e2e/*.e2e.js`, `tests/test_*.py` | Testes; `test-runner.js` registra os módulos de unidade |
| `docs/producao.md` | Roteiro de produção (Cloudflare, Google, migração, repositório privado) |
| `docs/login-google.md` | Como o login e a sincronização funcionam |
| `docs/desenvolvimento.md` | Guia de desenvolvimento, lições especiais e modos à parte |

## 4. Estado atual

### Proposta 3.1.0 (24/12/2026, na branch `proposta/3.0`)

- **Data da última revisão** gravada em cada registro (`reviewedAt`) e usada na união do backup. Registros antigos valem com a data deduzida; arquivo novo abre na 2.68.0.
- **Sem espaço no aparelho**, o progresso fica na memória, um aviso leva ao arquivo de perfil e cada resposta tenta gravar de novo. Trocar de perfil ou carregar arquivo sem espaço não muda nada (antes, podia parar no meio e perder dados).
- **Editor de gramática em formulário** (Perfil › Gerenciar conteúdo): criar, editar uma importada, reordenar, excluir, exportar. Rascunho sobrevive à recarga.
- Conferido abrindo as versões 2.68.0 e 3.0.0 de verdade, estudando nelas e atualizando pelo aviso do app: nenhuma chave do perfil mudou. O caminho de volta (perfil e backup da 3.1.0 na 2.68.0 e na 3.0.0, estudar lá e voltar) também.

**Aguardando validação do Felipe** (conteúdo que o revisor recomendou, só nesta proposta):

- [ ] εἰς aceita também "por causa de" e "porque" (Bergmann, p. 314 do PDF), nas lições 2 e 8.
- [ ] No Mago da Morfologia, os 18 verbos depoentes no presente e no imperfeito aceitam "Média" e "Passiva"; eram 11 só com Média, 1 só com Passiva e 6 com as duas. A análise dessas 12 frases passou a dizer "médio/passivo". Base: a § 10.4 trata as formas dos depoentes como médias ou passivas, sem distinguir, e a tabela do imperfeito dá uma forma só para as duas vozes.
- [ ] Título do Kelley: "Hebraico Bíblico: uma gramática introdutória" (registro, rodapé, seletor e `CREDITOS.md`).

### Proposta 3.0.0 (24/12/2026, na mesma branch)

- Gramática virou uma unidade: Kelley e Bergmann são duas entradas do registro, e o resto do código pergunta à gramática em uso.
- O aluno ou o professor importa uma gramática em arquivo (Perfil › Gerenciar conteúdo) e escolhe no seletor, junto do idioma. Com uma só no idioma, o seletor não aparece.
- Revisão, domínio, erros e favoritas são da palavra e valem em todas as gramáticas do idioma; lições, Caminho do domínio e jogos por lição são de cada uma. As chaves de Kelley e Bergmann não mudaram.
- Restaurar backup une palavra por palavra e não deixa nada pela metade; favoritas são de cada perfil; palavra que está em duas lições abertas aceita os sentidos das duas.
- Conferido abrindo as versões 2.65.0 e 2.68.0 de verdade, estudando nelas e atualizando para a nova pelo aviso do app: nenhuma chave do perfil mudou.

### Produção (01/12/2026)

#### No ar

- **Site novo (Cloudflare Worker):** `https://gamida.linguasbiblicas.workers.dev`.
  - Publica sozinho a cada envio para a `dev`, com estes comandos:
    - build: `npm run build`;
    - deploy: `npx wrangler deploy`;
    - root: `/`;
    - `NODE_VERSION` = `22`.
  - Conferido no ar: cabeçalhos de segurança, 404 para arquivos internos, `.html` servidos pelo nome exato (sem 307) e funcionamento sem internet.
  - Em 29/11, a 2.64.2 (um merge) não foi publicada, por uma falha pontual do lado do Cloudflare; a montagem refeita a partir de uma cópia limpa passava. A 2.64.3 foi publicada normalmente em 01/12. Se acontecer de novo, peça o registro em Workers & Pages → gamida → Deployments.
- **Site antigo (GitHub Pages):** `https://felipepereiramedeiros.github.io/gamida/`, a partir da `dev`. Continua sendo o endereço que os alunos usam.
- **Repositório:** `FelipePereiraMedeiros/gamida`, ainda **público**.

#### Pronto, mas desligado

- **Login com Google + cópia do perfil no Drive:** `CLOUD_SYNC_ENABLED = false` em `js/modules/cloud-sync.js`.
  - O ID do cliente já está no código (`GOOGLE_CLIENT_ID`).
  - Para testar num navegador só, com uma conta em "Usuários de teste": `localStorage.setItem("gamida_google_preview", "1")`.
  - Funções prontas e testadas:
    - no app instalado, o login acontece na própria tela;
    - reconectar não pede a conta de novo;
    - aviso "Seu progresso não está sendo salvo no Google Drive" quando a sessão (cerca de 1 hora) expira;
    - no conflito entre aparelhos, a versão substituída fica guardada e pode ser restaurada.
- **Aviso de endereço novo** no site antigo: `NEW_HOME_URL = ""` em `js/modules/new-home.js`.

#### Fora do repositório (configurações do Felipe)

- **Google Cloud:**
  - projeto "Gamida" com a Google Drive API ativa;
  - tela de login em **teste**, sem publicar; suporte `gamida.app@gmail.com` (proprietária ou editora do projeto); verificação em duas etapas ativa;
  - cliente OAuth "Aplicativo da Web" com estas origens e retornos:
    - `https://gamida.linguasbiblicas.workers.dev` e `https://felipepereiramedeiros.github.io`;
    - `https://gamida.linguasbiblicas.workers.dev/oauth-callback.html` e `https://felipepereiramedeiros.github.io/gamida/oauth-callback.html`.
  - O arquivo baixado com o *client secret* fica **só no computador do Felipe**. O Gamida não usa o secret.
- **Cloudflare:** Worker "gamida", com token de API criado pelo painel para as montagens.
- **Ambiente das sessões na nuvem** ("Desenvolvimento - Felipe"): a rede libera `gamida.linguasbiblicas.workers.dev`, para conferir o site publicado com `curl` e Playwright. A rede **não** alcança a documentação do Google, do Cloudflare nem do GitHub.

## 5. Pendências (em ordem)

**Antes de tudo, a 3.x:** o Felipe confere à mão a proposta (3.0.0 e 3.1.0, na `proposta/3.0`) e valida os três pontos de conteúdo da seção 4. Aprovada, vai para a `dev` depois da semana de prova. A 2.68.0 já está lá desde 24/12/2026.

**Próximos passos de evolução depois da 3.1.0** (sugestão, a decidir):

1. **Reconhecer a palavra com outra grafia:** análise medida em `docs/palavra-entre-gramaticas.md`. Proposta: sugerir e copiar, com confirmação, sem trocar as chaves gravadas.
2. **Unir em vez de substituir** ao carregar um arquivo de perfil e na sincronização com o Drive, agora que cada registro tem data. Hoje os dois substituem o perfil inteiro.
3. **Editor de gramática:** tabelas, notas e análise das frases, se os professores pedirem.
4. **Dividir `scribe-chronicles.js` e `sentence-analysis.js`** (cerca de 115 e 120 mil caracteres): na análise, o hebraico e o grego repetem boa parte do código das janelas.
5. **Módulos ES** (item 9), quando o Felipe autorizar.

**Produção e conteúdo:**

0. **Conferir cada publicação:** depois de enviar para a `dev`, confira se o Cloudflare publicou com `curl -s https://gamida.linguasbiblicas.workers.dev/ | grep footer-version-tag`. Ele costuma levar de 1 a 2 minutos. Em 29/11, uma publicação falhou uma vez.
1. **Endereço definitivo: decidido em 01/12/2026.** O subdomínio da conta no Cloudflare passou de `gasperfpm` para `linguasbiblicas`; o site é `https://gamida.linguasbiblicas.workers.dev`. O endereço antigo deixou de existir (sem redirecionamento). Origem e retorno do cliente OAuth já trocados no Google (10/12).
2. **Google Cloud: concluído em 10/12/2026.** E-mail de suporte `gamida.app@gmail.com` (para aparecer na lista, foi preciso entrar no console com essa própria conta), endereços do app na identidade visual com o domínio novo, verificação em duas etapas e login testado com `gamida_google_preview`.
3. **Publicar o app no Google: em espera, por decisão do Felipe (10/12)**, até concluir algumas alterações no app antes de abrir o login. (Público-alvo → Publicar app): libera o login para qualquer conta e não aparece em loja nenhuma.
   - Fazer **sem logotipo**, conferindo em "Acesso a dados" que nenhuma permissão é confidencial.
   - Se o Google pedir verificação, **parar** e avaliar.
   - O Felipe **não quer verificação formal**, só que o progresso possa ir para o Drive pessoal do aluno.
   - Depois de publicado: `CLOUD_SYNC_ENABLED = true`, versão nova e conferir no ar.
4. **Ligar o aviso no site antigo:** `NEW_HOME_URL` com o endereço definitivo. O progresso fica preso ao endereço; o aluno leva o perfil pelo Google ou pelo arquivo de perfil.
5. **Piloto** com 2 ou 3 alunos por alguns dias, em aparelhos diferentes. Depois, anunciar.
6. **Alguns meses depois:**
   - desligar o GitHub Pages;
   - deixar o repositório **privado**;
   - tirar o `github.io` das origens no Google.

   No plano Free do GitHub, repositório privado não tem proteção de branch, e o Actions tem cota de minutos (suficiente para o projeto).

   **Atenção:** no plano Free, **repositório privado desliga o GitHub Pages na hora**, e o site dos alunos sai do ar sem aviso. Em 10/12/2026 o repositório ficou privado por alguns minutos, o Pages caiu e voltou ao tornar o repositório público de novo. Só feche o repositório depois dos passos 3 a 5, ou assine o GitHub Pro, que mantém o Pages em repositório privado.
7. **Opcionais, aguardando o Felipe:**
   - **"não indexar"**: tirar o site das buscas;
   - tirar do ambiente das sessões o host liberado, se não for mais útil.
8. **Dados para o Felipe decidir** (conferência do grego com o Bergmann em 23/12; páginas do PDF):
   - **Grafia diferente da do livro:** θλῖψις na `bergmann_13`; o livro acentua θλίψις (p. 145 e 318).
   - **Erros de impressão do livro que o app não segue** (o professor pode cobrar a forma impressa): infinitivo do 2.º aoristo passivo (p. 129), προφήτης no plural e no vocativo (p. 81), genitivo de μαθητής (p. 87), particípio de εἰμί no genitivo plural feminino (p. 156), particípio aoristo médio feminino (p. 166), λύου (p. 202), ἀρχή (p. 194 e 310), τέταρτος e ἑνδεκάκις (p. 243), τέσσαρας (p. 245) e τηρηθείη, que a nota da p. 210 chama de presente. Em πλοῖον (p. 206 e 324) o app repete o "τὸ" com acento grave do livro; o esperado seria τό.
   - **Sentidos aceitos que o livro não dá:** "pecador" para ἁμαρτωλός (p. 260 e 309) e "santuário" para ναός (p. 246 e 321).
   - **Sentidos do livro que ficaram de fora:** explicações longas de δικαιοσύνη, ἔθνος, κόσμος e ἐπιστρέφω.
   - **Termos que o livro não usa:** "α puro / impuro" (lição 6 e seguintes), "polirrizo", "reduplicação ática" e "passivo divino".
   - **Resumos dos verbos** (lições 2, 4, 11, 12, 17 e 20): infinitivo e particípio ficam nas colunas "1ª Sg." e "2ª Sg.", o que pode confundir.
   - **Tabelas do livro que faltam:** contraídos fora do presente do indicativo (§ 20.2.2 a 20.2.6), alterações do radical no futuro (§ 4.2.4 e 4.2.5) e numerais acima de 12 (§ 21.4).
   - **Lição 6:** 12 expressões curtas (`sent_06_01` a `sent_06_12`) não são exercícios do livro; três usam palavras das lições 12, 17 e 18.
   - **Hebraico, falta o livro completo:** `licao_26`, itens 1 (טָמֵא) e 5 (קָדַשׁ): a tradução "ele foi" parece cortada ("ele foi impuro", "ele foi santo"); hoje "foi" é aceito como certo. 36 frases trazem "deus", "davi" etc. em minúscula na primeira tradução. Vocabulário das lições VIII a XIV a conferir: קָטָן ou קָטֹן (VIII), רֶגֶל (IX), מַלְכָּה (X), תֵּבָה e עַל־פְּנֵי (XI), מַלְכוּת (XIII) e פַּר (XIV).
9. **Ideia não autorizada:** migrar os scripts para **módulos ES** (import/export). Só numa branch separada (`modulos`) e só com autorização do Felipe; ele se preocupa com quebrar o app em semana de prova.

## 6. Decisões tomadas (e por quê)

- **Gramáticas (3.0.0):**
  - nenhuma gramática nova foi embutida: não há conteúdo autorizado, e o de um livro protegido não se copia nem se inventa;
  - as chaves de armazenamento de Kelley e Bergmann continuam as mesmas (sem migração de progresso, que é onde se perde dado); as outras levam `@id`;
  - o pacote é do aparelho, como o resto do material; a escolha é do perfil; o arquivo de perfil leva só os pacotes que o perfil usa;
  - excluir um pacote não apaga o progresso feito nele: importando de novo, ele volta;
  - a história das Crônicas não entra em pacote e não foi reescrita: sem história própria, a aventura é genérica e diz isso ao aluno;
  - as dicas do Gamida continuam numa gramática importada, sem citar a seção do Kelley ou do Bergmann.
- **Editor de gramática (3.1.0):** só "Salvar gramática" muda o que se estuda; até lá é rascunho, um por vez. Mudar a grafia de uma palavra copia o progresso, com confirmação, e deixa o da antiga: outra gramática do idioma pode usá-la.
- **Backup:** ao restaurar, vale o registro mais recente de cada palavra, e um erro pendente só some se o outro lado já o tinha resolvido.
- **Hospedagem:** Cloudflare (Worker com arquivos estáticos, porque o painel atual cria Workers no lugar de Pages). O GitHub Pages sai quando o repositório ficar privado.
- **Contas:** sem servidor nem banco de dados próprio. A conta do aluno é a conta Google dele, e o perfil fica num arquivo na pasta oculta do **Drive do próprio aluno** (permissão `drive.appdata`). Login OAuth no navegador (fluxo de token), sem bibliotecas externas.
- **Sem verificação formal no Google.** "Publicar" só libera o login; não coloca o app em loja.
- **Contato público:** só o e-mail do Gamida, nunca o pessoal (teste do módulo 27).
- **Modos de prova** são temporários, isolados e removidos depois: "Prova de amanhã" (v2.51–2.55, removido na 2.56) e "Estudo para exame" (v2.57–2.60, removido na 2.61). Ficou só a estrutura geral reutilizável: lição `special` e a "batalha extra" das Crônicas.
- **Recorte de conteúdo:** o que for "para a prova" sai **só** dos PDFs das provas que o Felipe mandar.

## 7. Histórico recente (resumo)

- **3.1.0 (proposta):** data da última revisão no registro; aviso e memória quando falta espaço; editor de gramática em formulário; três ajustes de conteúdo a validar.
- **3.0.0 (proposta):** gramática como unidade encapsulada e importável; restauração de backup por palavra e atômica; favoritas por perfil; sentidos de todas as lições abertas na mesma palavra (8 palavras com sentidos diferentes entre lições, como רָעָה "mal" e "pastorear").
- **2.68.0:** decisões do Felipe em 23/12/2026:
  - o relógio do simulado corre com a tela bloqueada ou a aba em segundo plano;
  - a palavra sai da lista de erros com 3 acertos escritos em dias diferentes, sem erro no meio, ou pelo "Remover";
  - singular por plural ("você" por "vocês") continua sendo erro.
- **2.67.0:** grego conferido item a item com o Bergmann (463 itens de vocabulário, 94 tabelas, 204 frases):
  - *vocabulário:* nenhuma palavra das lições falta no app (diferenças de grafia na pendência 8); 19 respostas que o livro dá passaram a ser aceitas ("porque" para γάρ, "vocês" para ὑμεῖς...); preposições com um apóstrofo só, com migração do progresso;
  - *análise das frases:* classe de οὐ, μή, ἰδού, Ἴδε, δέ, εἰ, πῶς, ὅτε, ὅπου e μηδέ conforme o livro; contração de μισεῖ; μείζων superlativo em 1Co 13.13; dativo de Gl 5.16; χωρίς;
  - *tabelas:* radical de ἵημι;
  - título real do livro no rodapé e nos créditos.
- **2.66.0:** revisão geral do código, com teste de regressão para cada correção:
  - *conteúdo do aluno:* apagar o alfabeto não descarta mais capítulos próprios; dois toques na troca de idioma não misturam o material; o aviso de duas abas oferece recarregar;
  - *correção das respostas:* interrogação esquecida é deslize; tradução de outra palavra ("irmã" por "irmão") é erro; o guardião não pergunta mais o caso de preposições;
  - *revisão espaçada:* errar recomeça do intervalo curto; rever antes de vencer não aumenta o intervalo; Morte Súbita soma domínio e o Caminho do domínio registra erros;
  - *teclado e celular:* tecla presa responde uma vez só; busca de hebraico sem vogais; tabelas pelo teclado;
  - *sincronização (desligada):* quatro casos de perda de progresso fechados antes de ligar o login.
- **2.65.0:** auditoria de direitos autorais (`docs/direitos-autorais.md`): pronúncia do alfabeto grego e uma instrução de tela, copiadas do Bergmann, reescritas.
- **2.64.8:** roadmap registra que repositório privado derruba o GitHub Pages no plano Free (aconteceu em 10/12 e foi revertido).
- **2.64.7:** roadmap: passos 1 e 2 do Google concluídos; publicação do login em espera.
- **2.64.6:** endereço definitivo `gamida.linguasbiblicas.workers.dev` (troca do subdomínio da conta no Cloudflare); branches `fable` e `grego` apagadas.
- **2.64.5:** branches sincronizadas: `main` igualada à `dev`; `fable` e `grego` (abandonadas) apagadas pelo Felipe no GitHub (a sessão na nuvem não pode apagar branches).

- **2.42–2.47:** refatoração em `js/screens/`, "Misturadas" na prática, painel "Hoje" recolhível no celular, Crônicas com menus recolhidos, interface em pixel, pausa e transliteração depois do 1º erro.
- **2.48–2.50:** referências bíblicas no vocabulário de hebraico, caçada completa com todo o vocabulário, "Mostrar dica" na prática.
- **2.51–2.61:** modos de prova, criados e removidos (ver acima).
- **2.58.1:** guardião das Crônicas mais claro no celular (frase compacta, passo a passo, pergunta antes da frase) e teste que confere todas as perguntas do guardião.
- **2.62–2.64:** produção:
  - `npm run build`, cabeçalhos e Cloudflare;
  - política de privacidade e termos de uso;
  - ID do cliente Google e contato público `gamida.app@gmail.com`;
  - proteções de progresso na sincronização;
  - `.gitignore` de credenciais.

## 8. Armadilhas conhecidas

- **Gramáticas:**
  - não mude a ordem de `BUILT_IN` em `grammars.js`: a primeira de cada idioma é a padrão, e as chaves de progresso de todos os alunos são as dela;
  - chave nova do que é da gramática usa `GamidaGrammars.scope(idioma)`; do que é da palavra, o idioma. Errar aqui mistura o progresso de duas gramáticas;
  - lista de palavras de várias lições: monte com `uniqueByTerm` ou `withSenses` (`state.js`), senão a palavra repetida aceita só um dos sentidos;
  - `item.favorite` é reflexo da lista do perfil: gravar nele sem `FavoritesModule.set` não guarda nada.
- **Progresso só pelo `ProgressStore`:** `localStorage.setItem` direto perde o que não couber, e `getItem` direto não enxerga o que ficou na memória.
- **Ação `data-on-click`** só encontra função declarada com `function`: `const nome = () =>` num script comum não vira propriedade de `window`.
- **Arquivos sem ponto e vírgula:** uma linha que começa com `[` ou `(` gruda na anterior (ASI). Já causou erro em teste.
- **Cloudflare:**
  - por padrão, redireciona `x.html` → `x` (307). O service worker **recusa resposta redirecionada** na navegação, o que quebraria o app instalado e sem internet. Por isso o `wrangler.jsonc` tem `html_handling: "none"`, e o `_redirects` tem `/ /index.html 200`;
  - `not_found_handling` fica em `"none"`, para dar 404 de verdade.
- **Playwright:**
  - não intercepta pedidos de página controlada por service worker: use `serviceWorkers: "block"` ao simular o Google;
  - para testar "sem internet", espere o service worker controlar a página (recarregar e esperar `navigator.serviceWorker.controller`) antes de `setOffline`;
  - para abrir o site publicado: `chromium.launch({ proxy: { server: process.env.HTTPS_PROXY } })`. O navegador já confia no certificado do proxy.
- **Rede das sessões:** só alcança hosts liberados. Consultas à documentação do Google, do Cloudflare ou do GitHub falham; não invente detalhes de telas, peça print ao Felipe.
- **Troca de idioma:** carregue o material antes de mudar `AppState.language`. As chaves gravadas usam o idioma atual; mudar antes grava o progresso de um no outro.
- **Chave do progresso é o texto do termo.** Mudar a grafia de um `term` (vocabulário ou frase) faz o aluno perder o progresso, a não ser que `canonicalTerm` (`state.js`) leve as duas grafias à mesma chave, como faz com os apóstrofos do grego. No grego, o apóstrofo é ᾽ (U+1FBD), e um teste confere.
- **Tolerância de digitação:** `evaluateAnswer` consulta o vocabulário aberto (`AppState.chapters`) para saber se a resposta é outra palavra. Em teste sem navegador, passe `glosses` nas opções.
- **Lições `special`:**
  - ficam fora das Crônicas, do Caminho do domínio, da Chuva (a não ser que escolhidas) e das seleções de várias lições;
  - nos testes, use uma lição especial de mentira (`licao_especial`), não os dados reais.
- **Extração de hebraico de PDF:** use `pdftotext -bbox` com reconstrução por posição; o texto corrido sai embaralhado.
- **Versão no rodapé:** o `bump-version.js` acerta pelo padrão `<span id="footer-version-tag">` (antes ficava atrasada).
- **Preferências salvas** que apontam para lição removida: a Chuva volta ao padrão e o Mago da Morfologia marca todas.

## 9. Como retomar numa conversa nova

Diga, por exemplo: **"Leia docs/ROADMAP.md e vamos continuar a produção a partir da pendência N"**. Antes de mexer:

1. `git fetch origin && git status`: confirme que está na `dev` e em dia (a proposta 3.1.0 está na `proposta/3.0`).
2. Leia a pendência e as seções 2 e 8 deste arquivo.
3. Ao terminar: versão nova, testes, commit, envio para a `dev`, conferência no ar e **atualização deste roadmap**.
