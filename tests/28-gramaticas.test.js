/*! Gamida — Copyright (c) 2026 Felipe Pereira Medeiros. Todos os direitos reservados. Software proprietário: uso, cópia, modificação e distribuição sujeitos ao arquivo LICENSE. */
/**
 * ==========================================================================
 * Módulo 28: Gramáticas de estudo — registro, escolha, avisos e separação do
 * progresso por gramática, sem mexer nos dados que os alunos já têm
 * ==========================================================================
 */

const fs = require('fs');
const path = require('path');
const { TestSuite, assert, MockLocalStorage } = require('./test-utils');

const suite = new TestSuite('Módulo 28: Gramáticas de Estudo');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

const G = require('../js/modules/grammars.js');

/** Ambiente limpo: armazenamento vazio, idioma escolhido e registro original */
function fresh(language = 'hebrew') {
  global.localStorage = new MockLocalStorage();
  global.AppState = { language };
  global.GrammarModule = G;
  G.GRAMMARS.splice(0, G.GRAMMARS.length, ...ORIGINAL);
}
const ORIGINAL = G.GRAMMARS.map((g) => ({ ...g }));
const MACHEN = {
  id: 'machen', language: 'greek', short: 'Machen', title: 'New Testament Greek for Beginners', author: 'J. Gresham Machen',
  publisher: 'Macmillan (1923)', dataFile: 'greek_machen_chapters.json', features: {},
};

suite.test('Registro: Kelley no hebraico e Bergmann no grego, com o arquivo de lições de sempre', () => {
  fresh();
  const kelley = G.getGrammar('kelley');
  const bergmann = G.getGrammar('bergmann');
  assert.equal(kelley.language, 'hebrew');
  assert.equal(bergmann.language, 'greek');
  assert.equal(kelley.dataFile, 'hebrew_chapters.json');
  assert.equal(bergmann.dataFile, 'greek_chapters.json');
  G.GRAMMARS.forEach((g) => {
    assert.isTrue(fs.existsSync(path.join(root, 'data', g.dataFile)), `Arquivo de lições ausente: ${g.dataFile}`);
    ['id', 'language', 'short', 'title', 'author', 'publisher'].forEach((k) => assert.isTrue(!!g[k], `${g.id} sem ${k}`));
  });
  const ids = G.GRAMMARS.map((g) => g.id);
  assert.equal(new Set(ids).size, ids.length, 'Ids de gramática repetidos');
});

suite.test('Integridade: as gramáticas atuais usam as mesmas chaves de armazenamento de antes', () => {
  fresh('hebrew');
  assert.equal(G.dataScope('hebrew'), 'hebrew');
  assert.equal(G.dataScope('greek'), 'greek');
  assert.equal(global.gamidaScope('greek'), 'greek');
  assert.equal(G.noticeText('hebrew'), '', 'Com uma gramática só, nada a avisar');
});

suite.test('Gramática nova: chaves próprias, sem tocar no progresso da outra', () => {
  fresh('greek');
  G.GRAMMARS.push({ ...MACHEN });
  assert.equal(G.dataScope('greek'), 'greek', 'Sem escolha, continua a gramática original');
  assert.isTrue(G.setGrammar('greek', 'machen'));
  assert.equal(G.dataScope('greek'), 'greek_machen');
  assert.equal(G.dataScope('hebrew'), 'hebrew', 'A escolha do grego não muda o hebraico');
  assert.isTrue(G.setGrammar('greek', 'bergmann'));
  assert.equal(G.dataScope('greek'), 'greek');
});

suite.test('Escolha inválida é recusada: id desconhecido ou gramática de outro idioma', () => {
  fresh();
  assert.isTrue(!G.setGrammar('hebrew', 'bergmann'), 'Aceitou gramática de grego no hebraico');
  assert.isTrue(!G.setGrammar('hebrew', 'nao-existe'));
  assert.equal(localStorage.getItem('gamida_grammar_hebrew'), null);
});

suite.test('Aviso: mais de uma gramática e nenhuma escolhida → usa a primeira e pede a escolha', () => {
  fresh('greek');
  G.GRAMMARS.push({ ...MACHEN });
  const r = G.resolveGrammar('greek');
  assert.equal(r.notice, 'unselected');
  assert.equal(r.grammar.id, 'bergmann');
  assert.includes(G.noticeText('greek'), 'ainda não escolheu');
  assert.includes(G.noticeText('greek'), 'Perfil → Gramática de estudo');
  G.setGrammar('greek', 'machen');
  assert.equal(G.noticeText('greek'), '');
});

suite.test('Aviso: gramática escolhida deixou de existir → volta para a padrão e avisa', () => {
  fresh('greek');
  localStorage.setItem('gamida_grammar_greek', 'removida');
  const r = G.resolveGrammar('greek');
  assert.equal(r.notice, 'unavailable');
  assert.equal(r.grammar.id, 'bergmann');
  assert.equal(G.dataScope('greek'), 'greek', 'Não pode apontar para chaves de uma gramática inexistente');
  assert.includes(G.noticeText('greek'), 'não está mais disponível');
  assert.includes(G.noticeText('greek'), 'removida');
});

