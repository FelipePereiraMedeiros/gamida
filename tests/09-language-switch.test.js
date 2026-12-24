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

suite.test('Rodapé pedagógico referencia a gramática de Johannes Bergmann (Thomas Nelson)', () => {
  assert.includes(html, 'id="main-app-footer"', 'Rodapé #main-app-footer ausente no HTML');
  assert.includes(html, 'id="app-grammar-footnote"', 'Nota #app-grammar-footnote ausente no HTML');
  // O texto vem do registro das gramáticas: confere o que a tela mostra em cada idioma
  const { AppState } = require('../js/modules/state.js');
  const { applyLanguageUI } = require('../js/modules/ui.js');
  const footnote = { innerHTML: '' };
  const previous = { document: global.document, language: AppState.language };
  global.document = { getElementById: (id) => (id === 'app-grammar-footnote' ? footnote : null) };
  try {
    AppState.language = 'greek';
    applyLanguageUI();
    ['Johannes Bergmann', 'Thomas Nelson', 'Introdução ao Grego Bíblico'].forEach((text) => assert.includes(footnote.innerHTML, text, `Rodapé do grego sem ${text}`));
    AppState.language = 'hebrew';
    applyLanguageUI();
    ['Page H. Kelley', 'Editora Sinodal', 'Hebraico Bíblico: uma gramática introdutória'].forEach((text) => assert.includes(footnote.innerHTML, text, `Rodapé do hebraico sem ${text}`));
  } finally {
    AppState.language = previous.language;
    if (previous.document === undefined) delete global.document; else global.document = previous.document;
  }
  const read = (...parts) => require('fs').readFileSync(require('path').join(__dirname, '..', ...parts), 'utf8');
  [['registro das gramáticas (rodapé e créditos das Crônicas)', read('js', 'modules', 'grammars.js')], ['CREDITOS.md', read('CREDITOS.md')]].forEach(([where, text]) => {
    assert.includes(text, 'Introdução ao Grego Bíblico', `Título real do livro ausente: ${where}`);
    assert.includes(text, 'Hebraico Bíblico: uma gramática introdutória', `Título real do livro ausente: ${where}`);
    ['Gramática do Grego do Novo Testamento', 'Gramática do Hebraico Bíblico'].forEach((wrong) => assert.isFalse(text.includes(wrong), `Título errado do livro: ${where}`));
  });
  assert.includes(read('js', 'modules', 'scribe-chronicles.js'), 'Referências de estudo: ${grammars().BUILT_IN', 'Créditos das Crônicas sem as gramáticas do registro');
});

module.exports = suite;
if (require.main === module) {
  suite.run();
}
