/*! Gamida — Copyright (c) 2026 Felipe Pereira Medeiros. Todos os direitos reservados. Software proprietário: uso, cópia, modificação e distribuição sujeitos ao arquivo LICENSE. */
/**
 * Gramáticas de estudo: escolha no Perfil, avisos e progresso separado por gramática,
 * sem perder o progresso que o aluno já tinha.
 */
const { openApp } = require("./lib");

const SRS = JSON.stringify({ "λόγος": { interval: 1, ef: 2.5, due: 0, reps: 1 } });

/** Erros esperados quando o arquivo de uma gramática não existe (o próprio teste provoca) */
const expected = (e) => /(Falha|Erro) ao carregar capítulos|Failed to load resource|Fetch HTTP não disponível/.test(e);

module.exports = [
  {
    name: "Gramáticas: sem nada a avisar, o Perfil mostra Kelley e Bergmann escolhidos e o rodapé cita a gramática em uso",
    async fn({ browser, base, assert }) {
      const { context, page, errors } = await openApp({ browser, base }, { language: "hebrew", storage: { gamida_greek_srs: SRS } });
      assert.ok(!(await page.isVisible("#grammar-notice")), "aviso de gramática apareceu sem motivo");
      assert.ok((await page.textContent("#app-grammar-footnote")).includes("Page H. Kelley"), "rodapé sem o Kelley");
      await page.evaluate(() => switchTab("profile"));
      assert.ok(await page.isChecked('input[name="grammar-hebrew"][value="kelley"]'), "Kelley não está marcado");
      assert.ok(await page.isChecked('input[name="grammar-greek"][value="bergmann"]'), "Bergmann não está marcado");
      assert.ok((await page.textContent("#grammar-card")).includes("única gramática"), "falta explicar que só há uma opção");
      await page.evaluate(() => toggleLanguage("greek"));
      await page.waitForFunction(() => AppState.chapters[0] && AppState.chapters[0].id === "bergmann_01");
      assert.ok((await page.textContent("#app-grammar-footnote")).includes("Johannes Bergmann"), "rodapé sem o Bergmann");
      assert.ok(await page.evaluate(() => !!AppState.srs["λόγος"]), "o progresso que o aluno já tinha não foi lido");
      assert.deepEqual(errors, [], errors.join(" | "));
      await context.close();
    },
  },
  {
    name: "Gramáticas: escolha que deixou de existir mostra aviso, e o botão leva à escolha no Perfil",
    async fn({ browser, base, assert }) {
      const { context, page, errors } = await openApp({ browser, base }, { language: "hebrew", storage: { gamida_grammar_hebrew: "removida" } });
      await page.waitForSelector("#grammar-notice:not(.hidden)");
      const text = await page.textContent("#grammar-notice-text");
      assert.ok(text.includes("não está mais disponível") && text.includes("Kelley"), `aviso inesperado: ${text}`);
      assert.equal(await page.evaluate(() => AppState.chapters[0].id), "kelley_01", "não voltou para a gramática padrão");
      await page.click("#grammar-notice-action");
      assert.ok(await page.isVisible("#grammar-card"), "o botão não abriu a escolha de gramática");
      await page.evaluate(() => chooseGrammar("hebrew", "kelley"));
      assert.equal(await page.evaluate(() => localStorage.getItem("gamida_grammar_hebrew")), "kelley");
      assert.ok(!(await page.isVisible("#grammar-notice")), "o aviso não sumiu depois da escolha");
      assert.deepEqual(errors, [], errors.join(" | "));
      await context.close();
    },
  },
  {
    name: "Gramáticas: gramática nova sem lições avisa a falha, bloqueia as Crônicas e voltar não perde o progresso",
    async fn({ browser, base, assert }) {
      const { context, page, errors } = await openApp({ browser, base }, { language: "greek", storage: { gamida_greek_srs: SRS } });
      await page.evaluate(() => {
        GrammarModule.GRAMMARS.push({ id: "teste", language: "greek", short: "Teste", title: "Gramática de teste", author: "Ninguém",
          publisher: "—", dataFile: "nao-existe.json", features: {} });
      });
      // Com duas gramáticas e nenhuma escolhida, pede a escolha
      await page.evaluate(() => GrammarModule.renderGrammarNotice());
      assert.ok((await page.textContent("#grammar-notice-text")).includes("ainda não escolheu"), "não pediu a escolha");

      await page.evaluate(() => switchTab("profile"));
      await page.evaluate(() => GrammarModule.renderGrammarChoices());
      await page.check('input[name="grammar-greek"][value="teste"]');
      await page.waitForFunction(() => /Não foi possível carregar/.test(document.getElementById("grammar-notice-text").textContent));
      assert.equal(await page.evaluate(() => AppState.chapters.length), 0);
      assert.equal(await page.evaluate(() => localStorage.getItem("gamida_greek_teste_srs")), null);

      await page.evaluate(() => openScribeChronicles());
      assert.ok((await page.textContent("#grammar-notice-text")).includes("Crônicas do Escriba ainda não estão disponíveis"), "Crônicas não bloqueadas");
      assert.ok(!(await page.isVisible("#scribe-view")), "as Crônicas abriram numa gramática sem suporte");

      await page.check('input[name="grammar-greek"][value="bergmann"]');
      await page.waitForFunction(() => AppState.chapters[0] && AppState.chapters[0].id === "bergmann_01");
      assert.ok(!(await page.isVisible("#grammar-notice")), "o aviso não sumiu ao voltar para o Bergmann");
      assert.ok(await page.evaluate(() => !!AppState.srs["λόγος"]), "o progresso do Bergmann se perdeu na troca");
      assert.ok((await page.textContent("#grammar-choice-status")).includes("Bergmann"), "sem confirmação da troca");
      assert.deepEqual(errors.filter((e) => !expected(e)), [], errors.join(" | "));
      await context.close();
    },
  },
];
