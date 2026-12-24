# A mesma palavra com grafias diferentes (análise, nada implementado)

Hoje a palavra é o termo escrito igual: `λόγος, -ου, ὁ` (Bergmann no Gamida) e `λόγος` (numa gramática importada) são duas, e o progresso de uma não vale na outra. Esta página mede o problema e propõe um desenho. Decisão pendente do Felipe.

## O que os dados mostram (24/12/2026)

Medido no vocabulário do Gamida, sem as lições do alfabeto, e contra uma lista independente do Kelley feita por um colega (533 entradas), que faz o papel de "outra gramática".

| Regra de comparação | Grego: 394 termos | Hebraico: 538 termos | Lista do colega reconhecida |
|---|---|---|---|
| termo igual (hoje) | sem junção errada | sem junção errada | 474 de 533 |
| forma de dicionário (antes da vírgula, da barra e do parêntese), com acentos e vogais | nenhuma colisão | nenhuma colisão | 481 |
| sem acentos no grego, sem vogais no hebraico | 1 grupo colide; 3 se cair também o espírito | 31 grupos colidem | 485, das quais 60 com mais de uma candidata |

- **O ganho está no grego.** 198 dos 394 verbetes trazem mais que a forma de dicionário (genitivo, artigo, terminações); uma gramática que escreva só `λόγος` perde todos eles. No hebraico a comparação de hoje já resolve quase tudo: das 52 que ficam de fora, a maioria é raiz sem vogais (`[דבר]`), que não se compara com segurança.
- **Tirar acento ou vogal não compensa.** No grego junta τις com τίς e, sem o espírito, εἰς com εἷς e οὐ com οὗ. No hebraico junta עַם (povo) com עִם (com), דָּבָר (palavra) com דִּבֶּר (falar), מֶלֶךְ (rei) com מָלַךְ (reinar) e outros 28 grupos, para ganhar 4 palavras.
- **Homônimos de grafia idêntica já se confundem hoje**, e nenhuma regra de grafia os separa: הֵן ("eis" e "elas"), עָנָה ("responder" e "estar aflito"), רָעָה ("mal" e "pastorear"). Só o sentido distingue. Das 481 reconhecidas, 27 não têm palavra em comum nas traduções: 3 são esses homônimos e 24 são sinônimos ("sepultou" e "enterrar").

## Desenho proposto: sugerir e copiar, sem trocar chaves

1. As chaves gravadas continuam sendo o termo inteiro. Nenhuma migração.
2. Ao abrir pela primeira vez uma gramática importada, o Gamida procura, entre as palavras que o aluno já estudou no idioma, as de **mesma forma de dicionário, com acentos e vogais**.
3. Mostra a lista ("λόγος, -ου, ὁ → λόγος") e o aluno confirma. Vem marcada só a que é única dos dois lados **e** tem alguma tradução em comum; as outras aparecem desmarcadas, com os dois sentidos à vista.
4. O progresso é **copiado** para a grafia nova pela mesma união do backup (`SRSModule.copyRetention`, da 3.1.0, usada pelo editor quando uma palavra muda de grafia). A chave antiga fica como estava.

O que já existe: a cópia, a união e o painel de confirmação. Faltam a comparação (umas 30 linhas) e a pergunta ao abrir.

## Riscos

| Risco | Como o desenho trata |
|---|---|
| Juntar palavras diferentes e dar por sabida a que o aluno não viu | nada é automático; sem tradução em comum, vem desmarcada; copiar não apaga a origem |
| Depois da cópia, as duas grafias seguem separadas: errar numa não muda a outra | aceito nesta etapa; quem alterna muito entre gramáticas pode ver a palavra duas vezes na revisão |
| Lista longa demais para conferir (até 198 no grego) | as marcadas num resumo com um toque; só as duvidosas abertas |
| Gramática editada depois ganha palavras novas | a pergunta volta só para as novas |

**Alternativa descartada por ora:** um apelido permanente (as duas grafias lendo e gravando o mesmo registro). Evita a segunda limitação, mas muda toda leitura e gravação do progresso, une homônimos sem volta e exige que a 2.68 e a sincronização entendam o apelido. Só vale considerar se o uso mostrar alunos alternando entre gramáticas do mesmo idioma.