suite.test('Aviso: idioma sem nenhuma gramática', () => {
  fresh('greek');
  G.GRAMMARS.splice(0, G.GRAMMARS.length, ...ORIGINAL.filter((g) => g.language !== 'greek'));
  const r = G.resolveGrammar('greek');
  assert.equal(r.notice, 'none');
  assert.equal(r.grammar, null);
  assert.includes(G.noticeText('greek'), 'Ainda não há nenhuma gramática de Grego');
  assert.isTrue(!G.hasFeature('chronicles', 'greek'));
});

suite.test('Recursos por gramática: as Crônicas só nas gramáticas que as têm', () => {
  fresh('greek');
  assert.isTrue(G.hasFeature('chronicles', 'greek'));
  G.GRAMMARS.push({ ...MACHEN });
  G.setGrammar('greek', 'machen');
  assert.isTrue(!G.hasFeature('chronicles', 'greek'));
  assert.includes(read('js/modules/scribe-chronicles.js'), 'G.hasFeature("chronicles"');
});

suite.test('Lição de alfabeto reconhecida pelo registro', () => {
  fresh();
  assert.isTrue(G.isAlphabetChapterId('kelley_01'));
  assert.isTrue(G.isAlphabetChapterId('bergmann_01'));
  assert.isTrue(!G.isAlphabetChapterId('bergmann_02'));
});

suite.test('Carregador de dados: lições da gramática escolhida, com cache e chaves separados', async () => {
  fresh('greek');
  const DataLoader = require('../js/data-loader.js');
  DataLoader.clearCache();
  const greek = await DataLoader.fetchDefaultChapters('greek');
  assert.equal(greek[0].id, 'bergmann_01');
  assert.equal(DataLoader.scopeFor('greek'), 'greek');
  assert.isTrue(DataLoader.hasAlphabetChapter(greek, 'greek'));

  G.GRAMMARS.push({ ...MACHEN, dataFile: 'nao-existe.json' });
  G.setGrammar('greek', 'machen');
  assert.equal(DataLoader.scopeFor('greek'), 'greek_machen');
  assert.isTrue(DataLoader.hasAlphabetChapter([{ id: 'machen_01', items: [] }], 'greek'), 'Sem lição de alfabeto, nada a exigir');
  let failed = null;
  try { await DataLoader.fetchDefaultChapters('greek'); } catch (e) { failed = e; }
  assert.isTrue(!!failed, 'Arquivo ausente precisa dar erro (o app mostra o aviso de falha)');
  assert.includes(failed.message, 'machen');

  G.GRAMMARS.splice(0, G.GRAMMARS.length, ...ORIGINAL.filter((g) => g.language !== 'greek'));
  let none = null;
  try { await DataLoader.fetchDefaultChapters('greek'); } catch (e) { none = e; }
  assert.equal(none && none.code, 'NO_GRAMMAR');
  fresh();
  DataLoader.clearCache();
});

suite.test('Perfil: o progresso das gramáticas novas também conta e vai junto com o perfil', () => {
  const src = read('js/modules/profiles.js');
  const m = src.match(/const PROGRESS_KEY = (\/.+\/);/);
  const re = eval(m[1]);
  assert.isTrue(re.test('gamida_hebrew_srs'), 'Chave antiga deixou de contar');
  assert.isTrue(re.test('gamida_greek_srs'));
  assert.isTrue(re.test('gamida_greek_machen_srs'), 'Progresso de gramática nova não conta');
  assert.isTrue(re.test('gamida_greek_machen_scribe'));
  assert.isTrue(!re.test('gamida_grammar_greek'), 'A escolha de gramática é configuração, não progresso');
});

suite.test('Nenhuma chave de progresso ou de lições é montada só com o idioma', () => {
  const files = ['js/data-loader.js', 'js/modules/state.js', 'js/modules/srs.js', 'js/modules/survival.js', 'js/modules/stone-rain.js',
    'js/modules/scribe-rules.js', 'js/modules/mastery-path.js', 'js/modules/profiles.js', 'js/modules/ui.js', 'js/screens/manage.js'];
  files.forEach((f) => {
    const bad = read(f).match(/gamida_\w*\$\{(AppState\.language|state\.language|language)\}/g);
    assert.isTrue(!bad, `${f} ainda monta chave só com o idioma: ${bad}`);
  });
});

suite.test('Tela: aviso no topo, cartão de escolha no Perfil e script carregado antes do perfil', () => {
  const html = read('index.html');
  ['id="grammar-notice"', 'id="grammar-notice-text"', 'id="grammar-card"', 'id="grammar-choice-root"', 'data-on-click="openGrammarChoice()"'].forEach((s) => assert.includes(html, s));
  const order = (f) => html.indexOf(`src="js/${f}"`);
  assert.isTrue(order('modules/grammars.js') > 0, 'grammars.js não está na página');
  assert.isTrue(order('modules/grammars.js') < order('modules/profiles.js'), 'grammars.js precisa vir antes do perfil');
  assert.isTrue(order('modules/grammars.js') < order('data-loader.js'), 'grammars.js precisa vir antes do carregador');
  assert.isTrue(!/Johannes Bergmann<\/strong> da editora/.test(html), 'Rodapé fixo numa gramática');
});

module.exports = suite;
