# Gramáticas

O Gamida ensina por uma gramática de cada vez em cada idioma. Vêm com ele a de Page H. Kelley (hebraico) e a de Johannes Bergmann (grego). Outras entram de três jeitos: **criadas** no próprio Gamida, em formulário; **importadas** em um arquivo; ou **embutidas** por quem desenvolve o Gamida.

## Criar ou editar uma gramática no Gamida

1. Abra **Perfil › Gerenciar conteúdo › Criar gramática**.
2. Preencha idioma, título, autor e origem do conteúdo. A origem é obrigatória, como na importação.
3. Dê um título à primeira lição e acrescente as palavras: o termo, as traduções (uma por linha; a primeira é a que aparece nas alternativas), a transliteração e a classe. Na aba **Frases**, o mesmo para frases simples.
4. As setas mudam a ordem, **Editar** abre a palavra no lugar dela e **Excluir** pergunta antes.
5. **Salvar gramática** a deixa pronta para estudar neste aparelho; **Exportar arquivo** gera o pacote que os alunos importam.

Tudo o que se escreve fica guardado como rascunho e continua lá ao recarregar a página; há um rascunho por vez. Para mudar uma gramática importada, toque em **Editar** na lista. O formulário mostra as lições como o aluno as vê, inclusive as que ele editou em JSON. Tabelas, grafos, análise das frases, notas, marcos e lição do alfabeto não aparecem no formulário, mas continuam no pacote; só a análise é apagada, com aviso, quando o texto da frase muda.

**Mudar a grafia de uma palavra** faz dela outra palavra. Se você já a estuda, o Gamida pergunta ao salvar se leva o progresso para a grafia nova. Vale para o seu perfil: quem já estuda pela mesma gramática em outro aparelho recomeça nessa palavra.

## Importar uma gramática

1. Abra **Perfil › Gerenciar conteúdo › Importar gramática** e escolha o arquivo `.json`.
2. Confira o título, o autor e a origem na pergunta que aparece e confirme.
3. Toque em **Estudar**. Dali em diante, o seletor **Gramática** aparece junto do idioma e das lições.

**Direito sobre o conteúdo.** Importe só conteúdo seu ou que você tenha autorização para usar. Lista de palavras, frases e explicações de um livro pertencem a quem o escreveu. O arquivo fica no aparelho e no arquivo de perfil de quem o usa; o Gamida não o publica nem o envia a ninguém.

**O que é de cada gramática e o que é seu**

| Fica com a gramática | Vale em todas do mesmo idioma |
|---|---|
| lições selecionadas, última lição, ordem | revisão espaçada e domínio de cada palavra |
| capítulos que você editou | lista de erros |
| Caminho do domínio | favoritas |
| Crônicas, Chuva de Pedras | recorde da Morte Súbita, dias de estudo, meta |

A palavra é reconhecida pelo termo escrito igual. `λόγος, -ου, ὁ` e `λόγος` contam como duas palavras: para aproveitar o que o aluno já sabe, escreva o termo como o Gamida escreve.

Importar de novo um pacote com o mesmo `id` (o arquivo exportado pelo editor mantém o da gramática aberta) troca o conteúdo e mantém o progresso e as lições que o aluno editou. Excluir o pacote tira o conteúdo do aparelho e mantém o progresso.

## Formato do pacote

Um arquivo JSON de até 5 MB. O exemplo completo, de redação própria, está em [`exemplo-gramatica.json`](exemplo-gramatica.json). O mínimo:

```json
{
  "format": "gamida-grammar",
  "formatVersion": 1,
  "id": "minha-gramatica",
  "language": "greek",
  "title": "Minha gramática",
  "author": "Nome de quem escreveu",
  "source": "Conteúdo próprio, escrito para a turma de 2027.",
  "chapters": [
    {
      "id": "licao_1",
      "title": "Lição 1 - Primeiras palavras",
      "items": [
        { "term": "λόγος, -ου, ὁ", "translations": ["palavra"], "type": "Substantivo" }
      ]
    }
  ]
}
```

