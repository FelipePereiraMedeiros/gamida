/*! Gamida — Copyright (c) 2026 Felipe Pereira Medeiros. Todos os direitos reservados. Software proprietário: uso, cópia, modificação e distribuição sujeitos ao arquivo LICENSE. */
/**
 * Armazenamento cheio de verdade (o localStorage do navegador é preenchido até a cota):
 * o progresso não se perde, o aviso fica na tela, o arquivo de perfil sai completo e a
 * gravação volta sozinha quando há espaço.
 */
const fs = require("fs");
const { openApp } = require("./lib");

const FILLER = "enchimento_do_teste";

/** Ocupa o localStorage inteiro, deixando menos de 16 caracteres livres */
const fill = (page) => page.evaluate((key) => {
  let text = "";
  for (let step = 1 << 22; step >= 8; step = Math.floor(step / 2)) {
    for (;;) {
      try {
        localStorage.setItem(key, text + "x".repeat(step));
        text += "x".repeat(step);
      } catch (_) {
        break;
      }
    }
  }
}, FILLER);
const free = (page) => page.evaluate((key) => localStorage.removeItem(key), FILLER);
const stored = (page, key) => page.evaluate((k) => localStorage.getItem(k), key);
const ready = (page) => page.waitForFunction(() => window.AppState && AppState.chapters && AppState.chapters.length > 0);

