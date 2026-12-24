/*! Gamida — Copyright (c) 2026 Felipe Pereira Medeiros. Todos os direitos reservados. Software proprietário: uso, cópia, modificação e distribuição sujeitos ao arquivo LICENSE. */
/**
 * Editor de gramática em formulário: criar, reordenar, editar, excluir, exportar,
 * abrir uma importada, rascunho que sobrevive à recarga e troca de grafia.
 */
const fs = require("fs");
const path = require("path");
const { openApp } = require("./lib");

const example = () => JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "docs", "exemplo-gramatica.json"), "utf8"));
const asFile = (content) => ({ name: "g.json", mimeType: "application/json", buffer: Buffer.from(typeof content === "string" ? content : JSON.stringify(content)) });
const ready = (page) => page.waitForFunction(() => window.AppState && AppState.chapters && AppState.chapters.length > 0);
const status = (page, id, re) => page.waitForFunction(([i, r]) => new RegExp(r).test(document.getElementById(i).textContent), [id, re]);
const draftSaved = (page) => page.waitForFunction(() => !grammarDraftTimer);

async function importPack(page, content) {
  await page.evaluate(() => { switchTab("manage"); showGrammarStatus(""); });
  await page.setInputFiles("#grammar-import", asFile(content));
  await status(page, "grammar-status", "importada");
}

async function addWord(page, term, translations, type) {
  await page.fill("#ge-new-term", term);
  await page.fill("#ge-new-translations", translations);
  if (type) await page.selectOption("#ge-new-type", type);
  await page.click('[data-form="new"] [type=submit]');
}

const terms = (page) => page.$$eval("#grammar-editor .ge-item bdi", (els) => els.map((el) => el.textContent));

async function saveGrammar(page) {
  await page.evaluate(() => showGrammarStatus(""));
  await page.click('[data-act="save"]');
}