### Pacote

| Campo | | O que é |
|---|---|---|
| `format`, `formatVersion` | obrigatório | sempre `"gamida-grammar"` e `1` |
| `id` | obrigatório | letras minúsculas sem acento, números e hífen; identifica o pacote para sempre |
| `language` | obrigatório | `"hebrew"` ou `"greek"` |
| `title`, `author` | obrigatório | aparecem no seletor e no rodapé |
| `source` | obrigatório | de onde vem o conteúdo e com que direito; aparece no rodapé |
| `publisher` | opcional | editora |
| `alphabet` | opcional | id da lição do alfabeto, que abre os jogos das letras |
| `gates` | opcional | a partir de que lição o guardião das Crônicas pergunta cada ponto: `pessoa` e `tronco` no hebraico; `pessoa`, `tempo` e `caso` no grego |
| `chapters` | obrigatório | as lições, na ordem (até 200) |

### Lição (`chapters`)

- `id` (letras sem acento, números, `_` e `-`) e `title`: obrigatórios. "Lição 3 - Assunto" no título dá o rótulo curto dos jogos.
- `items`, as palavras: `term` e `translations` (lista; a primeira é a que aparece nas alternativas) são obrigatórios. Opcionais: `transliteration`, `type` ("Verbo", "Substantivo (f)"...; é o que alimenta o filtro por classe), `notes`. Na lição do alfabeto, também `name`, `sound` e `uppercase`.
- `sentences`, as frases: `term` e `translations`. Opcionais: `id`, `type` ("Frase" ou "Expressão"), `transliteration`, `notes`, `syntax_type`, `tokens`.
- `tokens`, a análise palavra por palavra: `text` é obrigatório. Opcionais: `lemma`, `transliteration`, `word_class`, `inflection`, `syntax_role`, `context_meaning`, `notes`, `parts` (partes da palavra hebraica, com `segment`, `type`, `meaning`, `inflection`, `phonetics`).
- `paradigms`, as tabelas: `type: "table"`, `title`, `headers` e `rows`; ou `type: "diagram"`, `title`, `concept` e `elements` (`term` e `spatial_relation`).

Campo que não está nesta lista fica de fora, e a tela diz quais foram: é como se descobre um nome escrito errado.

### O que depende do que o pacote traz

| Sem isto | Acontece isto |
|---|---|
| `alphabet` | não há jogos do alfabeto |
| `sentences` | o modo Frases some; o guardião das Crônicas ataca com palavras |
| `tokens` | a frase é praticada, mas sem o botão de análise e sem guardião de frases; o Mago da Morfologia avisa que não há análise |
| `gates` | o guardião não faz perguntas de gramática |
| `paradigms` | Tabelas e grafos fica apagado |
| história das Crônicas (não entra em pacote) | a aventura tem um capítulo por lição, sem prólogo, mapa, relíquias nem pergaminho |

As dicas de memória e as regras de forma do Gamida continuam aparecendo, sem a citação da seção do Kelley ou do Bergmann.

## Embutir uma gramática no Gamida

Só com autorização de quem tem os direitos. Antes de publicar, repita a comparação descrita em `direitos-autorais.md`.

1. Ponha as lições em `data/<nome>.json`, no mesmo formato de `chapters`.
2. Acrescente a entrada em `BUILT_IN`, em `js/modules/grammars.js`. A primeira de cada idioma é a padrão: **não mude a ordem**, porque as chaves de progresso de quem já usa o app são as dela.
3. Rode `node scripts/bump-version.js X.Y.Z` (inclui o arquivo no uso sem internet) e `npm run build:bundle` (para abrir direto do disco).

História própria nas Crônicas é opcional: fichas, falas, mapa e relíquias ficam em `scribe-campaign.js`, `scribe-lore.js` e `scribe-map.js`, e o campo `chronicles` do registro diz qual usar. Sem ele, vale a aventura genérica.
