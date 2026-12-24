/*! Gamida — Copyright (c) 2026 Felipe Pereira Medeiros. Todos os direitos reservados. Software proprietário: uso, cópia, modificação e distribuição sujeitos ao arquivo LICENSE. */
/**
 * ==========================================================================
 * Módulo 1: Camada de Dados, DataLoader e Validação de Capítulos
 * ==========================================================================
 */

const { TestSuite, assert, loadSourceFiles, MockLocalStorage } = require('./test-utils');

const suite = new TestSuite('Módulo 1: Camada de Dados & Validação de Capítulos');
const { dataLoaderJs, hebrewData, greekData } = loadSourceFiles();

// Funções puras importadas diretamente do módulo de produção
const { getTerm, isValidChapter, hasUniqueChapterIds } = require('../js/modules/state.js');

// 1. Integridade do Arquivo hebrew_chapters.json
suite.test('Banco de dados de Hebraico (hebrew_chapters.json) possui formato válido', () => {
  assert.isArray(hebrewData, 'hebrew_chapters.json deve ser um Array');
  assert.isGreaterThan(hebrewData.length, 0, 'Deve conter ao menos 1 capítulo de hebraico');
  assert.isTrue(hasUniqueChapterIds(hebrewData), 'Capítulos de hebraico devem ter IDs únicos');
  assert.isTrue(hebrewData.every(isValidChapter), 'Todos os capítulos de hebraico devem ser válidos');
});

// 2. Integridade do Arquivo greek_chapters.json
suite.test('Banco de dados de Grego (greek_chapters.json) possui formato válido', () => {
  assert.isArray(greekData, 'greek_chapters.json deve ser um Array');
  assert.isGreaterThan(greekData.length, 0, 'Deve conter ao menos 1 capítulo de grego');
  assert.isTrue(hasUniqueChapterIds(greekData), 'Capítulos de grego devem ter IDs únicos');
  assert.isTrue(greekData.every(isValidChapter), 'Todos os capítulos de grego devem ser válidos');
});

// 3. Validação dos Itens e Traduções
suite.test('Todos os vocábulos e frases possuem termos e listas de traduções não-vazias', () => {
  const allHebrewItems = hebrewData.flatMap(c => [...(c.items || []), ...(c.sentences || [])]);
  const allGreekItems = greekData.flatMap(c => [...(c.items || []), ...(c.sentences || [])]);

  assert.isGreaterThan(allHebrewItems.length, 20, 'Hebraico deve conter volume robusto de termos');
  assert.isGreaterThan(allGreekItems.length, 20, 'Grego deve conter volume robusto de termos');

  allHebrewItems.forEach(item => {
    assert.isTrue(!!getTerm(item), `Item de hebraico sem termo: ${JSON.stringify(item)}`);
    assert.isGreaterThan(item.translations.length, 0, `Item de hebraico sem tradução: ${getTerm(item)}`);
  });

  allGreekItems.forEach(item => {
    assert.isTrue(!!getTerm(item), `Item de grego sem termo: ${JSON.stringify(item)}`);
    assert.isGreaterThan(item.translations.length, 0, `Item de grego sem tradução: ${getTerm(item)}`);
  });
});

// 3.1 Validação do Campo Favorite nas Frases
suite.test('Todas as frases do banco de dados possuem o campo booleano favorite', () => {
  const allHebrewSentences = hebrewData.flatMap(c => c.sentences || []);
  const allGreekSentences = greekData.flatMap(c => c.sentences || []);

  assert.isGreaterThan(allHebrewSentences.length, 0, 'Deve conter frases em hebraico');
  assert.isGreaterThan(allGreekSentences.length, 0, 'Deve conter frases em grego');

  allHebrewSentences.forEach(s => {
    assert.isTrue(typeof s.favorite === 'boolean', `Frase em hebraico deve possuir favorite booleano: ${getTerm(s)}`);
  });

  allGreekSentences.forEach(s => {
    assert.isTrue(typeof s.favorite === 'boolean', `Frase em grego deve possuir favorite booleano: ${getTerm(s)}`);
  });
});

