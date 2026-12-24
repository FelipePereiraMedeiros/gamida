/*! Gamida — Copyright (c) 2026 Felipe Pereira Medeiros. Todos os direitos reservados. Software proprietário: uso, cópia, modificação e distribuição sujeitos ao arquivo LICENSE. */
/**
 * Gramáticas: seletor, importação, ida e volta, migração de quem já usa o app,
 * arquivo de perfil com pacote, restauração de backup e favoritas por perfil.
 */
const fs = require("fs");
const path = require("path");
const { openApp, openScribe, playBattle, scribeSeed } = require("./lib");

const EXAMPLE = path.join(__dirname, "..", "..", "docs", "exemplo-gramatica.json");
const example = () => JSON.parse(fs.readFileSync(EXAMPLE, "utf8"));
const data = (language) => JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "data", `${language}_chapters.json`), "utf8"));
const asFile = (content, name = "gramatica.json") => ({ name, mimeType: "application/json", buffer: Buffer.from(typeof content === "string" ? content : JSON.stringify(content)) });

/** Importa pela tela, como o aluno faz, e devolve a mensagem mostrada */
async function importPack(page, content) {
  await page.evaluate(() => { switchTab("manage"); document.getElementById("grammar-status").textContent = ""; });
  await page.setInputFiles("#grammar-import", asFile(content));
  await page.waitForFunction(() => document.getElementById("grammar-status").textContent !== "");
  return page.textContent("#grammar-status");
}

const chooseGrammar = async (page, id) => {
  await page.selectOption("#grammar-select", id);
  await page.waitForFunction((g) => GamidaGrammars.active(AppState.language).id === g && !document.querySelector("#grammar-select[aria-busy]"), id);
};

/** Tudo o que é do aluno, menos o que muda sozinho ao abrir o app */
const profileKeys = (page) => page.evaluate(() => {
  const out = ProfilesModule.snapshot();
  Object.keys(out).filter((k) => k.includes("@") || /^gamida_grammar/.test(k)).forEach((k) => delete out[k]);
  return out;
});

const DAY = 24 * 60 * 60 * 1000;

