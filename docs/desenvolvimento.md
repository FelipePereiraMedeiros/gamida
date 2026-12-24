# Desenvolvimento

## Testes

| Comando | O que roda |
|---|---|
| `npm run test:unit` | Os testes de unidade (`tests/*.test.js`), em Node, sem navegador. |
| `npm run test:py` | Os testes em Python (`tests/test_*.py`): análise de frases, restauração do hebraico, orientação de leitura. |
| `npm run e2e` | Os testes de navegador (`tests/e2e/*.e2e.js`), em Chromium, com um servidor local e sem acesso à internet. |
| `npm run test:all` | Os três, nessa ordem. |

Os testes de navegador precisam do Playwright com o Chromium. Ele não é dependência fixa do projeto, para não pesar em quem só edita conteúdo:

```bash
npm install --no-save playwright@1.63.0
```

```bash
npx playwright install chromium
```

Para rodar só um arquivo, passe parte do nome: `npm run e2e -- cronicas`.

### O que os testes de navegador cobrem

- **Aplicativo:** abre nos dois idiomas, passa por todas as abas, pratica por alternativas e não tem rolagem lateral no celular.
- **Crônicas do Escriba:** um capítulo inteiro no hebraico e no grego (criaturas, guardião, frases, progresso), o mapa de cada livro, o ataque quando o tempo acaba e a caçada completa com a palavra errada voltando no fim.
- **Perfis:** cada perfil com o próprio progresso. A sincronização com o Google desligada por padrão e, no modo de teste, com o Google simulado: subir o perfil, outro aparelho receber e perguntar qual versão manter.
- **Gramáticas:** importar, trocar e voltar sem mudar nada; pacote inválido, malicioso e sem alfabeto, frases ou marcos; perfil e backup com pacote; troca com internet lenta; abertura de dados das versões 2.65.0 e 2.68.0; restauração de backup antigo; favoritas por perfil.
- **Editor de gramática:** criar do zero em 320 px e pelo teclado, com recarga no meio; exportar e importar noutro aparelho; editar a importada em uso, com troca de grafia; rascunho trocado, sem espaço e com HTML malicioso.
- **Armazenamento cheio:** o localStorage é preenchido até a cota; o progresso fica na memória, sai no arquivo de perfil e é gravado quando volta a caber; trocar de perfil não deixa nada pela metade.
- **Chuva de Pedras:** jogar, pausar, terminar e mandar os erros para a revisão.
- **Uso sem internet:** depois da primeira visita o app abre e funciona sem conexão nos dois idiomas (fontes incluídas); aberto direto do disco (file://), usa o pacote de dados; num servidor normal, o pacote de 1,5 MB não é baixado.
- **Prática com várias lições:** na ordem das lições, a fila vai lição por lição; com "Misturadas", as palavras (ou frases) de todas as lições selecionadas vêm embaralhadas juntas.
- **Hoje e progresso unificado:** o painel leva ao Caminho do domínio e, com palavras vencidas, à revisão; pode ser ocultado no dia. Acerto digitado nas Crônicas soma ao domínio da palavra.
- **Teclado:** segurar Enter ou um número responde uma questão só; Enter aciona o botão em foco; as tabelas são montadas sem mouse.
- **Segurança:** todas as ações da página apontam para funções existentes e funcionam com a CSP ligada. Um capítulo importado com HTML malicioso em todo texto passa por todas as telas (prática, correção, análise da frase, dicionário, tabelas, simulado, trilha, morfologia, Chuva de Pedras, Crônicas, perfil) sem injetar nada. O perfil percebe mudanças sem interceptar o armazenamento, e uma segunda aba aberta é avisada.

Qualquer pedido para fora do servidor local conta como falha: o Gamida não pode depender de servidores externos.

O robô das Crônicas lê o estado da batalha por `window.__scribeBattle`. Esse gancho só existe quando a página é aberta pelos testes (`window.__GAMIDA_TEST__`).

## Integração contínua

`.github/workflows/testes.yml` roda tudo a cada envio e a cada pull request:

- testes de unidade e testes Python;
- conferência do `css/tailwind.css` compilado;
- aviso de direitos autorais em todo arquivo-fonte;
- testes de navegador.

Para impedir que um envio com teste quebrado chegue à `dev` ou à `main`, ligue a proteção de branch no GitHub (*Settings → Branches → Add rule*), exigindo que os checks "Unidade, Python e estilos" e "Testes de navegador" passem.

## Crônicas do Escriba: arte vinda da versão original

`js/modules/scribe-graphics.js` é **gerado** a partir da versão original do jogo, de José Henrique Rosseto (ver `CREDITOS.md`). Não edite esse arquivo à mão.

O código original não fica no repositório. Para atualizar a arte quando houver versão nova:

1. Salve a página da versão original (HTML) em algum lugar fora do repositório.
2. Rode `npm run cronicas:arte -- caminho/da/pagina.html`.
3. Confira as Crônicas no navegador e rode `npm run test:all`.

Para só verificar se o módulo atual bate com uma versão salva: `npm run cronicas:arte -- caminho/da/pagina.html --conferir`.

Estes arquivos partiram da versão original, mas são mantidos à mão e não são gerados:

- **`scribe-map.js`:** o mapa do Livro I veio do original; os mapas do Livro II e do Segundo Rolo são do Gamida.
- **`scribe-fx.js`:** as animações originais, com os golpes do grego acrescentados.

**Interface em pixel** (`css/cronicas-pixel.css`, carregado depois de `games.css`):

- letras em pixel (Pixelify Sans, em `fonts/web/`) em tudo das Crônicas, menos o hebraico e o grego e o ensino do pergaminho (gramática e tabelas), que ficam na letra da interface para leitura longa;
- molduras em pixel por `border-image` (`--scf-panel`, `--scf-raised`, `--scf-gold`...), geradas por `node scripts/molduras-cronicas.js`. Para mudar uma cor de moldura, edite a tabela `FRAMES` do script e rode-o;
- ícones em pixel do HUD e dos itens (`pixelIcon` em `scribe-common.js`), com o contorno escuro acrescentado sozinho.

As fichas dos capítulos (`scribe-campaign.js`) e a história (`scribe-lore.js`) também são mantidas à mão.

## Avisos de direitos autorais

`node scripts/license-headers.js` acrescenta o aviso onde faltar. Os arquivos das Crônicas em coautoria recebem o aviso com os dois coautores (lista em `scripts/license-headers.js`).

## Segurança

- **Política de segurança de conteúdo (CSP)** no `index.html`: só roda script do próprio site (`script-src 'self'`), sem `eval` e sem JavaScript dentro do HTML. O Google só entra em `connect-src`, para a sincronização do perfil (desligada até ser ativada). A página `oauth-callback.html` tem uma CSP ainda mais fechada.
- **Ações sem JavaScript no HTML:** em vez de `onclick="f('x')"`, use `data-on-click="f('x')"` (também `data-on-change`, `data-on-input`, `data-on-submit`, `data-on-keydown` e `data-on-scroll`). Quem lê esses atributos é `js/modules/actions.js`. Ele não executa o texto como código: aceita só uma chamada de função, com textos, números, `true`/`false`/`null`, `this`, `this.value`, `this.checked` ou `event`. Um elemento com `role="button"` e `data-on-click` também responde a Enter e Espaço.
- **Escape único:** todo texto vindo de dado entra no HTML por `escapeHTML` (`js/modules/html.js`). As outras cópias foram removidas, e o teste de segurança acusa se alguma voltar.
- **Script inicial** (idioma antes da primeira pintura e `APP_VERSION`): `js/boot.js`.
- **Perfis:** as mudanças são percebidas comparando as chaves do perfil a cada 1,5 s, sem mexer em `Storage.prototype`. Com o Gamida aberto em duas abas, aparece um aviso; se a outra aba gravar progresso, o aviso oferece recarregar.

## Aplicativo instalável e sem internet

- **`manifest.webmanifest`:** nome, cores e ícones. Os ícones (`icons/`) são gerados por `node scripts/build-icons.js`, que precisa do Playwright.
- **`sw.js`:** o service worker. Na primeira visita ele guarda no aparelho a página, os estilos, os scripts, as fontes, os ícones e os dados dos capítulos (cerca de 70 arquivos); depois disso, tudo é servido do aparelho. Cada versão do Gamida tem o próprio cache. Quando uma versão nova termina de baixar, o app mostra "Versão nova do Gamida pronta" com o botão Atualizar.
- **A lista de arquivos e a versão do cache** são geradas por `node scripts/build-sw.js`, que o `bump-version.js` já roda. O teste "Funcionamento sem Internet" acusa se o `sw.js` ficar desatualizado.
- **`js/modules/pwa.js`:** registra o service worker e mostra o aviso de atualização.
- **Pacote de dados:** `data/data-bundle.js` só é carregado quando o app é aberto direto do disco, onde a busca dos arquivos JSON falha.
- **Quadros por segundo:** as telas animadas das Crônicas desenham no máximo 30 quadros por segundo (10 com "reduzir movimento"), para poupar a bateria do celular.
- **Lembrete de cópia:** com progresso e mais de 14 dias sem cópia (arquivo baixado ou nuvem), o app lembra de baixar o arquivo de perfil. O aluno pode adiar por 7 dias.

## Painel "Hoje" e progresso unificado

- **No celular** o painel começa recolhido numa barra de uma linha (meta do dia e o próximo passo), para a prática ficar em primeiro plano. Um toque abre; a escolha fica em `gamida_today_open`. No computador ele fica sempre aberto.
- **`js/modules/today.js`:** no topo da aba Praticar, um único próximo passo. A ordem é: revisar as palavras vencidas (ou, sem vencidas, as erradas), o próximo capítulo liberado do Caminho do domínio e o próximo capítulo das Crônicas. Os outros passos ficam em "Depois", junto com a meta do dia e os dias seguidos. "Ocultar hoje" esconde o painel até o dia seguinte. Ele é redesenhado ao abrir o app, ao voltar à aba Praticar e ao voltar à janela.
- **Domínio:** continua sendo 3 acertos seguidos escrevendo a resposta. Agora o acerto digitado nos jogos (Morte Súbita, Chuva de Pedras e Crônicas, com "Resposta: digitar") também conta. Acerto por alternativa não conta, como na prática. Erro em qualquer modo, inclusive no Caminho do domínio, manda a palavra para a lista de erros; ela sai de lá com 3 acertos escritos em dias diferentes, sem erro no meio (`recordErrorListHit` em `srs.js`), ou pelo "Remover" do modo Erros. "Lembrei", "Fácil" e acerto por alternativa não contam.
- **Intervalos da revisão:** errar zera o intervalo, em qualquer modo. "Lembrei" e "Fácil" só o aumentam em cartão vencido (`nextInterval` em `srs.js`): rever a lista de erros várias vezes no mesmo dia não joga a palavra para semanas depois.
- **Selo da caçada completa:** aparece no Caminho do domínio ("★ caçada completa nas Crônicas").

## Atualização do vocabulário nos aparelhos

Os capítulos ficam guardados no aparelho (IndexedDB, com cópia no localStorage). A cada versão nova, `DataLoader.loadChapters` troca a cópia guardada pelo vocabulário atualizado:

- **Capítulo sem edição do aluno:** vem inteiro da versão nova.
- **Favoritas:** desde a 3.0.0 são do perfil (`js/modules/favorites.js`, chave `gamida_<idioma>_favorites`), pelo termo, e vão no arquivo de perfil. `item.favorite` nos capítulos abertos é só o reflexo dessa lista, refeito a cada carga. As que estavam dentro dos capítulos passaram, uma vez, para todos os perfis do aparelho (`migrate`); por isso `carryFavorites` ainda existe no `data-loader.js`.
- **Capítulo editado pelo aluno** (`_userModified`, no editor de capítulos) **ou criado por ele** (`_custom`): as edições ficam, e `syncItemClassification` acrescenta o que a versão nova trouxe. Entram palavras que faltam, campos novos das palavras (como `refs`) onde estiverem vazios, a classificação gramatical, e tabelas e frases novas.
- **Favoritar não é editar:** até a v2.48, favoritar uma palavra marcava o capítulo como editado, e ele parava de receber palavras novas. Era isso que fazia faltar palavras na prática e na caçada completa das Crônicas em alguns capítulos. Capítulos já marcados assim recebem as palavras que faltam na próxima atualização.
- Uma palavra que o aluno apagou de um capítulo padrão no editor volta na atualização seguinte.
- **Lições de sistema temporárias** (marcadas com `"special"`, como foi a "Prova de amanhã" da Prova 2 de Hebraico 2): quando saem do padrão, saem também dos aparelhos na atualização seguinte. Capítulos criados pelo aluno continuam.

## Navegação (onde fica cada coisa)

| Item | Seção | O que tem |
|---|---|---|
| **Estudar** | `#tab-practice` | Painel "Hoje" e a prática (digitação, escolha, frases, favoritas, erros; alfabeto na Lição I) |
| **Revisar** | `#tab-assessment`, lado `review` | Revisão (Revisão Inteligente, Caminho do domínio, Mago da Morfologia) e Prova (Simulado) |
| **Jogar** | `#tab-assessment`, lado `play` | Chuva de Pedras, Morte Súbita e Crônicas do Escriba |
| **Consultar** | `#tab-vocab` e `#tab-paradigms` | Dicionário e Tabelas e grafos, com a chave `#consult-switch` entre os dois (Tabelas fica apagado em capítulo sem tabelas) |
| **Perfil** | `#tab-profile` e `#tab-manage` | Perfil, meta de estudo, perfis do aparelho, arquivo de perfil e "Gerenciar conteúdo" (editor de capítulos e backup, para quem precisa) |

- **Revisar e Jogar** são os dois lados do mesmo painel: `switchTab("review")` e `switchTab("play")` mostram os grupos com o `data-hub` correspondente. `switchTab("assessment")` vale como Revisar.
- **Critério para pôr algo novo:** pense no que o aluno quer fazer naquela hora (estudar, revisar, jogar, consultar). Ferramenta de bastidor fica no Perfil, fora da navegação principal.
- **Batalha das Crônicas em destaque:** na batalha (`body.sc-focus`), o cabeçalho, a navegação, o rodapé e os botões das Crônicas recolhem e a arena cresce. O botão "Menus" traz tudo de volta por cima do jogo (`body.sc-chrome-open`), sem mover a arena nem as alternativas; no computador, levar o mouse à borda esquerda ou ao topo também traz, e os menus recolhem ao voltar ao jogo. Fora da batalha (mapa, vitória, sair) tudo volta ao lugar.
- **Crônicas, transliteração depois do erro:** ao errar uma alternativa de uma criatura, todas as alternativas passam a mostrar a transliteração embaixo (`revealTranslits`), nos dois sentidos da pergunta. As opções vêm de `buildChoiceOptions` (`state.js`), que agora traz a `transliteration` de cada item.
- **Prática, "Mostrar dica":** a classificação do termo (substantivo, verbo...) e, em sessões com várias lições, a lição do termo ficam escondidas no canto do quadro. Aparecem no botão "Mostrar dica" ou sozinhas depois da resposta, e voltam a esconder na questão seguinte (`resetQuestionMeta` e `showQuestionMeta` em `js/screens/practice.js`). Em frases o botão não aparece, porque "Frase" não diz nada.
- **Pausa nos jogos:** a Chuva de Pedras pausa no botão, no Espaço ou no Esc. As Crônicas pausam no botão "Pausar" da batalha, no P ou no Esc: o tempo da pergunta e o prazo de fuga da criatura veloz param, a arena congela e a pergunta fica coberta. Nos dois jogos, sair da aba ou bloquear o celular pausa sozinho. A Morte Súbita não tem relógio.
- **Celular:** a entrada de capítulo das Crônicas mostra os botões logo depois da história, com o pergaminho recolhido. No Perfil, os quadros de números e de configurações começam recolhidos.
- **Leitores de tela:**
  - a arena das Crônicas descreve em texto quem luta contra quem, com a vida de cada um;
  - a Chuva de Pedras anuncia a pedra em foco (`#sr-target-text`);
  - os ícones decorativos têm `aria-hidden`.

## Gramáticas

O formato do pacote e o passo a passo estão em `docs/gramaticas.md`. No código:

- **`js/modules/grammars.js`** é o registro único: as embutidas (`BUILT_IN`), as importadas neste aparelho e qual está em uso em cada idioma. O resto do código pergunta a `GamidaGrammars.active(idioma)`; um teste (módulo 26) acusa prefixo de id ou nome de autor escrito em outro arquivo.
- **`js/modules/grammar-packs.js`** confere, guarda e exclui os pacotes. A conferência copia só os campos conhecidos: o que não está na lista não chega ao app.
- **Chaves de armazenamento.** `GamidaGrammars.scope(idioma)` dá o trecho da chave do que é da gramática: `hebrew` e `greek` para as padrão (as chaves de sempre) e `greek@id` para as outras.
  - *Da gramática:* capítulos guardados, última lição, lições selecionadas, ordem, mistura, Caminho do domínio, Crônicas, Chuva de Pedras e lições do Mago.
  - *Do idioma (da palavra):* revisão, domínio, lista de erros, favoritas e recorde da Morte Súbita.
- **Conteúdo do pacote** no IndexedDB, sem cópia no localStorage: ele tem cerca de 5 MB para tudo, e sem espaço a revisão do aluno deixaria de ser gravada. Só a ficha (`gamida_grammar_packs`) fica no localStorage, porque o registro é lido antes de o banco abrir.
- **Mesma palavra em duas lições abertas:** `collectSenses` e `withSenses` (`state.js`) juntam os sentidos. Quem monta uma lista de palavras de várias lições usa `uniqueByTerm`.
- **Restaurar backup:** `SRSModule.mergeRetention` decide palavra por palavra. Desde a 3.1.0 cada registro traz `reviewedAt` (milissegundos), gravado em toda ação que o muda; nos antigos, a data é deduzida: a próxima revisão menos o intervalo. Vale a maior das duas, porque a 2.68 mexe no registro sem atualizar a `reviewedAt` que veio de um arquivo novo. `saveChapterFromJSON` confere tudo antes de gravar e desfaz se faltar espaço.
- **Carregar um arquivo de perfil** substitui o perfil inteiro (com cópia para desfazer); não há união. A data vai no arquivo.
- **Editor em formulário:** as regras em `js/modules/grammar-draft.js` (sem tela, testadas em Node) e a tela em `js/screens/grammar-editor.js`. O rascunho é um pacote incompleto, guardado só no IndexedDB (`gamida_grammar_pack_draft@1`). `_was` em cada palavra é a grafia com que ela foi aberta, e é por ele que a troca é percebida. A conferência final é `GrammarPacks.validate`, a mesma da importação.

## Gravação do progresso e falta de espaço

Revisão, domínio, recordes, Caminho do domínio, Chuva de Pedras, Crônicas, favoritas, dias de estudo e meta são lidos e gravados por `ProgressStore` (`js/modules/progress-store.js`), nunca direto no `localStorage`. Quando o navegador não grava, o valor fica na memória e continua valendo na leitura e no arquivo de perfil; o aviso no alto da página fica até tudo estar gravado, cada gravação seguinte tenta de novo as que faltam, e fechar a página pede confirmação. Preferências (última lição, ordem, som) seguem direto no `localStorage`: se não couberem, só voltam ao que eram.

`ProfilesModule.applySnapshot` é inteira ou nenhuma: sem espaço, devolve as chaves como estavam e lança erro com a explicação.

## Organização do código

O app não usa módulos ES: cada arquivo é um `<script>` comum, na ordem do `index.html`.

- **`js/app.js`:** estado, início, navegação (`switchTab`), utilidades, SRS, troca de idioma, alfabeto e o menu do celular.
- **`js/screens/`:** uma tela por arquivo, carregados antes do `app.js`. As funções e variáveis são globais e conversam com as do `app.js`:
  - `practice.js`: Estudar (o motor da prática e o atalho de Enter);
  - `review.js`: Revisar e Jogar (simulado, flashcards, Morte Súbita);
  - `consult.js`: Consultar (dicionário e tabelas);
  - `manage.js`: Gerenciar conteúdo (restaurar, importar, exportar, editor de capítulos em JSON);
  - `grammar-editor.js`: o editor de gramática em formulário, aberto por Gerenciar conteúdo.
- **Crônicas do Escriba:**
  - `scribe-rules.js`: as regras sem tela (capítulos, ondas, dano, nível, perguntas do guardião, progresso salvo); é o que os testes de unidade exercitam;
  - `scribe-chronicles.js`: o motor e as telas;
  - `scribe-common.js`: o que os módulos de desenho repetiam (reduzir movimento, `rnd`, `esc`).

Os testes que conferem o código-fonte leem o `app.js` junto com `js/screens/` (`tests/test-utils.js`). Arquivo novo em `js/` entra sozinho na lista do service worker ao rodar `node scripts/build-sw.js`.

## Referências bíblicas do vocabulário

Cada palavra do hebraico pode trazer `refs`: versículos onde ela aparece, para a futura seção de leitura da Bíblia (Antigo Testamento em hebraico, Novo em grego).

- **Formato:** códigos OSIS, `Livro.capítulo.versículo` (`"Gen.2.24"`, `"1Sam.17.26"`, `"Ps.119.105"`). É o formato das bases abertas do texto bíblico, o que facilita abrir o versículo direto.
- **Versificação:** a das Bíblias em português. Em alguns livros a Bíblia hebraica numera diferente (por exemplo, os Salmos com título contam o título como versículo 1); a futura seção precisa converter.
- **Origem:** 520 palavras das lições III a XXXI, a partir da lista de vocabulário do Kelley usada em sala. As 12 linhas da lista que não correspondem a uma palavra do Gamida ficaram de fora (artigo, conjunção, preposições e marca do objeto, que são gramática; e formas de outro tronco ou outra palavra).
- **Conferência:** `tests/25-bible-refs.test.js` confere o formato, o livro, o capítulo e algumas referências conhecidas.
- O grego ainda não tem referências.

## Lições especiais e modos à parte

Os modos temporários de prova ("Prova de amanhã", v2.51–v2.55, e "Estudo para exame", v2.57–v2.60) já saíram. Ficou deles só a estrutura geral, sem conteúdo, para um próximo modo à parte:

- **Lição especial** (`"special": "..."` no capítulo): fica fora das Crônicas e do Caminho do domínio (`!c.special`), não entra na Chuva de Pedras nem no Simulado a não ser que esteja aberta, e nunca se mistura numa seleção de várias lições (`standaloneSpecial` e o filtro em `setSelectedChapters`, em `state.js`). Quando sai dos dados, o `data-loader.js` também a tira dos aparelhos. Os testes usam uma lição especial de mentira (`licao_especial`), sem depender dos dados.
- **Batalha extra das Crônicas** (`window.ScribeExtra.startExtraBattle` em `scribe-chronicles.js`): batalha fora da campanha, com as palavras e as frases que outro módulo mandar. Vale o herói, o nível e o XP, mas não marca capítulo nem dá relíquia. O teste do guardião no celular (`tests/e2e/02-cronicas.e2e.js`) a usa.

Ao criar um modo temporário novo, deixe tudo dele marcado com o nome do modo e escreva aqui o roteiro de remoção.
