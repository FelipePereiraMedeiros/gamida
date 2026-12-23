/*! Gamida — Copyright (c) 2026 Felipe Pereira Medeiros. Todos os direitos reservados. Software proprietário: uso, cópia, modificação e distribuição sujeitos ao arquivo LICENSE. */
/** Teclado: tecla presa responde uma vez só e Enter aciona o botão em foco */
const { openApp } = require("./lib");

const LESSON = { gamida_lastChap_hebrew: "kelley_03" };

/** Segura a tecla como o teclado faz: um toque e as repetições automáticas */
async function hold(page, key, times = 20) {
  for (let i = 0; i < times; i++) {
    await page.keyboard.down(key);
    await page.waitForTimeout(30);
  }
  await page.keyboard.up(key);
}

module.exports = [
  {
    name: "Segurar o Enter responde uma questão só: prática, Caminho do domínio e Morte Súbita",
    fn: async (env) => {
      const { page, context, errors } = await openApp(env, { storage: LESSON });
      await page.fill("#input-answer", await page.evaluate(() => AppState.currentQuestion.translations[0]));
      await page.focus("#input-answer");
      await hold(page, "Enter");
      env.assert.deepStrictEqual(await page.evaluate(() => [AppState.totalAnswered, AppState.correctCount, getErrorCards().length]), [1, 1, 0]);

      await page.evaluate(() => { switchTab("review"); openMasteryPath(); startMasteryPathChapter("kelley_03"); });
      await page.fill("#path-input", await page.evaluate(() => MasteryPathModule.getSession().queue[0].translations[0]));
      await page.focus("#path-input");
      await hold(page, "Enter");
      env.assert.deepStrictEqual(await page.evaluate(() => { const s = MasteryPathModule.getSession(); return [s.attempt, s.index, s.answered]; }), [1, 0, true]);

      await page.evaluate(() => { resetToDashboard(); switchTab("play"); startSurvival(); });
      await page.fill("#survival-input", await page.evaluate(() => SurvivalModule.getSurvCurrent().translations[0]));
      await page.focus("#survival-input");
      await hold(page, "Enter");
      env.assert.deepStrictEqual(await page.evaluate(() => [SurvivalModule.getSurvLives(), SurvivalModule.getSurvStreak()]), [3, 1]);
      env.assert.deepStrictEqual(errors, []);
      await context.close();
    },
  },
  {
    name: "Chuva de Pedras: segurar o número de uma alternativa errada custa uma vida, não todas",
    fn: async (env) => {
      const { page, context } = await openApp(env, { storage: LESSON });
      await page.evaluate(() => { switchTab("play"); openStoneRain(); stoneRainPlay(); });
      await page.waitForFunction(() => StoneRainModule.getState().target);
      const wrong = await page.evaluate(() => {
        const accepted = StoneRainModule.getState().target.translations;
        return [...document.querySelectorAll("#sr-answers .sr-answer")].findIndex((b) => !accepted.includes(b.lastChild.textContent)) + 1;
      });
      await hold(page, String(wrong), 10);
      env.assert.strictEqual(await page.evaluate(() => StoneRainModule.getState().lives), 4);
      await context.close();
    },
  },
  {
    name: "Frases: Enter em “Contar como acerto” conta o acerto em vez de pular a questão",
    fn: async (env) => {
      const { page, context } = await openApp(env, { storage: LESSON });
      await page.evaluate(() => setExerciseMode("sentences"));
      await page.fill("#input-sentence", "outra tradução possível aqui");
      await page.focus("#input-sentence");
      await page.keyboard.press("Enter");
      await page.focus("#btn-feedback-override");
      await page.keyboard.press("Enter");
      env.assert.deepStrictEqual(await page.evaluate(() => [AppState.currentQuestionIndex, AppState.correctCount, getErrorCards().length]), [0, 1, 0]);
      // Contado o acerto, Enter volta a avançar
      await page.keyboard.press("Enter");
      env.assert.strictEqual(await page.evaluate(() => AppState.currentQuestionIndex), 1);
      await context.close();
    },
  },
  {
    name: "Tabelas: dá para montar e conferir só com o teclado",
    fn: async (env) => {
      const { page, context, errors } = await openApp(env, { storage: { gamida_lastChap_hebrew: "kelley_07" } });
      await page.evaluate(() => switchTab("paradigms"));
      await page.selectOption("#paradigm-select", "0");
      const answers = await page.$$eval("#paradigm-board .drop-zone", (zones) => zones.map((z) => z.dataset.expected));
      env.assert.ok(answers.length > 3);
      for (let i = 0; i < answers.length; i++) {
        await page.evaluate((text) => [...document.querySelectorAll("#paradigm-deck .drag-chip")].find((c) => c.textContent === text).focus(), answers[i]);
        await page.keyboard.press("Enter");
        await page.evaluate((n) => document.querySelectorAll("#paradigm-board .drop-zone")[n].focus(), i);
        await page.keyboard.press(i % 2 ? "Enter" : " ");
      }
      await page.focus("#paradigm-action-container button");
      await page.keyboard.press("Enter");
      env.assert.match(await page.textContent("#paradigm-feedback"), /Perfeito/);
      env.assert.match(await page.getAttribute("#paradigm-board .drop-zone", "aria-label"), /^Espaço: Singular, Masculino$/);
      env.assert.deepStrictEqual(errors, []);
      await context.close();
    },
  },
];