// 4. Módulo DataLoader JS
suite.test('DataLoader implementa métodos fetchDefaultChapters e loadChapters', () => {
  const loader = require('../js/data-loader.js');
  assert.isFunction(loader.fetchDefaultChapters, 'Método fetchDefaultChapters ausente');
  assert.isFunction(loader.loadChapters, 'Método loadChapters ausente');
  assert.includes(dataLoaderJs, 'cache:', 'Objeto de cache do DataLoader ausente');
});

// 5. Tratamento de LocalStorage e Versão dos Dados
suite.test('DataLoader gerencia persistência e invalidação de versão no localStorage', () => {
  assert.includes(dataLoaderJs, 'localStorage.getItem', 'Leitura do localStorage ausente');
  assert.includes(dataLoaderJs, 'localStorage.setItem', 'Escrita no localStorage ausente');
  assert.includes(dataLoaderJs, 'gamida_data_version_', 'Chave de versão de dados ausente');
});

// 6. Camada de Armazenamento Unificada (GamidaStorage / DataLoader.storage)
suite.test('DataLoader.storage fornece API assíncrona com fallback resiliente', async () => {
  const DataLoader = require('../js/data-loader.js');
  assert.isTrue(typeof DataLoader.storage.getItem === 'function', 'getItem deve ser função');
  assert.isTrue(typeof DataLoader.storage.setItem === 'function', 'setItem deve ser função');
  assert.isTrue(typeof DataLoader.storage.removeItem === 'function', 'removeItem deve ser função');

  const testKey = 'gamida_test_sprint2_key';
  const testVal = 'sprint2_value';
  await DataLoader.storage.setItem(testKey, testVal);
  const retrieved = await DataLoader.storage.getItem(testKey);
  assert.equal(retrieved, testVal, 'Valor salvo via storage deve ser recuperado com exatidão');
  await DataLoader.storage.removeItem(testKey);
  const afterRemove = await DataLoader.storage.getItem(testKey);
  assert.isTrue(afterRemove === null || afterRemove === undefined, 'Item removido deve retornar nulo');
});

// 7. Padrão Overlay na Migração de Capítulos (A1)
suite.test('DataLoader.loadChapters preserva capítulos customizados e editados (_userModified) após upgrade de versão', async () => {
  const DataLoader = require('../js/data-loader.js');
  const oldStorage = global.localStorage;
  const mockStorage = new MockLocalStorage();
  global.localStorage = mockStorage;

  try {
    const oldVersion = "0.9.0-old";
    const customChapter = {
      id: "cap_meu_estudo_personalizado",
      title: "Minha Lição Especial",
      items: [{ term: "דָּבָר", translations: ["palavra"] }],
      sentences: [],
      _custom: true,
    };

    const defaults = await DataLoader.fetchDefaultChapters("hebrew");
    const editedDefault = JSON.parse(JSON.stringify(defaults[0]));
    editedDefault.title = "Lição 1 - Modificada pelo Usuário";
    editedDefault._userModified = true;

    const storedChapters = [editedDefault, customChapter];
    mockStorage.setItem("gamida_hebrew_chapters", JSON.stringify(storedChapters));
    mockStorage.setItem("gamida_data_version_hebrew", oldVersion);

    DataLoader.clearCache("hebrew");
    const loaded = await DataLoader.loadChapters("hebrew");

    const loadedChap1 = loaded.find((c) => c.id === editedDefault.id);
    assert.isTrue(!!loadedChap1, "Capítulo 1 padrão deve existir");
    assert.equal(loadedChap1.title, "Lição 1 - Modificada pelo Usuário", "Título customizado pelo usuário deve ser preservado");
    assert.isTrue(loadedChap1._userModified === true, "Flag _userModified deve persistir");

    const loadedCustom = loaded.find((c) => c.id === "cap_meu_estudo_personalizado");
    assert.isTrue(!!loadedCustom, "Capítulo customizado do usuário deve ser preservado na migração");
    assert.equal(loadedCustom.title, "Minha Lição Especial", "Dados do capítulo customizado devem permanecer intactos");

    assert.isGreaterThan(loaded.length, defaults.length, "Total de capítulos deve conter defaults + customizados");
  } finally {
    if (oldStorage === undefined) delete global.localStorage; else global.localStorage = oldStorage;
  }
});