module.exports = [
  {
    name: "Com uma gramática só, nada muda na tela; importada, ela aparece no seletor e a ida e volta devolve tudo",
    async fn({ browser, base, assert }) {
      const { context, page, errors } = await openApp({ browser, base }, {
        language: "greek",
        storage: {
          ...scribeSeed("greek", { done: { bergmann_02: true }, lvl: 5 }),
          gamida_lastChap_greek: "bergmann_04",
          gamida_selectedChaps_greek: JSON.stringify(["bergmann_03", "bergmann_04"]),
          gamida_chapterOrder_greek: "desc",
          gamida_mixChapters_greek: "0",
          gamida_greek_mastery: JSON.stringify({ "λόγος, -ου, ὁ": 3 }),
          gamida_greek_mastery_path: JSON.stringify({ completed: ["bergmann_02"] }),
          gamida_greek_stone_rain: JSON.stringify({ best: 50, chapterIds: ["bergmann_02"], onlyErrors: false, reverse: false }),
        },
      });
      assert.equal(await page.isVisible("#grammar-selector"), false, "seletor à mostra com uma gramática só");
      assert.match(await page.textContent("#app-grammar-footnote"), /Introdução ao Grego Bíblico.*Johannes Bergmann/);
      const before = await profileKeys(page);
      const chaptersBefore = await page.evaluate(() => JSON.stringify(AppState.chapters));

      assert.match(await importPack(page, example()), /Exemplo de gramática própria” importada/);
      assert.equal(await page.evaluate(() => GamidaGrammars.active("greek").id), "bergmann", "importar não troca a gramática sozinho");
      assert.deepEqual(await page.$$eval("#grammar-select option", (os) => os.map((o) => o.textContent)), [
        "Introdução ao Grego Bíblico — Johannes Bergmann", "Exemplo de gramática própria — Equipe do Gamida"]);

      await chooseGrammar(page, "exemplo-grego");
      const now = await page.evaluate(() => ({
        ids: AppState.chapters.map((c) => c.id), tab: AppState.currentTab, order: AppState.chapterOrder,
        mastered: SRSModule.isItemMastered(AppState.chapters[0].items[0]),
        path: MasteryPathModule.loadCompleted("greek"), foot: document.getElementById("app-grammar-footnote").textContent,
      }));
      assert.deepEqual(now.ids, ["licao_1", "licao_2"]);
      assert.equal(now.tab, "practice");
      assert.equal(now.order, "asc", "a ordem das lições passou de uma gramática para a outra");
      assert.equal(now.mastered, true, "a palavra já dominada recomeçou do zero");
      assert.deepEqual(now.path, []);
      assert.match(now.foot, /importada neste aparelho.*Equipe do Gamida.*Origem do conteúdo/s);

      // Usa um pouco: lição, caminho e favorita
      await page.evaluate(() => { changeGlobalChapter("licao_2"); MasteryPathModule.saveCompleted("greek", ["licao_1"]); setPracticeChapterOrder("desc"); });
      await page.reload();
      await page.waitForFunction(() => window.AppState && AppState.chapters.length > 0);
      assert.equal(await page.evaluate(() => AppState.chapters[0].id + AppState.currentChapter.id), "licao_1licao_2", "a escolha não ficou guardada");

      await chooseGrammar(page, "bergmann");
      assert.deepEqual(await profileKeys(page), before, "a volta não devolveu o progresso como estava");
      assert.equal(await page.evaluate(() => JSON.stringify(AppState.chapters)), chaptersBefore, "os capítulos mudaram na ida e volta");
      assert.deepEqual(await page.evaluate(() => getSelectedChapters(AppState).map((c) => c.id)), ["bergmann_04", "bergmann_03"]);
      await chooseGrammar(page, "exemplo-grego");
      assert.deepEqual(await page.evaluate(() => [AppState.currentChapter.id, AppState.chapterOrder, MasteryPathModule.loadCompleted("greek")[0]]), ["licao_2", "desc", "licao_1"]);

      // O hebraico não tem outra: lá o seletor some
      await page.click("#app-language-switch");
      await page.waitForFunction(() => AppState.language === "hebrew");
      assert.equal(await page.isVisible("#grammar-selector"), false);
      await page.click("#app-language-switch");
      await page.waitForFunction(() => AppState.language === "greek");
      assert.equal(await page.inputValue("#grammar-select"), "exemplo-grego", "cada idioma guarda a sua");

      // Excluir em uso: volta à padrão
      await page.evaluate(() => switchTab("manage"));
      await page.click('[data-grammar-remove="exemplo-grego"]');
      await page.waitForFunction(() => /excluída/.test(document.getElementById("grammar-status").textContent));
      assert.equal(await page.evaluate(() => AppState.chapters[0].id), "bergmann_01");
      assert.equal(await page.isVisible("#grammar-selector"), false);
      assert.deepEqual(errors, []);
      await context.close();
    },
  },
  {
    name: "Gramática importada em todas as telas: Crônicas sem história explicam e funcionam até o guardião",
    async fn({ browser, base, assert }) {
      const { context, page, errors } = await openApp({ browser, base }, { language: "greek" });
      await importPack(page, example());
      await chooseGrammar(page, "exemplo-grego");
      // Frase sem análise no pacote: sem botão; com análise: com botão, e o autor é o do pacote
      await page.evaluate(() => { changeGlobalChapter("licao_2"); setExerciseMode("sentences"); });
      const seen = {};
      for (let i = 0; i < 2; i++) {
        const [term, visible] = await page.evaluate(() => [AppState.currentQuestion.term, !document.getElementById("btn-practice-analysis").classList.contains("hidden")]);
        seen[term] = visible;
        if (visible) {
          await page.click("#btn-practice-analysis");
          assert.match(await page.textContent("#sentence-analysis-modal"), /Equipe do Gamida/);
          assert.doesNotMatch(await page.textContent("#sentence-analysis-modal"), /Bergmann|Kelley/);
          await page.click("#btn-close-analysis-modal");
        }
        await page.evaluate(() => nextQuestion());
      }
      assert.deepEqual(seen, { "ὁ φίλος λέγει λόγον.": true, "ὁ ἄνθρωπος ἔχει οἶκον.": false });

      await page.evaluate(() => { localStorage.setItem("gamida_scribe_view", "map"); });
      await openScribe(page);
      await page.click('[data-class="mago"]');
      const text = await page.textContent("#sc-screen");
      assert.match(text, /não traz história para as Crônicas/);
      assert.doesNotMatch(text, /relíquia:/);
      assert.equal(await page.$("#sc-world"), null, "mapa sem lugares desenhado");
      assert.equal(await page.$(".sc-viewtoggle"), null, "chave Lista | Mapa sem mapa");
      await page.click('[data-chapter="1"]');
      await page.click("#sc-go");
      // O guardião pergunta gramática pelos marcos do pacote (a frase com análise está na lição que os ensina)
      let grammar = null;
      const end = await playBattle(page, { onStep: async () => {
        grammar = grammar || await page.evaluate(() => { const B = window.__scribeBattle(); const s = B && B.s && B.s.strikes.find((x) => x.grammar); return s ? s.grammar.kind : null; });
      } });
      assert.ok(["pessoa", "tempo", "caso"].includes(grammar), `golpe de gramática: ${grammar}`);
      assert.equal(end, "vitória");
      assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("gamida_greek@exemplo-grego_scribe")).done.licao_2), true);
      assert.equal(await page.$("#sc-ending"), null);
      for (const open of ["scribeShowBook()", "openMasteryPath()", "openMorphDrill()", "openStoneRain()", "openSimuladoConfig(); startSimulado()", "startSurvival()"]) {
        await page.evaluate((code) => { resetToDashboard(); const run = { b: () => { openScribeChronicles(); scribeShowBook(); }, p: openMasteryPath, d: openMorphDrill, s: openStoneRain, a: () => { openSimuladoConfig(); startSimulado(); }, v: startSurvival };
          run[{ "scribeShowBook()": "b", "openMasteryPath()": "p", "openMorphDrill()": "d", "openStoneRain()": "s", "startSurvival()": "v" }[code] || "a"](); }, open);
      }
      await page.evaluate(() => { resetToDashboard(); switchTab("paradigms"); });
      await page.selectOption("#paradigm-select", "0");
      assert.match(await page.textContent("#paradigm-board"), /Singular/);
      assert.deepEqual(errors, []);
      await context.close();
    },
  },
  {
    name: "Pacote só com palavras (sem alfabeto, frases, tabelas nem marcos) funciona no hebraico",
    async fn({ browser, base, assert }) {
      const { context, page, errors } = await openApp({ browser, base });
      const words = ["אָב", "אֵם", "בֵּן", "בַּת", "יָד", "לֵב"].map((hebrew, i) => ({ hebrew, translations: [["pai", "mãe", "filho", "filha", "mão", "coração"][i]] }));
      const pack = { format: "gamida-grammar", formatVersion: 1, id: "so-palavras", language: "hebrew", title: "Só palavras", author: "Professora", source: "Lista própria",
        chapters: [{ id: "a1", title: "Família", items: words }, { id: "a2", title: "Família de novo", items: words }] };
      await importPack(page, pack);
      await chooseGrammar(page, "so-palavras");
      assert.equal(await page.isVisible("#alphabet-game-panel"), false);
      assert.equal(await page.isVisible("#mode-sentences"), false, "modo Frases sem frases");
      for (const mode of ["typing", "choice", "favorites", "errors"]) await page.evaluate((m) => setExerciseMode(m), mode);
      await page.evaluate(() => { switchTab("vocab"); switchTab("play"); });
      await openScribe(page);
      await page.click('[data-class="cavaleiro"]');
      assert.match(await page.textContent("#sc-screen"), /não faz perguntas de gramática/);
      await page.click('[data-chapter="0"]');
      await page.click("#sc-go");
      assert.equal(await playBattle(page), "vitória");
      await page.evaluate(() => { resetToDashboard(); openSimuladoConfig(); startSimulado(); });
      await page.evaluate(() => { resetToDashboard(); switchTab("profile"); });
      assert.deepEqual(errors, []);
      await context.close();
    },
  },
  {
    name: "Pacote inválido explica o problema e não muda nada; pacote com HTML em todo texto não injeta nada",
    async fn({ browser, base, assert }) {
      const { context, page, errors } = await openApp({ browser, base }, { language: "greek", viewport: { width: 320, height: 640 } });
      const before = await profileKeys(page);
      assert.match(await importPack(page, "{ isto não é json"), /não é um JSON válido/);
      assert.match(await importPack(page, { chapters: [] }), /Falta "format"/);
      const broken = example();
      broken.chapters[1].items[0].translations = [];
      assert.match(await importPack(page, broken), /Lição 2 \(licao_2\), palavra 1: "translations"/);
      assert.match(await importPack(page, { ...example(), id: "bergmann" }), /do próprio Gamida/);
      assert.equal(await page.evaluate(() => GamidaGrammars.list("greek").length), 1);
      assert.deepEqual(await profileKeys(page), before);

      const PAYLOAD = `"'><img src=x data-xss=1>`;
      const poison = (v, key) => {
        if (typeof v === "string") return ["format", "language", "id", "type", "pessoa", "tempo", "caso"].includes(key) ? v : v + PAYLOAD;
        if (Array.isArray(v)) return v.map((x) => poison(x, key));
        if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, poison(x, k)]));
        return v;
      };
      const evil = poison(example(), "");
      evil[PAYLOAD] = "campo com nome malicioso";
     
      assert.match(await importPack(page, evil), /importada/);
      const screens = [];
      const check = async (label) => {
        const n = await page.evaluate(() => document.querySelectorAll("[data-xss]").length);
        const wide = await page.evaluate(() => document.documentElement.scrollWidth);
        if (n) screens.push(`${label}: ${n} injetados`);
        if (wide > 322) screens.push(`${label}: rolagem lateral (${wide}px)`);
      };
      await check("lista de gramáticas");
      await page.click("#mobile-menu-toggle-btn");
      await chooseGrammar(page, "exemplo-grego");
      await page.evaluate(() => toggleMobileMenu(true));
      await check("seletor");
      await page.evaluate(() => { toggleMobileMenu(false); changeGlobalChapter("licao_2"); setExerciseMode("sentences"); });
      await check("prática");
      await page.evaluate(() => { openSentenceAnalysisModal(AppState.chapters[1].sentences[0]); setActiveMorph(); function setActiveMorph() { SentenceAnalysisModule.setActiveMorphemeIndex(1, true); } });
      await check("análise");
      await page.evaluate(() => { closeSentenceAnalysisModal(); switchTab("vocab"); });
      await check("dicionário");
      await page.evaluate(() => { switchTab("play"); localStorage.setItem("gamida_greek@exemplo-grego_scribe", JSON.stringify({ cls: "mago", seenIntro: true })); openScribeChronicles(); });
      await check("crônicas");
      await page.click('[data-chapter="0"]');
      await check("pergaminho");
      await page.evaluate(() => { resetToDashboard(); switchTab("profile"); });
      await check("perfil");
      assert.deepEqual(screens, []);
      assert.deepEqual(errors, []);
      await context.close();
    },
  },
  {
    name: "Quem vem da 2.65.0 ou da 2.68.0 não perde nada: progresso, edições, seleção e favoritas dos dois perfis",
    async fn({ browser, base, assert }) {
      for (const version of ["2.65.0", "2.68.0"]) {
        const stored = { hebrew: data("hebrew"), greek: data("greek") };
        const edited = stored.hebrew.find((c) => c.id === "kelley_05");
        edited._userModified = true;
        edited.items[0].translations = ["tradução do aluno"];
        stored.hebrew.push({ id: "meu_capitulo", title: "Meu capítulo", _userModified: true, items: [{ hebrew: "שָׁלוֹם", translations: ["paz"], type: "Substantivo" }] });
        stored.hebrew.find((c) => c.id === "kelley_03").items[1].favorite = true;
        stored.greek.find((c) => c.id === "bergmann_03").sentences[0].favorite = true;
        const favorite = stored.hebrew.find((c) => c.id === "kelley_03").items[1].hebrew;
        const favoriteSentence = stored.greek.find((c) => c.id === "bergmann_03").sentences[0].term;
        const progress = {
          gamida_hebrew_srs: JSON.stringify({ [favorite]: { interval: 12, ef: 2.6, nextReview: Date.now() + 5 * DAY, fails: 1, pendingError: false }, "אָב": { interval: 0, ef: 2.5, nextReview: 1, fails: 2, pendingError: true } }),
          gamida_hebrew_mastery: JSON.stringify({ [favorite]: 3 }),
          gamida_hebrew_survival_high: "21",
          gamida_hebrew_mastery_path: JSON.stringify({ completed: ["kelley_03", "kelley_05"] }),
          gamida_hebrew_stone_rain: JSON.stringify({ best: 140, chapterIds: ["kelley_03"], onlyErrors: true, reverse: false }),
          gamida_hebrew_scribe: JSON.stringify({ cls: "assassino", lvl: 9, xp: 3, done: { kelley_01: true, kelley_03: true }, relics: ["funda_davi"], seenIntro: true, story: { p1: true } }),
          gamida_lastChap_hebrew: "kelley_06",
          gamida_selectedChaps_hebrew: JSON.stringify(["kelley_03", "kelley_05", "kelley_06"]),
          gamida_chapterOrder_hebrew: "desc",
          gamida_mixChapters_hebrew: "1",
          gamida_greek_srs: JSON.stringify({ "λόγος, -ου, ὁ": { interval: 3, ef: 2.5, nextReview: 5, fails: 0 } }),
          gamida_morph_drill_prefs: JSON.stringify({ chapterIds: ["bergmann_05"], amount: 25, includeInvariable: false }),
          gamida_activity: JSON.stringify({ "2026-12-20": 40 }),
          gamida_daily_goal: "35",
        };
        const { context, page, errors } = await openApp({ browser, base }, {
          storage: {
            ...progress,
            gamida_hebrew_chapters: JSON.stringify(stored.hebrew), gamida_data_version_hebrew: version,
            gamida_greek_chapters: JSON.stringify(stored.greek), gamida_data_version_greek: version,
            gamida_profiles: JSON.stringify({ version: 1, active: "p_a", profiles: [{ id: "p_a", name: "Ana" }, { id: "p_b", name: "Beto" }] }),
            gamida_profile_store_p_b: JSON.stringify({ gamida_language: "greek", gamida_daily_goal: "12" }),
          },
        });
        const after = await profileKeys(page);
        Object.keys(progress).forEach((key) => assert.equal(after[key], progress[key], `${version}: ${key} mudou ao abrir a versão nova`));
        const view = await page.evaluate(() => ({
          selected: AppState.selectedChapterIds, order: AppState.chapterOrder, mix: AppState.mixChapters,
          edited: AppState.chapters.find((c) => c.id === "kelley_05").items[0].translations[0],
          own: AppState.chapters.some((c) => c.id === "meu_capitulo"),
          favorites: AppState.chapters.flatMap((c) => c.items || []).filter((i) => i.favorite).map((i) => i.hebrew),
          errors: getErrorCards().length, seal: document.getElementById("grammar-selector").classList.contains("hidden"),
          scribe: ScribeModule.loadProgress("hebrew").relics,
        }));
        assert.deepEqual(view, { selected: ["kelley_03", "kelley_05", "kelley_06"], order: "desc", mix: true, edited: "tradução do aluno", own: true,
          favorites: [favorite], errors: 1, seal: true, scribe: ["funda_davi"] }, version);

        // Ana tira a favorita; Beto continua com as dele, no idioma que nem tinha sido aberto
        await page.evaluate(() => toggleItemFavorite(AppState.chapters.flatMap((c) => c.items || []).find((i) => i.favorite)));
        await Promise.all([page.waitForNavigation(), page.evaluate(() => ProfilesModule.switchProfile("p_b"))]);
        await page.waitForFunction(() => window.AppState && AppState.chapters.length > 0);
        assert.deepEqual(await page.evaluate(() => [AppState.language, AppState.chapters.flatMap((c) => c.sentences || []).filter((s) => s.favorite).map((s) => s.term), JSON.parse(localStorage.getItem("gamida_hebrew_favorites"))]),
          ["greek", [favoriteSentence], [favorite]]);
        await Promise.all([page.waitForNavigation(), page.evaluate(() => ProfilesModule.switchProfile("p_a"))]);
        await page.waitForFunction(() => window.AppState && AppState.chapters.length > 0);
        assert.equal(await page.evaluate(() => AppState.chapters.flatMap((c) => c.items || []).filter((i) => i.favorite).length), 0);
        assert.deepEqual(errors, []);
        await context.close();
      }
    },
  },
  {
    name: "Baixar o perfil e carregar noutro aparelho leva a gramática, o progresso e as favoritas",
    async fn({ browser, base, assert }) {
      const one = await openApp({ browser, base }, { language: "greek" });
      await importPack(one.page, example());
      await chooseGrammar(one.page, "exemplo-grego");
      await one.page.evaluate(() => { toggleItemFavorite(AppState.chapters[0].items[1]); MasteryPathModule.saveCompleted("greek", ["licao_1"]); recordMasteryHit(AppState.chapters[0].items[0]); switchTab("profile"); });
      const [download] = await Promise.all([one.page.waitForEvent("download"), one.page.click("#profile-export")]);
      const file = fs.readFileSync(await download.path(), "utf8");
      assert.deepEqual(one.errors, []);
      await one.context.close();

      const two = await openApp({ browser, base }, { language: "hebrew" });
      await two.page.evaluate(() => switchTab("profile"));
      // Pacote adulterado dentro do arquivo de perfil: recusado, com explicação
      const bad = JSON.parse(file);
      bad.grammars[0].chapters[0].id = "constructor";
      await two.page.setInputFiles("#profile-import", asFile(bad));
      await two.page.waitForFunction(() => /gramática do arquivo de perfil/.test(document.getElementById("profile-file-status").textContent));
      assert.equal(await two.page.evaluate(() => GamidaGrammars.list("greek").length), 1);
      await Promise.all([two.page.waitForNavigation(), two.page.setInputFiles("#profile-import", asFile(file))]);
      await two.page.waitForFunction(() => window.AppState && AppState.chapters.length > 0);
      assert.deepEqual(await two.page.evaluate(() => [AppState.language, AppState.chapters.map((c) => c.id).join(), AppState.chapters[0].items[1].favorite,
        MasteryPathModule.loadCompleted("greek")[0], AppState.mastery["λόγος, -ου, ὁ"], document.getElementById("grammar-select").value]),
      ["greek", "licao_1,licao_2", true, "licao_1", 1, "exemplo-grego"]);
      assert.deepEqual(two.errors, []);
      await two.context.close();
    },
  },
  {
    name: "Trocas seguidas de gramática com internet lenta: vale a última, e nada é gravado na chave errada",
    async fn({ browser, base, assert }) {
      const { context, page, errors } = await openApp({ browser, base }, { language: "greek" });
      await importPack(page, example());
      await chooseGrammar(page, "exemplo-grego");
      // O Bergmann ainda não está no aparelho e demora a chegar
      await page.evaluate(async () => { DataLoader.clearCache(); await DataLoader.storage.removeItem("gamida_greek_chapters"); });
      await context.route("**/greek_chapters.json*", async (route) => {
        await new Promise((resolve) => setTimeout(resolve, 900));
        await route.continue();
      });
      const lastBefore = await page.evaluate(() => localStorage.getItem("gamida_lastChap_greek"));
      await page.selectOption("#grammar-select", "bergmann");
      await page.waitForTimeout(100);
      assert.equal(await page.getAttribute("#grammar-select", "aria-busy"), "true");
      await page.evaluate(() => { recordSRSError("φίλος, -ου, ὁ"); changeGlobalChapter("licao_2"); });
      await page.evaluate(() => selectGrammar("exemplo-grego"));
      await page.waitForTimeout(1200);
      const state = () => page.evaluate(() => [GamidaGrammars.active("greek").id, AppState.chapters[0].id, document.getElementById("grammar-select").value]);
      assert.deepEqual(await state(), ["exemplo-grego", "licao_1", "exemplo-grego"]);
      assert.equal(await page.evaluate(() => localStorage.getItem("gamida_lastChap_greek")), lastBefore, "a lição de uma foi para a chave da outra");
      // Gramática e depois idioma, com a gramática ainda chegando
      await page.evaluate(async () => { DataLoader.clearCache(); await DataLoader.storage.removeItem("gamida_greek_chapters"); });
      await page.selectOption("#grammar-select", "bergmann");
      await page.click("#app-language-switch");
      await page.waitForTimeout(1300);
      assert.deepEqual(await page.evaluate(() => [AppState.language, AppState.chapters[0].id, GamidaGrammars.active("greek").id]), ["hebrew", "kelley_01", "exemplo-grego"]);
      assert.ok(await page.evaluate(() => /φίλος/.test(localStorage.getItem("gamida_greek_srs"))), "o erro registrado no meio da troca se perdeu");
      assert.deepEqual(errors, []);
      await context.close();
    },
  },
  {
    name: "Restaurar backup antigo: fica o mais recente de cada palavra; com capítulo ruim ou sem espaço, nada muda",
    async fn({ browser, base, assert }) {
      const now = Date.now();
      const { context, page, errors } = await openApp({ browser, base }, {
        storage: {
          gamida_lastChap_hebrew: "kelley_03",
          gamida_hebrew_srs: JSON.stringify({ "אָב": { interval: 30, ef: 2.7, fails: 0, nextReview: now + 29 * DAY }, "אֵם": { interval: 0, ef: 2.5, fails: 3, pendingError: true, nextReview: now - DAY } }),
          gamida_hebrew_mastery: JSON.stringify({ "אָב": 3 }),
        },
      });
      const backup = {
        version: "2.60.0", language: "hebrew", survivalHighScore: 12, masteryPath: ["kelley_03"], dailyGoal: 50,
        srs: { "אָב": { interval: 1, ef: 2.5, fails: 0, nextReview: now - 60 * DAY }, "אֵם": { interval: 15, ef: 2.5, fails: 1, pendingError: false, nextReview: now - 20 * DAY }, "בֵּן": { interval: 6, ef: 2.5, fails: 0, nextReview: now } },
        mastery: { "אֵם": 3, "בֵּן": 2 },
        chapters: [{ id: "do_backup", title: "Capítulo do backup", _userModified: true, items: [{ hebrew: "שָׁלוֹם", translations: ["paz"], type: "Substantivo", favorite: true }] }],
      };
      const restore = async (json) => {
        await page.evaluate(() => switchTab("manage"));
        await page.fill("#json-input", JSON.stringify(json));
        await page.click('[data-on-click="saveChapterFromJSON()"]');
        await page.waitForTimeout(250);
        return page.textContent("#json-status");
      };
      const before = await profileKeys(page);
      const lessons = await page.evaluate(() => AppState.chapters.length);
      const untouched = async (why) => {
        assert.deepEqual(await profileKeys(page), before, why);
        assert.equal(await page.evaluate(() => AppState.chapters.length), lessons, why);
        assert.equal(await page.evaluate(() => JSON.stringify(AppState.srs)), before.gamida_hebrew_srs, why);
      };
      assert.match(await restore({ ...backup, chapters: [...backup.chapters, { id: "ruim", title: "Ruim", items: [{ hebrew: "x" }] }] }), /Erro/);
      await untouched("o progresso entrou mesmo com o capítulo recusado");
      await page.evaluate(() => {
        window.__set = Storage.prototype.setItem;
        Storage.prototype.setItem = function (k, v) {
          if (k === "gamida_hebrew_mastery" && v.includes("בֵּן")) throw new DOMException("cheio", "QuotaExceededError");
          return window.__set.call(this, k, v);
        };
      });
      assert.match(await restore(backup), /Não há espaço.*Nada foi alterado/);
      await untouched("sobrou progresso pela metade depois de faltar espaço");
      await page.evaluate(() => { Storage.prototype.setItem = window.__set; });
      assert.match(await restore({ ...backup, grammar: "outra-gramatica" }), /não está neste aparelho/);
      await untouched("backup de outra gramática mexeu nesta");

      assert.match(await restore(backup), /1 capítulo\(s\) importado\(s\).*Caminho do domínio: \+1/);
      const after = await page.evaluate(() => ({ srs: AppState.srs, mastery: AppState.mastery, fav: JSON.parse(localStorage.getItem("gamida_hebrew_favorites")), high: AppState.survivalHighScore }));
      assert.equal(after.srs["אָב"].interval, 30, "a revisão recente foi trocada pela do backup");
      assert.equal(after.srs["אֵם"].pendingError, true, "o erro pendente se perdeu");
      assert.equal(after.srs["אֵם"].fails, 3);
      assert.equal(after.srs["בֵּן"].interval, 6);
      assert.deepEqual(after.mastery, { "אָב": 3, "בֵּן": 2 });
      assert.deepEqual(after.fav, ["שָׁלוֹם"]);
      assert.equal(after.high, 12);
      await page.reload();
      await page.waitForFunction(() => window.AppState && AppState.chapters.length > 0);
      assert.ok(await page.evaluate(() => AppState.chapters.some((c) => c.id === "do_backup") && AppState.srs["אָב"].interval === 30));
      assert.deepEqual(errors, []);
      await context.close();
    },
  },
  {
    name: "Backup de uma gramática importada volta noutro aparelho, e o seletor funciona pelo teclado",
    async fn({ browser, base, assert }) {
      const one = await openApp({ browser, base }, { language: "greek" });
      await importPack(one.page, example());
      await chooseGrammar(one.page, "exemplo-grego");
      await one.page.evaluate(() => { recordMasteryHit(AppState.chapters[0].items[0]); switchTab("manage"); });
      const [download] = await Promise.all([one.page.waitForEvent("download"), one.page.click('[data-on-click="exportChaptersJSON()"]')]);
      assert.equal(download.suggestedFilename(), "gamida_grego_exemplo-grego_capitulos.json");
      const backup = fs.readFileSync(await download.path(), "utf8");
      await one.context.close();

      const { context, page, errors } = await openApp({ browser, base }, { language: "greek" });
      const restore = async () => {
        await page.evaluate(() => switchTab("manage"));
        await page.fill("#json-input", backup);
        await page.click('[data-on-click="saveChapterFromJSON()"]');
        return page.textContent("#json-status");
      };
      assert.match(await restore(), /Use o botão “Importar gramática” com este mesmo arquivo/);
      assert.match(await importPack(page, backup), /importada/);
      assert.match(await restore(), /Escolha “Exemplo de gramática própria” no seletor/);
      // Pelo teclado: o rótulo está ligado ao campo, e a seta troca
      assert.equal(await page.evaluate(() => document.getElementById("grammar-select").labels[0].textContent), "Gramática");
      await page.focus("#grammar-select");
      await page.keyboard.press("ArrowDown");
      await page.waitForFunction(() => GamidaGrammars.active("greek").id === "exemplo-grego" && AppState.chapters[0].id === "licao_1");
      assert.match(await restore(), /Progresso importado/);
      assert.equal(await page.evaluate(() => AppState.mastery["λόγος, -ου, ὁ"]), 1);
      // O botão de importar recebe foco (o campo de arquivo não fica fora do alcance do Tab)
      await page.focus("#grammar-import");
      assert.equal(await page.evaluate(() => document.activeElement.id), "grammar-import");
      assert.deepEqual(errors, []);
      await context.close();
    },
  },
  {
    name: "רָעָה com as lições VIII e XX juntas: “mal” e “pastorear” são aceitos; com uma só, o sentido dela",
    async fn({ browser, base, assert }) {
      const { context, page, errors } = await openApp({ browser, base });
      const answer = async (chapters, text) => page.evaluate(([ids, reply]) => {
        AppState.isPracticeCumulative = ids.length > 1;
        AppState.isVocabCumulative = ids.length > 1;
        setSelectedChapters(ids, AppState);
        setExerciseMode("typing");
        for (let i = 0; i < 400 && getTerm(AppState.currentQuestion) !== "רָעָה"; i++) nextQuestion();
        document.getElementById("input-answer").value = reply;
        submitAnswer();
        return document.getElementById("feedback-title").textContent;
      }, [chapters, text]);
      for (const text of ["mal", "pastorear"]) assert.doesNotMatch(await answer(["kelley_08", "kelley_20"], text), /Incorreto/, text);
      assert.match(await answer(["kelley_08"], "pastorear"), /Incorreto/);
      assert.match(await answer(["kelley_20"], "mal"), /Incorreto/);
      await page.evaluate(() => { AppState.isVocabCumulative = true; AppState.isPracticeCumulative = true; setSelectedChapters(["kelley_08", "kelley_20"], AppState); switchTab("vocab"); setVocabCategory("verbo"); });
      const row = await page.evaluate(() => [...document.querySelectorAll("#vocab-table-body tr")].map((tr) => tr.textContent).find((t) => t.includes("רָעָה")));
      assert.match(row, /mal/);
      assert.match(row, /pastorear/);
      assert.deepEqual(errors, []);
      await context.close();
    },
  },
];