module.exports = [
  {
    name: "Cheio: a resposta fica na memória, o aviso leva ao arquivo de perfil e tudo é gravado quando volta a caber",
    async fn({ browser, base, assert }) {
      const { context, page, errors } = await openApp({ browser, base }, { viewport: { width: 320, height: 640 }, storage: { gamida_lastChap_hebrew: "kelley_03" } });
      assert.equal(await page.$("#gamida-unsaved"), null);
      await fill(page);
      const terms = await page.evaluate(() => AppState.currentChapter.items.slice(0, 3).map(getTerm));
      // Erra de verdade, pela tela
      await page.fill("#input-answer", "resposta errada de propósito");
      await page.click("#btn-submit-typing");
      await page.waitForSelector("#gamida-unsaved");
      assert.match(await page.textContent("#gamida-unsaved"), /não está sendo salvo.*baixe o arquivo de perfil/s);
      assert.equal(await page.getAttribute("#gamida-unsaved", "role"), "alert");
      await page.evaluate((list) => {
        recordSRSError(list[1]);
        recordMasteryHit(list[2]);
        toggleItemFavorite(AppState.currentChapter.items[0]);
        MasteryPathModule.saveCompleted("hebrew", ["kelley_03"]);
      }, terms);
      const wrong = await page.evaluate(() => Object.keys(AppState.srs).length);
      assert.ok(wrong >= 2);
      assert.doesNotMatch((await stored(page, "gamida_hebrew_srs")) || "", new RegExp(terms[1]), "o teste não encheu o armazenamento");

      // Ir ao outro idioma e voltar relê o progresso: o que não coube continua valendo
      await page.evaluate(() => toggleLanguage());
      await page.waitForFunction(() => AppState.language === "greek" && AppState.chapters[0].id === "bergmann_01");
      await page.evaluate(() => toggleLanguage());
      await page.waitForFunction(() => AppState.language === "hebrew" && AppState.chapters[0].id === "kelley_01");
      assert.equal(await page.evaluate(() => Object.keys(AppState.srs).length), wrong, "o progresso da memória se perdeu na troca de idioma");
      assert.equal(await page.evaluate((t) => AppState.mastery[t], terms[2]), 1);
      assert.ok(await page.$("#gamida-unsaved"), "o aviso sumiu sem ter gravado");

      // Recolhido vira uma linha e não cria rolagem lateral no celular
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth) <= 320);
      await page.click("#gamida-unsaved summary");
      assert.ok((await (await page.$("#gamida-unsaved")).boundingBox()).height < 60);
      await page.click("#gamida-unsaved summary");

      const [download] = await Promise.all([page.waitForEvent("download"), page.click('[data-unsaved="export"]')]);
      const file = JSON.parse(fs.readFileSync(await download.path(), "utf8"));
      assert.equal(Object.keys(JSON.parse(file.data.gamida_hebrew_srs)).length, wrong, "o arquivo saiu sem o que estava na memória");
      assert.ok(file.data.gamida_hebrew_favorites.includes(terms[0]));
      assert.match(file.data.gamida_hebrew_mastery_path, /kelley_03/);
      await page.click('[data-unsaved="retry"]');
      assert.match(await page.textContent(".unsaved-warning__status"), /Ainda não coube/);
      // Fechar ou recarregar pergunta antes
      const blocked = await page.evaluate(() => {
        const event = new Event("beforeunload", { cancelable: true });
        window.dispatchEvent(event);
        return event.defaultPrevented;
      });
      assert.equal(blocked, true, "a página fecha sem avisar");

      // Com espaço de novo, a próxima resposta grava tudo o que faltava
      await free(page);
      await page.evaluate((t) => recordSRSError(t), terms[1]);
      await page.waitForFunction(() => !document.getElementById("gamida-unsaved"));
      await page.reload();
      await ready(page);
      assert.equal(await page.evaluate(() => Object.keys(AppState.srs).length), wrong);
      assert.equal(await page.evaluate((t) => AppState.mastery[t], terms[2]), 1);
      assert.equal(await page.evaluate(() => AppState.chapters.find((c) => c.id === "kelley_03").items[0].favorite), true);
      assert.deepEqual(errors, []);
      await context.close();
    },
  },
  {
    name: "Cheio: trocar de perfil, criar perfil ou carregar arquivo explica e não muda nada",
    async fn({ browser, base, assert }) {
      const { context, page, errors } = await openApp({ browser, base }, {
        storage: {
          gamida_hebrew_srs: JSON.stringify({ "אָב": { interval: 3, ef: 2.5, nextReview: 5, fails: 0 } }),
          gamida_profiles: JSON.stringify({ version: 1, active: "p_a", profiles: [{ id: "p_a", name: "Ana" }, { id: "p_b", name: "Beto" }] }),
          gamida_profile_store_p_b: JSON.stringify({ gamida_language: "greek", gamida_daily_goal: "12" }),
        },
      });
      const messages = [];
      page.on("dialog", (d) => messages.push(d.message()));
      await page.evaluate(() => switchTab("profile"));
      await fill(page);
      const keep = () => page.evaluate(() => [ProfilesModule.getActiveProfile().name, ProfilesModule.listProfiles().length, ProfilesModule.snapshot(), localStorage.getItem("gamida_profile_store_p_b"), localStorage.getItem("gamida_profile_store_p_a")]);
      const before = await keep();
      await page.click('[data-profile-switch="p_b"]');
      await page.fill("#profile-new-name", "Caio");
      await page.click("#profile-new-form button");
      assert.deepEqual(messages, ["trocar de", "criar um"].map((what) => `Não há espaço neste aparelho para ${what} perfil. Nada foi alterado.`));
      assert.deepEqual(await keep(), before);
      // Um arquivo maior que o espaço: antes, as chaves atuais eram apagadas e a gravação parava no meio
      const big = { format: "gamida-profile", formatVersion: 1, exportedAt: "2026-12-24", profile: { name: "Grande" }, data: { gamida_daily_goal: "50", gamida_hebrew_srs: JSON.stringify({ "אֵם": { interval: 1, notas: "x".repeat(200000) } }) } };
      await page.setInputFiles("#profile-import", { name: "p.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(big)) });
      await page.waitForFunction(() => document.getElementById("profile-file-status").textContent !== "");
      assert.match(await page.textContent("#profile-file-status"), /Não há espaço.*Nada foi alterado/);
      assert.deepEqual(await keep(), before);
      assert.deepEqual(errors, []);
      await context.close();
    },
  },
];