module.exports = [
  {
    name: "Criar do zero em 320 px, com recarga no meio: nada se perde, exporta, salva e dá para estudar",
    async fn({ browser, base, assert }) {
      const { context, page, errors } = await openApp({ browser, base }, { viewport: { width: 320, height: 640 } });
      const fits = async (where) => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth) <= 320, `rolagem lateral: ${where}`);
      await page.evaluate(() => switchTab("manage"));
      await page.click("#grammar-create");
      await page.click('[data-act="save"]');
      assert.match(await page.textContent("#ge-problems"), /Faltam 4 acertos.*título.*autor.*origem.*lição/s);
      assert.equal(await page.evaluate(() => document.activeElement.id), "ge-problems");
      await fits("o que falta");
      await page.click('[data-act="fix"][data-index="2"]');
      assert.equal(await page.evaluate(() => document.activeElement.id), "ge-source", "o problema não leva ao campo");
      await page.fill("#ge-source", "Lista própria");
      await page.fill("#ge-title", "Família em hebraico");
      await page.fill("#ge-author", "Professora Ana");
      await page.fill("#ge-new-lesson", "Lição 1 - Família");
      await page.press("#ge-new-lesson", "Enter");
      await addWord(page, "אָב", "pai\nancestral", "Substantivo (m)");
      assert.equal(await page.evaluate(() => document.activeElement.id), "ge-new-term", "o foco não voltou para a próxima palavra");
      await addWord(page, "אֵם", "mãe", "Substantivo (f)");
      assert.match(await page.textContent("#grammar-editor-status"), /acrescentada. A lição tem 2 palavras/);
      assert.deepEqual(await page.$eval("#ge-new-term", (el) => [el.dir, el.lang]), ["rtl", "he"]);

      // Letra latina: explica ao lado do campo, e o erro some ao corrigir
      await addWord(page, "ben", "filho");
      assert.equal(await page.getAttribute("#ge-new-term", "aria-invalid"), "true");
      assert.match(await page.textContent("#ge-new-term-error"), /não há letras hebraicas/);
      await fits("erro no formulário");
      await page.fill("#ge-new-term", "בֵּן");
      assert.equal(await page.$("#ge-new-term-error"), null);

      // Recarrega com uma palavra pela metade
      await draftSaved(page);
      await page.reload();
      await ready(page);
      await page.evaluate(() => switchTab("manage"));
      await page.waitForSelector("#grammar-draft-notice:not(.hidden)");
      assert.match(await page.textContent("#grammar-draft-notice"), /Família em hebraico.*1 lição/s);
      await fits("aviso do rascunho");
      await page.click("#grammar-draft-notice .btn-secondary");
      await page.waitForSelector("#ge-new-term");
      assert.deepEqual(await terms(page), ["אָב", "אֵם"]);
      assert.deepEqual([await page.inputValue("#ge-new-term"), await page.inputValue("#ge-new-translations")], ["בֵּן", "filho"], "a palavra pela metade se perdeu");
      await page.click('[data-form="new"] [type=submit]');

      // Reordenar e excluir pelo teclado: o foco acompanha o item
      await page.focus('[data-act="up"][data-index="2"]');
      await page.keyboard.press("Enter");
      assert.deepEqual(await terms(page), ["אָב", "בֵּן", "אֵם"]);
      assert.equal(await page.evaluate(() => document.activeElement.getAttribute("aria-label")), "Subir בֵּן");
      assert.match(await page.textContent("#grammar-editor-status"), /agora é a 2ª de 3/);
      await page.keyboard.press("Enter");
      assert.deepEqual(await terms(page), ["בֵּן", "אָב", "אֵם"]);
      assert.equal(await page.evaluate(() => document.activeElement.getAttribute("aria-label")), "Descer בֵּן");
      await page.focus('[data-act="remove"][data-index="2"]');
      await page.keyboard.press("Enter");
      assert.deepEqual(await terms(page), ["בֵּן", "אָב"]);

      // Editar e uma frase
      await page.click('[data-act="edit"][data-index="1"]');
      await fits("editar");
      await page.fill("#ge-edit-translations", "pai");
      await page.click('[data-form="edit"] [type=submit]');
      await page.click('[data-kind="sentences"]');
      await page.fill("#ge-new-term", "אָב וּבֵן");
      await page.fill("#ge-new-translations", "pai e filho");
      await page.click('[data-form="new"] [type=submit]');
      await page.click('[data-act="close-lesson"]');

      const [download] = await Promise.all([page.waitForEvent("download"), page.click('[data-act="export"]')]);
      const file = JSON.parse(fs.readFileSync(await download.path(), "utf8"));
      assert.deepEqual(file.chapters[0].items, [{ hebrew: "בֵּן", translations: ["filho"], type: "Substantivo (f)" }, { hebrew: "אָב", translations: ["pai"], type: "Substantivo (m)" }]);
      assert.equal(file.chapters[0].sentences[0].type, "Frase");
      // Dois toques seguidos salvam uma gramática só
      await page.evaluate(() => { showGrammarStatus(""); const save = document.querySelector('[data-act="save"]'); save.click(); save.click(); });
      await status(page, "grammar-status", "salva neste aparelho");
      assert.equal(await page.evaluate(() => GamidaGrammars.list("hebrew").length), 2);
      await fits("lista de gramáticas");
      assert.equal(await page.isVisible("#grammar-draft-notice"), false, "o rascunho sobrou depois de salvo");
      assert.equal(await page.evaluate(() => GamidaGrammars.active("hebrew").id), "kelley", "salvar não troca a gramática sozinho");
      const saved = await page.evaluate(() => GamidaGrammars.list("hebrew")[1].id);
      assert.equal(saved, file.id, "o arquivo exportado e a gramática salva têm identificadores diferentes");
      await page.click(`[data-grammar-open="${saved}"]`);
      await page.waitForFunction((id) => GamidaGrammars.active("hebrew").id === id && AppState.currentTab === "practice", saved);
      assert.deepEqual(await page.evaluate(() => AppState.chapters[0].items.map(getTerm)), ["בֵּן", "אָב"]);
      assert.match(await page.textContent("#app-grammar-footnote"), /Família em hebraico.*Professora Ana/s);
      // O arquivo exportado entra noutro aparelho pela importação de sempre
      const other = await openApp({ browser, base });
      await importPack(other.page, file);
      assert.deepEqual([...errors, ...other.errors], []);
      await other.context.close();
      await context.close();
    },
  },
  {
    name: "Editar a importada em uso: a troca de grafia pergunta e leva o progresso; lição editada em JSON não some",
    async fn({ browser, base, assert }) {
      const { context, page, errors } = await openApp({ browser, base }, { language: "greek" });
      await importPack(page, example());
      await page.evaluate(() => selectGrammar("exemplo-grego"));
      await page.waitForFunction(() => GamidaGrammars.active("greek").id === "exemplo-grego" && AppState.chapters.length === 2);
      const [logos, philos] = ["λόγος, -ου, ὁ", "φίλος, -ου, ὁ"];
      await page.evaluate(async ([a, b]) => {
        recordMasteryHit({ term: a });
        recordSRSError(b);
        toggleItemFavorite(AppState.chapters[0].items[0]);
        // Lição mudada pelo editor em JSON
        document.getElementById("json-input").value = JSON.stringify({ ...AppState.chapters[0], items: [...AppState.chapters[0].items, { term: "νόμος, -ου, ὁ", translations: ["lei"] }] });
        await saveChapterFromJSON();
        switchTab("manage");
      }, [logos, philos]);
      await page.click('[data-grammar-edit="exemplo-grego"]');
      await page.waitForSelector("#ge-title");
      await page.click('[data-act="open"][data-index="0"]');
      assert.equal((await terms(page)).length, 5, "o editor não mostra a palavra acrescentada em JSON");
      for (const [index, term] of [[0, "λόγος"], [1, "φίλος"]]) {
        await page.click(`[data-act="edit"][data-index="${index}"]`);
        await page.fill("#ge-edit-term", term);
        await page.click('[data-form="edit"] [type=submit]');
      }
      await page.click('[data-act="close-lesson"]');
      await saveGrammar(page);
      await page.waitForSelector("#ge-renames");
      assert.match(await page.textContent("#ge-renames"), /2 palavras que você já estuda mudaram de grafia/);
      assert.equal(await page.evaluate(() => GrammarPacks.getContent("exemplo-grego").then((p) => p.chapters[0].items[0].term)), logos, "salvou antes de perguntar");
      await page.uncheck('[data-rename="1"]');
      await page.click('#ge-renames [data-act="save"]');
      await status(page, "grammar-status", "salva neste aparelho");
      const after = await page.evaluate(() => ({ mastery: AppState.mastery, srs: Object.keys(AppState.srs), fav: FavoritesModule.load("greek"), words: AppState.chapters[0].items.map(getTerm), star: AppState.chapters[0].items[0].favorite, tokens: AppState.chapters[1].sentences[0].tokens.length, tables: AppState.chapters[1].paradigms.length }));
      assert.deepEqual(after.mastery, { [logos]: 1, "λόγος": 1 });
      assert.deepEqual(after.srs, [philos], "a desmarcada devia começar do zero, sem apagar a antiga");
      assert.deepEqual(after.fav, [logos, "λόγος"]);
      assert.equal(after.star, true);
      assert.deepEqual(after.words, ["λόγος", "φίλος", "οἶκος, -ου, ὁ", "ἄνθρωπος, -ου, ὁ", "νόμος, -ου, ὁ"]);
      assert.deepEqual([after.tokens, after.tables], [4, 1], "a análise ou a tabela se perdeu na edição");

      // Excluir uma lição no formulário vale mesmo com capítulos guardados, e continua valendo ao reabrir
      await page.click('[data-grammar-edit="exemplo-grego"]');
      await page.click('[data-act="remove"][data-index="0"]');
      await saveGrammar(page);
      await status(page, "grammar-status", "salva neste aparelho");
      await page.reload();
      await ready(page);
      assert.deepEqual(await page.evaluate(() => AppState.chapters.map((c) => c.id)), ["licao_2"]);
      assert.equal(await page.evaluate((t) => AppState.mastery[t], logos), 1, "excluir a lição apagou o progresso da palavra");
      assert.deepEqual(errors, []);
      await context.close();
    },
  },
  {
    name: "Rascunho: começar outro pergunta; gramática trocada por fora avisa; sem espaço explica; HTML não injeta nada",
    async fn({ browser, base, assert }) {
      const { context, page, errors } = await openApp({ browser, base }, { language: "greek" });
      const PAYLOAD = `"'><img src=x data-xss=1>`;
      const evil = example();
      evil.title += PAYLOAD;
      evil.source += PAYLOAD;
      evil.chapters.forEach((c) => { c.title += PAYLOAD; [...c.items, ...(c.sentences || [])].forEach((i) => { i.term += PAYLOAD; i.translations = i.translations.map((t) => t + PAYLOAD); i.transliteration += PAYLOAD; }); });
      evil.chapters[0].items[0].type = PAYLOAD;
      await importPack(page, evil);
      const clean = async (where) => assert.equal(await page.evaluate(() => document.querySelectorAll("[data-xss]").length), 0, `HTML injetado: ${where}`);
      await page.click('[data-grammar-edit="exemplo-grego"]');
      await page.waitForSelector("#ge-title");
      await clean("início");
      await page.click('[data-act="open"][data-index="0"]');
      await page.click('[data-act="edit"][data-index="0"]');
      await clean("palavra");
      assert.equal(await page.inputValue("#ge-edit-type"), PAYLOAD, "a classe que o pacote trazia se perdeu no seletor");
      // Palavra editada e ainda não guardada: trocar para outra guarda a primeira
      await page.fill("#ge-edit-translations", "verbo");
      await page.click('[data-act="edit"][data-index="1"]');
      assert.match(await page.textContent("#grammar-editor .ge-item"), /verbo/);
      await page.click('[data-act="cancel-edit"]');
      await page.click('[data-act="close-lesson"]');
      await draftSaved(page);

      const answers = [];
      let accept = false;
      page.removeAllListeners("dialog");
      page.on("dialog", (d) => { answers.push(d.message()); if (accept) d.accept(); else d.dismiss(); });
      await page.evaluate(() => switchTab("manage"));
      await clean("aviso do rascunho");
      await page.click("#grammar-create");
      await page.waitForTimeout(100);
      assert.match(answers.pop(), /Começar outro apaga esse rascunho/);
      assert.equal(await page.isVisible("#tab-manage"), true, "abriu outro mesmo com a recusa");

      // Outra importação do mesmo pacote com o rascunho aberto
      await page.evaluate(async (pack) => { await GrammarPacks.install({ ...GrammarPacks.validate(pack).pack, importedAt: Date.now() }); await continueGrammarDraft(); }, { ...example(), author: "Outra pessoa" });
      await page.click('[data-act="save"]');
      await page.waitForTimeout(200);
      assert.match(answers.pop(), /mudou neste aparelho depois que este rascunho foi aberto/);
      assert.equal(await page.evaluate(() => GamidaGrammars.get("exemplo-grego").author), "Outra pessoa", "salvou por cima mesmo com a recusa");

      // Sem espaço para o rascunho nem para a gramática
      accept = true;
      await page.evaluate(() => {
        window.__set = DataLoader.storage.setItem;
        DataLoader.storage.setItem = async () => false;
      });
      await page.fill("#ge-author", "Autora");
      await status(page, "grammar-editor-status", "Não há espaço.*rascunho");
      await page.click('[data-act="save"]');
      await status(page, "grammar-editor-status", "guardar a gramática.*continua aberto");
      await page.evaluate(() => { DataLoader.storage.setItem = window.__set; });
      await page.evaluate(() => showGrammarStatus(""));
      await page.click('[data-act="save"]');
      await status(page, "grammar-status", "salva neste aparelho");
      assert.equal(await page.evaluate(() => GamidaGrammars.get("exemplo-grego").author), "Autora");
      assert.deepEqual(errors, []);
      await context.close();
    },
  },
];