suite.test('O tipo do item nunca revela a tradução', () => {
  const { hebrewData, greekData, rootDir } = loadSourceFiles();
  const plain = (text) => String(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const wordsOf = (text) => plain(text).split(/[^\p{L}]+/u).filter(Boolean);
  const semanticType = /negaç|negativ|afirmaç|condicional|inferencial|temporal/i;

  [...hebrewData, ...greekData].forEach((chapter) => {
    chapter.items.forEach((item) => {
      const label = `${chapter.id}: ${item.hebrew || item.term}`;
      assert.isFalse(/c\/ (gen|dat|ac)|≈|["“]|\w'\s|\s'\w/.test(item.type), `Tipo com glosa em ${label}: ${item.type}`);
      assert.isFalse(semanticType.test(item.type), `Tipo com subclasse de sentido em ${label}: ${item.type}`);
      const typeWords = new Set(wordsOf(item.type));
      item.translations.forEach((translation) => {
        const words = wordsOf(translation);
        assert.isFalse(
          words.length > 0 && words.every((word) => typeWords.has(word)),
          `Tipo contém a tradução em ${label}: ${translation}`,
        );
      });
    });
  });

  const bundle = require('fs').readFileSync(require('path').join(rootDir, 'data', 'data-bundle.js'), 'utf8');
  assert.isFalse(bundle.includes('"type": "Preposição — '), 'data-bundle.js desatualizado');
});

suite.test('Capítulo preservado recebe a classificação nova sem perder o favorito', () => {
  const loader = require('../js/data-loader.js');
  const stored = { items: [{ term: 'ἀντί', type: 'Preposição — c/ gen.: em lugar de', favorite: true, translations: ['editada'] }] };
  const defaults = { items: [{ term: 'ἀντί', type: 'Preposição', notes: 'c/ gen.: em lugar de', translations: ['padrão'] }] };
  const [item] = loader.syncItemClassification(stored, defaults).items;
  assert.equal(item.type, 'Preposição');
  assert.equal(item.notes, 'c/ gen.: em lugar de');
  assert.isTrue(item.favorite);
  assert.equal(item.translations[0], 'editada');
});

suite.test('Capítulo preservado ganha as tabelas novas sem perder as próprias', () => {
  const loader = require('../js/data-loader.js');
  const stored = { items: [], paradigms: [{ title: 'Própria', rows: [['editada']] }] };
  const defaults = { items: [], paradigms: [{ title: 'Própria', rows: [['padrão']] }, { title: 'Nova', rows: [] }] };
  const { paradigms } = loader.syncItemClassification(stored, defaults);
  assert.equal(paradigms.length, 2);
  assert.equal(paradigms[0].rows[0][0], 'editada');
  assert.equal(paradigms[1].title, 'Nova');
});

suite.test('Capítulo preservado ganha as frases novas sem perder as próprias', () => {
  const loader = require('../js/data-loader.js');
  const stored = { items: [], sentences: [{ id: 's1', favorite: true }] };
  const defaults = { items: [], sentences: [{ id: 's1', favorite: false }, { id: 's2', favorite: false }] };
  const { sentences } = loader.syncItemClassification(stored, defaults);
  assert.equal(sentences.length, 2);
  assert.isTrue(sentences[0].favorite);
  assert.equal(sentences[1].id, 's2');
});

suite.test('Capítulo preservado ganha as palavras novas do vocabulário e os campos novos, sem perder as edições', () => {
  const loader = require('../js/data-loader.js');
  const stored = { items: [
    { hebrew: 'אָב', translations: ['pai (editado)'], type: 'Substantivo', favorite: true },
  ] };
  const defaults = { items: [
    { hebrew: 'אָב', transliteration: 'av', translations: ['pai'], type: 'Substantivo', refs: ['Gen.2.24'] },
    { hebrew: 'אָח', transliteration: 'aḥ', translations: ['irmão'], type: 'Substantivo', refs: ['Gen.4.9'] },
  ] };
  const { items } = loader.syncItemClassification(stored, defaults);
  assert.equal(items.length, 2, 'a palavra nova do vocabulário não entrou no capítulo preservado');
  assert.equal(items[0].translations[0], 'pai (editado)', 'a edição do usuário foi trocada');
  assert.isTrue(items[0].favorite);
  assert.deepEqual(items[0].refs, ['Gen.2.24'], 'o campo novo não foi preenchido');
  assert.equal(items[0].transliteration, 'av');
  assert.equal(items[1].hebrew, 'אָח');
  items[1].refs.push('x');
  assert.deepEqual(defaults.items[1].refs, ['Gen.4.9'], 'o padrão foi alterado por referência');
});

suite.test('Favoritas passam para o capítulo padrão atualizado', () => {
  const loader = require('../js/data-loader.js');
  const stored = { items: [{ term: 'λόγος', favorite: true }, { term: 'ἄνθρωπος' }], sentences: [{ id: 's1', favorite: true }] };
  const defaults = { items: [{ term: 'λόγος' }, { term: 'ἄνθρωπος' }, { term: 'θεός' }], sentences: [{ id: 's1' }, { id: 's2' }] };
  const chap = loader.carryFavorites(defaults, stored);
  assert.isTrue(chap.items[0].favorite === true);
  assert.isTrue(!chap.items[1].favorite && !chap.items[2].favorite);
  assert.isTrue(chap.sentences[0].favorite === true && !chap.sentences[1].favorite);
});

suite.test('Troca de apóstrofo no padrão não perde a favorita nem repete a palavra', () => {
  const loader = require('../js/data-loader.js');
  const old = { term: "διά (δι')", translations: ['minha tradução'], favorite: true };
  const current = { term: 'διά (δι\u1FBD)', translations: ['por'] };
  const carried = loader.carryFavorites({ items: [{ ...current }] }, { items: [{ ...old }] });
  assert.isTrue(carried.items[0].favorite === true, 'a favorita se perdeu');
  const { items } = loader.syncItemClassification({ items: [{ ...old }] }, { items: [{ ...current }] });
  assert.equal(items.length, 1, 'a palavra apareceu duas vezes no capítulo editado');
  assert.equal(items[0].term, current.term);
  assert.deepEqual(items[0].translations, ['minha tradução']);
});

suite.test('Termos do grego usam um apóstrofo só e o progresso os encontra', () => {
  const { canonicalTerm } = require('../js/modules/state.js');
  greekData.forEach((chap) => {
    [...(chap.items || []), ...(chap.sentences || [])].forEach((item) => {
      assert.equal(item.term, canonicalTerm(item.term), `${chap.id}: ${item.term}`);
    });
  });
});

suite.test('Nenhuma palavra repete a mesma tradução', () => {
  greekData.forEach((chap) => (chap.items || []).forEach((item) => {
    assert.equal(new Set(item.translations).size, item.translations.length, `${chap.id}: ${item.term}`);
  }));
});

suite.test('Favoritar uma palavra não congela o capítulo na versão antiga', () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'js', 'modules', 'ui.js'), 'utf8');
  const fn = src.slice(src.indexOf('function toggleItemFavorite'), src.indexOf('// Persiste no storage unificado', src.indexOf('function toggleItemFavorite')));
  assert.isFalse(fn.includes('_userModified = true'), 'toggleItemFavorite ainda marca o capítulo como editado');
});

