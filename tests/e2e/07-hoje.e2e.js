/*! Gamida — Copyright (c) 2026 Felipe Pereira Medeiros. Todos os direitos reservados. Software proprietário: uso, cópia, modificação e distribuição sujeitos ao arquivo LICENSE. */
/**
 * Painel "Hoje" e progresso unificado entre a prática e os jogos.
 */
const { openApp, scribeSeed, openScribe } = require("./lib");

module.exports = [
  {
    name: "Hoje: o próximo passo leva ao caminho e, com palavras vencidas, à revisão",
    async fn({ browser, base, assert }) {
      const { context, page, errors } = await openApp({ browser, base }, { language: "greek" });
      await page.waitForSelector("#today-go");
      assert.match(await page.textContent("#today-panel"), /Caminho do domínio/);
      await page.click("#today-go");
      assert.ok(await page.isVisible("#path-active"), "o botão não abriu o capítulo do caminho");
      await page.evaluate(() => {
        AppState.chapters[2].items.slice(0, 3).forEach((i) => recordSRSError(getTerm(i)));
        switchTab("practice");
      });
      assert.match(await page.textContent("#today-panel"), /Revisar 3 palavras vencidas/);
      await page.click("#today-go");
      assert.ok(await page.isVisible("#anki-active"), "o botão não abriu a revisão");
      await page.evaluate(() => switchTab("practice"));
      await page.click(".today__hide");
      assert.ok(await page.isHidden("#today-panel"), "ocultar hoje não escondeu o painel");
      assert.deepEqual(errors, [], errors.join(" | "));
      await context.close();
    },
  },
  {
    name: "Crônicas: acerto digitado soma ao domínio da palavra",
    async fn({ browser, base, assert }) {
      const { context, page, errors } = await openApp({ browser, base }, {
        language: "hebrew",
        storage: { ...scribeSeed("hebrew"), gamida_game_typing: "1", gamida_scribe_view: "list" },
      });
      await openScribe(page);
      await page.click('[data-chapter="2"]');
      await page.click("#sc-go");
      await page.waitForSelector("#sc-typed-input");
      const term = await page.evaluate(() => window.__scribeBattle().mon.term);
      const before = await page.evaluate((t) => AppState.mastery[SRSModule.getSRSKey(t)] || 0, term);
      const answer = await page.evaluate(() => window.__scribeBattle().mon.word.item.translations[0]);
      await page.fill("#sc-typed-input", answer);
      await page.keyboard.press("Enter");
      await page.waitForFunction(([t, b]) => (AppState.mastery[SRSModule.getSRSKey(t)] || 0) > b, [term, before], { timeout: 5000 });
      assert.deepEqual(errors, [], errors.join(" | "));
      await context.close();
    },
  },
  {
    name: "Celular: o painel Hoje começa recolhido numa linha, abre com um toque e lembra a escolha",
    async fn({ browser, base, assert }) {
      const { context, page, errors } = await openApp({ browser, base }, { language: "greek", viewport: { width: 390, height: 844 } });
      await page.waitForSelector("#today-toggle");
      const closedHeight = await page.evaluate(() => document.getElementById("today-panel").getBoundingClientRect().height);
      assert.ok(closedHeight < 70, `recolhido ainda ocupa ${closedHeight}px`);
      assert.ok(!(await page.isVisible("#today-go")), "recolhido mostrou o botão do passo");
      assert.match(await page.textContent(".today__peek"), /Caminho do domínio/);
      await page.click(".today__title");
      assert.ok(await page.isVisible("#today-go"), "o toque na barra não abriu o painel");
      assert.equal(await page.getAttribute("#today-toggle", "aria-expanded"), "true");
      await page.reload();
      await page.waitForSelector("#today-toggle");
      assert.ok(await page.isVisible("#today-go"), "o painel não lembrou que estava aberto");
      await page.click("#today-toggle");
      assert.ok(!(await page.isVisible("#today-go")), "não recolheu de novo");
      assert.deepEqual(errors, [], errors.join(" | "));
      await context.close();
    },
  },
  {
    name: "Computador: o painel Hoje fica sempre aberto, sem botão de recolher",
    async fn({ browser, base, assert }) {
      const { context, page, errors } = await openApp({ browser, base }, { language: "greek" });
      await page.waitForSelector("#today-go");
      assert.ok(await page.isVisible("#today-go"));
      assert.ok(!(await page.isVisible("#today-toggle")), "o botão de recolher apareceu no computador");
      assert.deepEqual(errors, [], errors.join(" | "));
      await context.close();
    },
  },
  {
    name: "Todos os modos alimentam a mesma conta: Morte Súbita soma domínio, Caminho do domínio manda o erro para a lista",
    fn: async (env) => {
      const { page, context, errors } = await openApp(env, { storage: { gamida_lastChap_hebrew: "kelley_03" } });
      await page.evaluate(() => { switchTab("play"); startSurvival(); });
      const term = await page.evaluate(() => getTerm(SurvivalModule.getSurvCurrent()));
      await page.fill("#survival-input", await page.evaluate(() => SurvivalModule.getSurvCurrent().translations[0]));
      await page.press("#survival-input", "Enter");
      env.assert.strictEqual(await page.evaluate((t) => AppState.mastery[SRSModule.getSRSKey(t)], term), 1);

      await page.evaluate(() => { switchTab("review"); openMasteryPath(); startMasteryPathChapter("kelley_03"); });
      const missed = await page.evaluate(() => getTerm(MasteryPathModule.getSession().queue[0]));
      await page.fill("#path-input", "resposta errada");
      await page.press("#path-input", "Enter");
      env.assert.deepStrictEqual(await page.evaluate(() => getErrorCards().map((c) => getTerm(c))), [missed]);

      // O aviso explica o jeito que de fato limpa a lista
      const hint = await page.evaluate(() => document.getElementById("review-due-card").textContent);
      env.assert.ok(/^1 palavra errada/.test(hint) && /Remover/.test(hint) && !/Lembrei/.test(hint), hint);
      env.assert.deepStrictEqual(errors, []);
      await context.close();
    },
  },
  {
    name: "Simulado: o relógio corre com a tela bloqueada e entrega a prova quando o tempo acaba",
    fn: async (env) => {
      const { page, context, errors } = await openApp(env, { storage: { gamida_lastChap_hebrew: "kelley_03" } });
      await page.evaluate(() => {
        // Tela bloqueada: o relógio do aparelho anda, mas o navegador não dispara o setInterval
        const realNow = Date.now.bind(Date);
        window.__skip = 0;
        Date.now = () => realNow() + window.__skip;
        const realInterval = window.setInterval.bind(window);
        window.setInterval = (fn, ms) => realInterval(fn, ms === 1000 ? 1e8 : ms);
        window.__unlock = (minutes) => {
          window.__skip += minutes * 60000;
          document.dispatchEvent(new Event("visibilitychange"));
        };
        switchTab("assessment"); openSimuladoConfig(); setSimConfig("time", 15); startSimulado();
      });
      await page.evaluate(() => window.__unlock(10));
      env.assert.ok(/^0(5:00|4:5\d)$/.test(await page.textContent("#assessment-timer")), await page.textContent("#assessment-timer"));
      await page.evaluate(() => window.__unlock(6));
      env.assert.ok(await page.isVisible("#assessment-results"), "o tempo acabou e a prova continuou aberta");
      env.assert.deepStrictEqual(errors, []);
      await context.close();
    },
  },
  {
    name: "Lista de erros: o terceiro dia de acerto escrito tira a palavra, na prática e no Caminho do domínio",
    fn: async (env) => {
      const { page, context, errors } = await openApp(env, { storage: { gamida_lastChap_hebrew: "kelley_03" } });
      const twoDays = () => page.evaluate(() => { Object.values(AppState.srs).forEach((r) => { r.errorHits = 2; r.errorHitDay = "2020-01-01"; }); });
      await page.evaluate(() => { recordSRSError(getTerm(AppState.currentQuestion)); });
      await twoDays();
      await page.evaluate(() => checkPracticeAnswer(AppState.currentQuestion.translations[0]));
      env.assert.strictEqual(await page.textContent("#feedback-title"), "Saiu da lista de erros!");
      env.assert.strictEqual(await page.evaluate(() => getErrorCards().length), 0);

      await page.evaluate(() => {
        switchTab("review"); openMasteryPath(); startMasteryPathChapter("kelley_03");
        recordSRSError(getTerm(MasteryPathModule.getSession().queue[0]));
      });
      await twoDays();
      await page.fill("#path-input", await page.evaluate(() => MasteryPathModule.getSession().queue[0].translations[0]));
      await page.press("#path-input", "Enter");
      env.assert.strictEqual(await page.evaluate(() => getErrorCards().length), 0);
      env.assert.deepStrictEqual(errors, []);
      await context.close();
    },
  },
];
