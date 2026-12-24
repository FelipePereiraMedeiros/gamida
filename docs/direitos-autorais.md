# Auditoria de direitos autorais do conteúdo

Objetivo: garantir que nenhuma **explicação ou definição** do Gamida reproduza o texto das gramáticas usadas como referência. As palavras e frases de exercício estão fora do escopo (combinado com o professor do Felipe em reunião).

## Auditoria de 10/12/2026 (v2.65.0)

**Como foi feita**
- Texto extraído dos dois livros com `pdftotext` (Kelley, *Hebraico Bíblico*; Bergmann, *Introdução ao Grego Bíblico*). Os PDFs ficam só em `referencias/`, fora do repositório.
- Comparados 40.720 trechos do Gamida: todos os textos de `data/*_chapters.json` (exceto palavras, frases, traduções e transliterações dos exercícios), os textos dos arquivos `js/` e as páginas `.html`.
- Critérios: qualquer sequência de **7 palavras iguais** ao livro, ou **60% ou mais** das sequências de 4 palavras presentes no livro. Os textos curtos do alfabeto e das notas de vocabulário foram comparados por igualdade exata.

**Limites**
- O hebraico do Kelley sai ilegível na extração (fonte antiga); só a parte em português do Kelley foi comparada. O conteúdo em hebraico do Gamida são palavras e frases de exercício, fora do escopo.
- A comparação acha cópia literal ou quase literal. Paráfrase muito próxima, com outras palavras, não é detectada.
- Isto é uma verificação técnica, não um parecer jurídico.

**Encontrado e corrigido**
- **Pronúncia do alfabeto grego** (24 letras, em `js/modules/alphabet.js` e na lição `bergmann_01`): a coluna "Som/Pronúncia" era a mesma do livro. Reescrita com exemplos próprios.
- **Instrução na análise de frases** (`js/modules/sentence-analysis.js`): repetia a instrução dos exercícios do livro. Reescrita.

**Encontrado e mantido como vocabulário** (sentidos de palavras, dentro do que o professor liberou; aguarda decisão final do Felipe)
- Sentidos das 17 preposições da lição 8 (`bergmann_08`, campo `notes`), no formato do livro ("c/ gen.: ...; c/ ac.: ...").
- Sentidos das conjunções nos quadros das lições 19 e 22, e o sentido de γίνομαι no quadro da lição 11.
- Títulos de 5 lições gregas iguais aos títulos dos capítulos do livro.

**Sem problema**
- Alfabeto hebraico, comentários das frases, análise palavra por palavra e dicas de memorização: redação própria (citam a seção do livro, o que é permitido).
- Os demais trechos apontados pela comparação eram termos técnicos, nomes de seção ("Aplicando o texto à vida") ou texto bíblico.

## Gramáticas importadas (v3.0.0)
O aluno ou o professor pode importar uma gramática em arquivo (`docs/gramaticas.md`). O Gamida não distribui esse conteúdo: ele fica no aparelho e no arquivo de perfil de quem o usa. A tela pede que se importe só conteúdo próprio ou autorizado, mostra a origem declarada no pacote (campo obrigatório `source`) e o rodapé a repete enquanto a gramática está em uso. Quem importa responde pelo direito de usar o conteúdo.

O exemplo de `docs/exemplo-gramatica.json` é redação própria do Gamida.

## Para as próximas auditorias
Ao acrescentar uma gramática ou definições novas, repetir a comparação com o livro correspondente antes de publicar.