suite.test('Lição de sistema temporária ("special") sai do aparelho quando deixa o padrão; capítulo do aluno fica', async () => {
  const loader = require('../js/data-loader.js');
  const defaults = [{ id: 'kelley_01', title: 'Lição I', items: [{ hebrew: 'א', translations: ['alef'], type: 'Consoante' }] }];
  const stored = [
    ...defaults,
    { id: 'prova_amanha', title: 'Prova de amanhã', special: 'exam', items: [{ hebrew: 'אִישׁ', translations: ['homem'], type: 'Substantivo' }] },
    { id: 'meu_capitulo', title: 'Meu capítulo', _custom: true, items: [{ hebrew: 'בַּיִת', translations: ['casa'], type: 'Substantivo' }] },
  ];
  const mem = {};
  const orig = { getItem: loader.storage.getItem, setItem: loader.storage.setItem, fetch: loader.fetchDefaultChapters, alpha: loader.hasAlphabetChapter };
  loader.storage.getItem = async (k) => (k === 'gamida_hebrew_chapters' ? JSON.stringify(stored) : k === 'gamida_data_version_hebrew' ? '0.0.1' : mem[k] || null);
  loader.storage.setItem = async (k, v) => { mem[k] = v; };
  loader.fetchDefaultChapters = async () => JSON.parse(JSON.stringify(defaults));
  loader.hasAlphabetChapter = () => true;
  try {
    const ids = (await loader.loadChapters('hebrew')).map((c) => c.id);
    assert.isFalse(ids.includes('prova_amanha'), 'a lição temporária ficou no aparelho');
    assert.isTrue(ids.includes('meu_capitulo'), 'o capítulo do aluno sumiu');
  } finally {
    loader.storage.getItem = orig.getItem;
    loader.storage.setItem = orig.setItem;
    loader.fetchDefaultChapters = orig.fetch;
    loader.hasAlphabetChapter = orig.alpha;
  }
});

