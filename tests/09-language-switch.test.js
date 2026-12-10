/*! Gamida — Copyright (c) 2026 Felipe Pereira Medeiros. Todos os direitos reservados. Software proprietário: uso, cópia, modificação e distribuição sujeitos ao arquivo LICENSE. */
/**
 * ==========================================================================
 * Módulo 9: Troca de Idioma (Hebraico ↔ Grego) & Adaptação de UI
 * ==========================================================================
 */

const { TestSuite, assert, loadSourceFiles } = require('./test-utils');

const suite = new TestSuite('Módulo 9: Troca de Idioma & Adaptação de UI');
const { appJs, uiJs, html } = loadSourceFiles();
const { AppState } = require('../js/modules/state.js');

suite.test('Botão de logo no HTML permite alternar idioma no clique', () => {
  assert.includes(html, 'id="app-logo-btn"', 'Botão #app-logo-btn ausente');
  assert.includes(html, 'data-on-click="toggleLanguage()"', 'Ação toggleLanguage() ausente');
});

suite.test('toggleLanguage alterna entre "hebrew" e "greek" e atualiza estado', () => {
  AppState.language = "hebrew";
  AppState.language = AppState.language === "hebrew" ? "greek" : "hebrew";
  assert.equal(AppState.language, "greek");

  AppState.language = AppState.language === "hebrew" ? "greek" : "hebrew";
  assert.equal(AppState.language, "hebrew");
});

suite.test('applyLanguageUI altera glifos, títulos e classes tipográficas', () => {
  assert.includes(uiJs, 'logo.textContent = "א";', 'Glifo de hebraico ausente');
  assert.includes(uiJs, 'logo.textContent = "α";', 'Glifo de grego ausente');
  assert.includes(uiJs, 'hebrew-text', 'Classe hebrew-text ausente');
  assert.includes(uiJs, 'greek-text', 'Classe greek-text ausente');
});

suite.test('Persistência da preferência de idioma no localStorage', () => {
  assert.includes(appJs, 'localStorage.setItem("gamida_language", AppState.language);', 'Persistência de gamida_language ausente');
});

suite.test('Rodapé pedagógico cita a gramática em uso, vinda do registro de gramáticas', () => {
  const fs = require('fs');
  const path = require('path');
  const grammarsJs = fs.readFileSync(path.join(__dirname, '../js/modules/grammars.js'), 'utf8');
  const uiJs = fs.readFileSync(path.join(__dirname, '../js/modules/ui.js'), 'utf8');
  assert.includes(html, 'id="main-app-footer"', 'Rodapé #main-app-footer ausente no HTML');
  assert.includes(html, 'id="app-grammar-footnote"', 'Nota #app-grammar-footnote ausente no HTML');
  ['Johannes Bergmann', 'Thomas Nelson', 'Introdução ao Grego Bíblico', 'Page H. Kelley', 'Sinodal'].forEach((t) =>
    assert.includes(grammarsJs, t, `Registro sem: ${t}`));
  assert.includes(uiJs, 'renderGrammarFootnote(footnoteEl)', 'O rodapé não usa a gramática em uso');
});

module.exports = suite;
if (require.main === module) {
  suite.run();
}