suite.test('Apagar o alfabeto não leva junto os capítulos, as edições e as favoritas do aluno', async () => {
  const loader = require('../js/data-loader.js');
  const { hebrewData } = loadSourceFiles();
  const defaults = JSON.parse(JSON.stringify(hebrewData.slice(0, 3)));
  const [, edited, plain] = JSON.parse(JSON.stringify(defaults));
  edited._userModified = true;
  edited.items[0].translations = ['tradução do aluno'];
  plain.items[0].favorite = true;
  const stored = [edited, plain, { id: 'meu_capitulo', title: 'Meu capítulo', _userModified: true, items: [{ hebrew: 'בַּיִת', translations: ['casa'], type: 'Substantivo' }] }];
  const orig = { getItem: loader.storage.getItem, setItem: loader.storage.setItem, fetch: loader.fetchDefaultChapters };
  let saved = null;
  loader.storage.getItem = async (k) => (k === 'gamida_hebrew_chapters' ? JSON.stringify(stored) : k === 'gamida_data_version_hebrew' ? loader.VERSION : null);
  loader.storage.setItem = async (k, v) => { if (k === 'gamida_hebrew_chapters') saved = JSON.parse(v); };
  loader.fetchDefaultChapters = async () => JSON.parse(JSON.stringify(defaults));
  try {
    const chapters = await loader.loadChapters('hebrew');
    assert.deepEqual(chapters.map((c) => c.id), [...defaults.map((c) => c.id), 'meu_capitulo'], 'o alfabeto volta e o capítulo do aluno fica');
    assert.equal(chapters[1].items[0].translations[0], 'tradução do aluno', 'a edição do aluno se perdeu');
    assert.isTrue(chapters[2].items[0].favorite === true, 'a favorita se perdeu');
    assert.equal(saved.length, chapters.length, 'a cópia guardada ficou diferente da usada');
  } finally {
    loader.storage.getItem = orig.getItem;
    loader.storage.setItem = orig.setItem;
    loader.fetchDefaultChapters = orig.fetch;
  }
});

suite.test('Lição especial (modo à parte) fica sozinha: nunca entra numa seleção de várias lições', () => {
  const { getSelectedChapters, setSelectedChapters, toggleAllChapterSelection } = require('../js/modules/state.js');
  const chap = (id, extra = {}) => ({ id, title: id, items: [{ term: id, translations: ['x'] }], ...extra });
  const chapters = [chap('l1'), chap('l2'), chap('l3'), chap('licao_especial', { special: 'exam' })];
  const state = { chapters, currentChapter: chapters[0], isPracticeCumulative: true, isVocabCumulative: true };
  // "Todos": as lições comuns, e a atual não vira a lição especial
  setSelectedChapters(chapters.map((c) => c.id), state);
  assert.deepEqual(state.selectedChapterIds, ['l1', 'l2', 'l3']);
  assert.equal(state.currentChapter.id, 'l3');
  // Marcar todas e desmarcar continua alternando (a especial não conta como "faltando")
  toggleAllChapterSelection(state);
  assert.deepEqual(state.selectedChapterIds, ['l1']);
  // Especial aberta com "acumulativo": só ela
  const open = { chapters, currentChapter: chapters[3], isPracticeCumulative: true };
  assert.deepEqual(getSelectedChapters(open).map((c) => c.id), ['licao_especial']);
  // Sozinha, continua selecionável
  setSelectedChapters(['licao_especial'], state);
  assert.deepEqual(state.selectedChapterIds, ['licao_especial']);
});

module.exports = suite;
if (require.main === module) {
  suite.run();
}
