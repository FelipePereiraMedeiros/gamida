/*! Gamida — Copyright (c) 2026 Felipe Pereira Medeiros. Todos os direitos reservados. Software proprietário: uso, cópia, modificação e distribuição sujeitos ao arquivo LICENSE. */
/**
 * ==========================================================================
 * Módulo 26: gramáticas (registro, pacotes importados, chaves de progresso),
 * favoritas por perfil, união do backup e sentidos da mesma palavra
 * ==========================================================================
 */

const fs = require('fs');
const path = require('path');
const { TestSuite, assert, loadSourceFiles } = require('./test-utils');

const suite = new TestSuite('Módulo 26: Gramáticas e restauração');
const { hebrewData, greekData, rootDir } = loadSourceFiles();
const Grammars = require('../js/modules/grammars.js');
const Packs = require('../js/modules/grammar-packs.js');
const Favorites = require('../js/modules/favorites.js');
const Profiles = require('../js/modules/profiles.js');
const DataLoader = require('../js/data-loader.js');
const State = require('../js/modules/state.js');
const SRS = require('../js/modules/srs.js');
const Scribe = require('../js/modules/scribe-chronicles.js');
const Rules = require('../js/modules/scribe-rules.js');
const Lore = require('../js/modules/scribe-lore.js');
const ScribeMap = require('../js/modules/scribe-map.js');
const Path = require('../js/modules/mastery-path.js');
const Analysis = require('../js/modules/sentence-analysis.js');
const { getAssimilationTip } = require('../js/modules/assimilation.js');
const { evaluateAnswer } = require('../js/modules/evaluation.js');

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date(2026, 11, 24, 12).getTime();
const clone = (v) => JSON.parse(JSON.stringify(v));
const example = () => JSON.parse(fs.readFileSync(path.join(rootDir, 'docs', 'exemplo-gramatica.json'), 'utf8'));

function memoryStorage(initial = {}, { limit = Infinity } = {}) {
  const map = new Map(Object.entries(initial));
  return {
    get length() { return map.size; },
    key: (i) => Array.from(map.keys())[i] ?? null,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => {
      if (String(v).length > limit) throw Object.assign(new Error('cota'), { name: 'QuotaExceededError' });
      map.set(k, String(v));
    },
    removeItem: (k) => { map.delete(k); },
    dump: () => Object.fromEntries(map),
  };
}

/** Roda com um aparelho limpo (armazenamento em memória) e devolve tudo como estava no fim */
async function onDevice(initial, fn, options) {
  const st = memoryStorage(initial, options);
  const previous = { localStorage: global.localStorage, language: State.AppState.language, chapters: State.AppState.chapters };
  global.localStorage = st;
  DataLoader.storage._mem = {};
  DataLoader.clearCache();
  Profiles._setEnvironment({ storage: st, reload: () => {} });
  Grammars.reload();
  try {
    return await fn(st);
  } finally {
    // Pacotes de um teste não podem sobrar na memória do outro
    for (const g of Grammars.LANGUAGES.flatMap((l) => Grammars.list(l)).filter((x) => x.imported)) await Packs.remove(g.id).catch(() => {});
    if (previous.localStorage === undefined) delete global.localStorage; else global.localStorage = previous.localStorage;
    DataLoader.storage._mem = {};
    DataLoader.clearCache();
    Grammars.reload();
    State.AppState.language = previous.language;
    State.AppState.chapters = previous.chapters;
  }
}

const installExample = (fields = {}) => Packs.install({ ...Packs.validate({ ...example(), ...fields }).pack, importedAt: fields.importedAt || NOW });

/* ---------------- registro ---------------- */

suite.test('Registro: Kelley e Bergmann são as padrão e usam as chaves de sempre', () => {
  assert.equal(Grammars.active('hebrew').id, 'kelley');
  assert.equal(Grammars.active('greek').id, 'bergmann');
  assert.equal(Grammars.scope('hebrew'), 'hebrew');
  assert.equal(Grammars.scope('greek'), 'greek');
  Grammars.BUILT_IN.forEach((g) => {
    const data = JSON.parse(fs.readFileSync(path.join(rootDir, 'data', g.file), 'utf8'));
    const ids = new Set(data.map((c) => c.id));
    assert.equal(data.find((c) => c.id === g.alphabet.chapter).items.length, g.alphabet.letters, `${g.id}: alfabeto`);
    Object.entries(g.gates).forEach(([kind, id]) => assert.isTrue(ids.has(id), `${g.id}: ${kind} aponta para lição que não existe (${id})`));
    ['title', 'author', 'publisher', 'source', 'shortName'].forEach((field) => assert.isTrue(!!g[field], `${g.id} sem ${field}`));
  });
});

suite.test('Nenhum código fora do registro testa o prefixo do id nem escreve o nome do autor', () => {
  // Conteúdo que é da gramática por natureza: história, mapa e fichas das Crônicas e as dicas que citam a seção do livro
  const content = {
    'js/modules/grammars.js': /./,
    'js/modules/scribe-campaign.js': /^\s+(\{ id: "|(kelley|bergmann)_\d+: \{)|^const BOOKS = /,
    'js/modules/scribe-lore.js': /^\s+(kelley|bergmann)_\d+: \{|mestre (Kelley|Bergmann)|é Bergmann, o autor|^ \* Kelley guardava/,
    'js/modules/scribe-map.js': /^\s+(kelley|bergmann)_\d+: \[/,
    'js/modules/scribe-fx.js': /^\/\*\* O mestre/,
    'js/modules/scribe-chronicles.js': /^\s+"Integração ao Gamida: batalha ligada às lições de Kelley e Bergmann/,
    'js/modules/assimilation.js': /(Kelley|Bergmann) §|^ \* Page H\. Kelley/,
  };
  const found = [];
  const walk = (dir) => fs.readdirSync(path.join(rootDir, dir), { withFileTypes: true }).forEach((e) => {
    const file = `${dir}/${e.name}`;
    if (e.isDirectory()) return walk(file);
    return fs.readFileSync(path.join(rootDir, file), 'utf8').split('\n').forEach((line, i) => {
      if (/kelley|bergmann/i.test(line) && !(content[file] && content[file].test(line))) found.push(`${file}:${i + 1}: ${line.trim().slice(0, 80)}`);
    });
  });
  walk('js');
  assert.deepEqual(found, []);
  const html = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
  assert.isFalse(/kelley|bergmann/i.test(html), 'O nome do autor está escrito no index.html');
});

suite.test('Gramática embutida nova: basta o arquivo de dados e a entrada no registro', () => onDevice({}, async () => {
  const file = path.join('..', 'tests', 'e2e', '..', '26-tmp-licoes.json');
  const full = path.join(rootDir, 'tests', '26-tmp-licoes.json');
  fs.writeFileSync(full, JSON.stringify(Packs.validate(example()).pack.chapters.map((c) => ({ ...c, sentences: c.sentences.filter((s) => s.tokens) }))));
  Grammars.BUILT_IN.push({ id: 'nova', language: 'greek', title: 'Nova', author: 'Autora', file, alphabet: null, gates: {}, chronicles: null });
  try {
    assert.deepEqual(Grammars.list('greek').map((g) => g.id), ['bergmann', 'nova']);
    Grammars.select('nova');
    assert.equal(Grammars.scope('greek'), 'greek@nova');
    assert.deepEqual((await DataLoader.loadChapters('greek')).map((c) => c.id), ['licao_1', 'licao_2']);
    assert.isTrue(require('../scripts/build-sw.js').precacheList().includes(`data/${file}`), 'o arquivo de dados não entra no uso sem internet');
    Grammars.select('bergmann');
    assert.equal((await DataLoader.loadChapters('greek'))[0].id, 'bergmann_01');
  } finally {
    Grammars.BUILT_IN.pop();
    fs.unlinkSync(full);
  }
}));

/* ---------------- conferência do pacote ---------------- */

suite.test('O exemplo de docs/ é um pacote válido e vai inteiro para o app', () => {
  const { pack, problems, ignored } = Packs.validate(example());
  assert.deepEqual(problems, []);
  assert.deepEqual(ignored, []);
  assert.equal(pack.chapters.length, 2);
  assert.equal(pack.chapters[1].sentences[0].id, 'licao_2_f1', 'frase sem id recebe um');
  assert.equal(pack.chapters[1].sentences[0].type, 'Frase');
  assert.isTrue(pack.chapters.every(State.isValidChapter));
});

suite.test('Pacote inválido é recusado com o lugar do problema', () => {
  const broken = (change) => {
    const raw = example();
    change(raw);
    const { pack, problems } = Packs.validate(raw);
    assert.equal(pack, null, `aceitou: ${change}`);
    return problems.join(' ');
  };
  assert.includes(broken((p) => { delete p.format; }), '"format"');
  assert.includes(broken((p) => { p.formatVersion = 2; }), 'versão mais nova');
  assert.includes(broken((p) => { p.formatVersion = '1'; }), 'número 1');
  assert.includes(broken((p) => { p.language = 'latin'; }), '"language"');
  assert.includes(broken((p) => { p.id = 'kelley'; }), 'do próprio Gamida');
  assert.includes(broken((p) => { p.id = '../x'; }), '"id" aceita');
  assert.includes(broken((p) => { p.id = '__proto__'; }), '"id" aceita');
  assert.includes(broken((p) => { delete p.source; }), 'falta "source"');
  assert.includes(broken((p) => { p.title = 7; }), 'precisa ser um texto');
  assert.includes(broken((p) => { p.title = 'x'.repeat(500); }), 'passa de 160');
  assert.includes(broken((p) => { delete p.chapters; }), 'falta "chapters"');
  assert.includes(broken((p) => { p.chapters = {}; }), 'precisa ser uma lista');
  assert.includes(broken((p) => { p.chapters[0] = null; }), 'Lição 1');
  assert.includes(broken((p) => { p.chapters[1].id = 'licao_1'; }), 'se repete');
  assert.includes(broken((p) => { p.chapters[0].id = 'constructor'; }), '"id" aceita');
  assert.includes(broken((p) => { p.chapters[0].id = 'a"]<b>'; }), '"id" aceita');
  assert.includes(broken((p) => { p.chapters[0].items = []; }), 'não tem palavras');
  assert.includes(broken((p) => { p.chapters[0].items[2].translations = []; }), 'Lição 1 (licao_1), palavra 3');
  assert.includes(broken((p) => { p.chapters[0].items[2].translations = [{}]; }), 'palavra 3');
  assert.includes(broken((p) => { p.chapters[0].items[1].term = 'שָׁלוֹם'; }), 'letras gregas');
  assert.includes(broken((p) => { p.language = 'hebrew'; }), 'letras hebraicas');
  assert.includes(broken((p) => { p.chapters[0].items[0].notes = { a: 1 }; }), '"notes" precisa ser um texto');
  assert.includes(broken((p) => { p.chapters[1].sentences[0].tokens = 'x'; }), 'precisa ser uma lista');
  assert.includes(broken((p) => { delete p.chapters[1].sentences[0].tokens[1].text; }), 'palavra 2 da análise');
  assert.includes(broken((p) => { p.chapters[1].paradigms[0].rows[0] = [1, 2]; }), 'linha 1');
  assert.includes(broken((p) => { p.chapters[1].paradigms[0].type = 'html'; }), '"table" ou "diagram"');
  assert.includes(broken((p) => { p.alphabet = 'nenhuma'; }), 'não existe em "chapters"');
  assert.includes(broken((p) => { p.gates.tronco = 'licao_1'; }), 'não tem o ponto "tronco"');
  assert.includes(broken((p) => { p.gates.caso = 'licao_9'; }), 'id de uma lição');
  [null, [], 'texto', 3].forEach((raw) => assert.isTrue(Packs.validate(raw).problems.length === 1));
  // Muitos erros não viram uma parede de texto
  const many = broken((p) => { p.chapters = Array.from({ length: 100 }, () => ({})); });
  assert.isTrue(Packs.describe(Packs.validate({ ...example(), chapters: Array.from({ length: 100 }, () => ({})) }).problems).length < 700, many.length);
  assert.isTrue((() => { try { Packs.parse('{'); return ''; } catch (e) { return e.message; } })().includes('não é um JSON válido'));
  assert.isTrue((() => { try { Packs.parse(' '.repeat(Packs.MAX_BYTES + 1)); return ''; } catch (e) { return e.message; } })().includes('5 MB'));
});

suite.test('Campo desconhecido fica de fora e é avisado; marcas internas não passam', () => {
  const raw = example();
  raw.alfabeto = 'licao_1';
  Object.assign(raw.chapters[0], { special: 'exam', _userModified: true });
  raw.chapters[0].items[0].favorite = true;
  raw.chapters[0].items[0].onclick = 'alert(1)';
  const { pack, ignored } = Packs.validate(raw);
  assert.deepEqual(ignored.sort(), ['alfabeto', 'onclick', 'special']);
  assert.deepEqual(Object.keys(pack.chapters[0]).sort(), ['id', 'items', 'sentences', 'title']);
  assert.deepEqual(Object.keys(pack.chapters[0].items[0]).sort(), ['term', 'translations', 'transliteration', 'type']);
  // {"__proto__": ...} num JSON é uma chave comum: não pode chegar ao protótipo de nada
  const evil = JSON.parse(JSON.stringify(example()).replace('"items"', '"__proto__": {"special": "x"}, "items"'));
  assert.equal(Packs.validate(evil).pack.chapters[0].special, undefined);
  assert.equal({}.special, undefined);
});

/* ---------------- progresso por gramática ---------------- */

suite.test('Ida e volta entre gramáticas: cada uma com as suas lições, o seu caminho e a sua aventura; as palavras são do idioma', () => {
  const real = {
    gamida_language: 'greek',
    gamida_greek_srs: JSON.stringify({ 'λόγος, -ου, ὁ': { interval: 9, ef: 2.6, nextReview: NOW, fails: 1, pendingError: false } }),
    gamida_greek_mastery: JSON.stringify({ 'λόγος, -ου, ὁ': 3 }),
    gamida_greek_mastery_path: JSON.stringify({ completed: ['bergmann_02', 'bergmann_03'] }),
    gamida_greek_scribe: JSON.stringify({ cls: 'mago', lvl: 7, done: { bergmann_02: true }, seenIntro: true }),
    gamida_greek_stone_rain: JSON.stringify({ best: 88, chapterIds: ['bergmann_02'] }),
    gamida_lastChap_greek: 'bergmann_04',
    gamida_selectedChaps_greek: JSON.stringify(['bergmann_03', 'bergmann_04']),
    gamida_chapterOrder_greek: 'desc',
    gamida_mixChapters_greek: '1',
  };
  return onDevice(real, async (st) => {
    State.AppState.language = 'greek';
    await installExample();
    Grammars.select('exemplo-grego');
    const chapters = await DataLoader.loadChapters('greek');
    State.AppState.chapters = chapters;
    assert.deepEqual(Path.loadCompleted('greek'), [], 'o caminho da outra começa vazio');
    assert.equal(Scribe.loadProgress('greek').cls, null);
    Path.markCompleted('greek', chapters, 'licao_1');
    State.setSelectedChapters(['licao_2'], State.AppState);
    State.setChapterOrder('asc', State.AppState);
    State.setMixChapters(false, State.AppState);
    SRS.loadSRS();
    assert.isTrue(SRS.isItemMastered({ term: 'λόγος, -ου, ὁ' }), 'quem já sabe λόγος não recomeça');
    Grammars.select('bergmann');
    const now = st.dump();
    Object.keys(real).forEach((key) => assert.equal(now[key], real[key], `${key} mudou na ida e volta`));
    assert.deepEqual(Path.loadCompleted('greek'), ['bergmann_02', 'bergmann_03']);
    Grammars.select('exemplo-grego');
    assert.deepEqual(Path.loadCompleted('greek'), ['licao_1']);
    assert.equal(st.getItem('gamida_lastChap_greek@exemplo-grego'), 'licao_2');
  });
});

suite.test('A escolha é do perfil e o pacote é do aparelho', () => onDevice({}, async (st) => {
  await installExample();
  Grammars.select('exemplo-grego');
  const first = Profiles.getActiveProfile().id;
  Profiles.createProfile('Ana', { reload: false });
  Grammars.reload();
  assert.equal(Grammars.active('greek').id, 'bergmann', 'perfil novo começa na padrão');
  assert.equal(Grammars.list('greek').length, 2, 'e enxerga o material do aparelho');
  assert.deepEqual(Profiles.buildProfileFile().grammars, undefined, 'o arquivo da Ana não leva o que ela não usa');
  Profiles.switchProfile(first, { reload: false });
  Grammars.reload();
  assert.equal(Grammars.active('greek').id, 'exemplo-grego');
  assert.isFalse(Object.keys(Profiles.snapshot()).some((k) => /pack|_chapters$/.test(k)), 'conteúdo do pacote entre as chaves do perfil');
  assert.isTrue(st.getItem(Grammars.PACKS_KEY).includes('exemplo-grego'));
}));

suite.test('Edições do aluno ficam quando o pacote é trocado por uma versão nova; o que saiu do pacote sai', () => onDevice({}, async () => {
  State.AppState.language = 'greek';
  await installExample();
  Grammars.select('exemplo-grego');
  const chapters = await DataLoader.loadChapters('greek');
  chapters[0].items[0].translations = ['minha tradução'];
  chapters[0]._userModified = true;
  await DataLoader.saveChapters('greek', chapters);
  const next = example();
  next.chapters[0].items.push({ term: 'υἱός, -οῦ, ὁ', translations: ['filho'], type: 'Substantivo' });
  next.chapters[1] = { id: 'licao_3', title: 'Lição 3', items: [{ term: 'καί', translations: ['e'], type: 'Conjunção' }] };
  delete next.gates;
  await Packs.install({ ...Packs.validate(next).pack, importedAt: NOW + 1 });
  const updated = await DataLoader.loadChapters('greek');
  assert.deepEqual(updated.map((c) => c.id), ['licao_1', 'licao_3']);
  assert.deepEqual(updated[0].items[0].translations, ['minha tradução']);
  assert.equal(updated[0].items.length, 5, 'a palavra nova entrou no capítulo editado');
}));

suite.test('Excluir o pacote tira o conteúdo e mantém o que o aluno aprendeu', () => onDevice({ gamida_greek_srs: '{"λόγος":{"interval":3}}' }, async (st) => {
  await installExample();
  Grammars.select('exemplo-grego');
  await DataLoader.loadChapters('greek');
  Path.saveCompleted('greek', ['licao_1']);
  assert.isTrue(await Packs.remove('exemplo-grego'));
  assert.equal(Grammars.active('greek').id, 'bergmann');
  assert.isFalse(Object.keys(st.dump()).some((k) => /pack@|@.*_chapters$/.test(k)), 'sobrou conteúdo do pacote');
  assert.equal(st.getItem('gamida_greek_srs'), '{"λόγος":{"interval":3}}');
  assert.isFalse(await Packs.remove('bergmann'), 'embutida não se exclui');
  await installExample();
  Grammars.select('exemplo-grego');
  assert.deepEqual(Path.loadCompleted('greek'), ['licao_1'], 'importando de novo, o caminho volta');
}));

suite.test('Sem espaço no aparelho, a importação falha inteira', () => onDevice({}, async (st) => {
  const before = JSON.stringify(st.dump());
  let message = '';
  await installExample().catch((err) => { message = err.message; });
  assert.includes(message, 'espaço');
  assert.equal(JSON.stringify(st.dump()), before);
  assert.equal(Grammars.list('greek').length, 1);
}, { limit: 1000 }));

suite.test('Capítulos que não couberam não marcam a versão nova: a cópia velha não passa por atualizada', () => onDevice({ gamida_data_version_greek: '2.68.0' }, async (st) => {
  assert.equal(await DataLoader.saveChapters('greek', greekData), false);
  assert.equal(st.getItem('gamida_data_version_greek'), '2.68.0');
}, { limit: 4000 }));

suite.test('Progresso que não coube continua valendo na memória e é gravado na próxima vez que couber', () => {
  let full = true;
  return onDevice({ gamida_activity: '{"2026-12-20":4}' }, async (st) => {
    const Store = require('../js/modules/progress-store.js');
    const { setItem } = st;
    st.setItem = (k, v) => { if (full) throw new Error('cota'); setItem(k, v); };
    try {
      assert.equal(Store.setItem('gamida_greek_survival_high', 12), false);
      Path.saveCompleted('greek', ['bergmann_02']);
      Favorites.save('greek', ['λόγος']);
      assert.deepEqual([Path.loadCompleted('greek'), Favorites.load('greek')], [['bergmann_02'], ['λόγος']]);
      const file = Profiles.buildProfileFile();
      assert.equal(file.data.gamida_greek_survival_high, '12', 'o arquivo de perfil saiu sem o que não coube');
      assert.equal(file.data.gamida_activity, '{"2026-12-20":4}');
      assert.deepEqual(Object.keys(st.dump()).filter((k) => k.startsWith('gamida_greek')), []);
      full = false;
      // Gravar outra coisa qualquer do progresso leva junto o que faltava
      assert.isTrue(Store.setItem('gamida_activity', '{"2026-12-20":5}'));
      assert.equal(Store.unsaved().size, 0);
      assert.deepEqual([st.getItem('gamida_greek_survival_high'), st.getItem('gamida_greek_favorites')], ['12', '["λόγος"]']);
    } finally {
      Store.reset();
    }
  });
});

suite.test('Arquivo de perfil leva a gramática escolhida e o pacote; outro aparelho abre igual', async () => {
  const file = await onDevice({ gamida_greek_mastery: '{"λόγος, -ου, ὁ":3}' }, async () => {
    await installExample();
    Grammars.select('exemplo-grego');
    Path.saveCompleted('greek', ['licao_1']);
    return clone(Profiles.buildProfileFile());
  });
  assert.equal(file.formatVersion, 1, 'versões antigas continuam lendo o arquivo');
  assert.equal(file.grammars.length, 1);
  await onDevice({}, async (st) => {
    assert.equal(Profiles.validateProfileFile(file), null);
    await Profiles.installGrammars(file);
    Profiles.applyProfileFile(file, { reload: false });
    Grammars.reload();
    assert.equal(Grammars.active('greek').id, 'exemplo-grego');
    assert.deepEqual((await DataLoader.loadChapters('greek')).map((c) => c.id), ['licao_1', 'licao_2']);
    assert.deepEqual(Path.loadCompleted('greek'), ['licao_1']);
    assert.equal(st.getItem('gamida_greek_mastery'), '{"λόγος, -ου, ὁ":3}');
    // O pacote daqui, mais novo, não é trocado por um mais velho
    await installExample({ title: 'Edição nova', importedAt: NOW + 5 });
    await Profiles.installGrammars(file);
    assert.equal(Grammars.get('exemplo-grego').title, 'Edição nova');
  });
  await onDevice({ gamida_daily_goal: '7' }, async (st) => {
    const bad = clone(file);
    bad.grammars[0].chapters[0].items[0].translations = 'x';
    assert.includes(Profiles.validateProfileFile(bad), 'gramática do arquivo de perfil');
    let refused = false;
    await Profiles.installGrammars(bad).catch(() => { refused = true; });
    assert.isTrue(refused);
    assert.equal(st.getItem('gamida_daily_goal'), '7', 'arquivo recusado não muda o perfil');
  });
});

suite.test('Perfil: resumo e progresso olham a gramática em uso', () => onDevice({}, async () => {
  await installExample();
  assert.isFalse(Profiles.hasProgress());
  Grammars.select('exemplo-grego');
  Path.saveCompleted('greek', ['licao_1']);
  assert.equal(Profiles.languageSummary('greek').pathCompleted, 1);
  assert.isTrue(Profiles.hasProgress(), 'progresso só na importada também conta');
  assert.isTrue(Profiles.settingsSummary().some(([label, value]) => label === 'Gramática de grego' && value === 'Exemplo de gramática própria'));
  Grammars.select('bergmann');
  assert.equal(Profiles.languageSummary('greek').pathCompleted, 0);
}));

/* ---------------- recursos que dependem do conteúdo ---------------- */

suite.test('Crônicas sem história própria: capítulos genéricos, sem livros, mapa nem relíquias', () => onDevice({}, async () => {
  State.AppState.language = 'greek';
  await installExample();
  Grammars.select('exemplo-grego');
  const campaign = Scribe.buildCampaign(await DataLoader.loadChapters('greek'), 'greek');
  assert.equal(campaign.length, 2);
  assert.isTrue(campaign.every(({ meta }) => meta.boss === 'Cria do Devorador' && meta.city));
  assert.deepEqual(Scribe.booksOf('greek'), []);
  assert.deepEqual(Scribe.relicsOf('greek'), []);
  assert.equal(ScribeMap.mapFor('greek', 1), null);
  assert.equal(Lore.forBook('greek', 1), null);
  assert.equal(Lore.forChapter('greek', 'bergmann_02'), Lore.GENERIC, 'id igual ao de outra gramática não traz a história dela');
  assert.equal(Scribe.relicFor('mago', 'bergmann_05'), null);
  assert.equal(Rules.gateFor('greek', 'caso'), 'licao_2');
  assert.equal(Rules.gateFor('greek', 'tronco'), null, 'ponto sem lição indicada não é perguntado');
  Grammars.select('bergmann');
  assert.equal(Scribe.booksOf('greek').length, 1);
  assert.equal(Rules.gateFor('greek', 'tempo'), 'bergmann_04');
  assert.equal(Rules.gateFor('hebrew', 'tronco'), 'kelley_14');
}));

suite.test('Lição do alfabeto: a importada diz qual é, e pode não ter nenhuma', () => onDevice({}, async () => {
  State.AppState.language = 'greek';
  const raw = example();
  raw.chapters[1].title = 'Lição 2 - Revisão do alfabeto';
  await Packs.install({ ...Packs.validate(raw).pack, importedAt: NOW });
  Grammars.select('exemplo-grego');
  assert.isFalse(State.isAlphabetChapter({ id: 'licao_2', title: raw.chapters[1].title }), 'o título não decide numa importada');
  assert.isTrue(DataLoader.hasAlphabetChapter(raw.chapters, 'greek'));
  raw.alphabet = 'licao_1';
  const { pack } = Packs.validate(raw);
  assert.deepEqual(pack.chapters[0].items.map((i) => i.order), [1, 2, 3, 4]);
  await Packs.install({ ...pack, importedAt: NOW + 1 });
  assert.isTrue(State.isAlphabetChapter({ id: 'licao_1' }));
}));

suite.test('Análise de frase: só com os tokens do pacote, com o autor dele e sem emprestar a de outro livro', () => onDevice({}, async () => {
  State.AppState.language = 'greek';
  const stolen = greekData.find((c) => c.id === 'bergmann_03').sentences[0];
  // Mesmo id de uma frase do Bergmann (já guardada no índice de busca), com outro texto
  assert.equal(Analysis.findSentenceInDatabase({ id: stolen.id, term: stolen.term }).id, stolen.id);
  assert.equal(Analysis.findSentenceInDatabase({ id: stolen.id, term: 'ὁ φίλος λέγει.' }), null);
  assert.isTrue(Analysis.hasAnalysis({ term: stolen.term, type: 'Frase' }), 'nas embutidas nada muda');
  const [withTokens, plain] = Packs.validate(example()).pack.chapters[1].sentences;
  assert.includes(Analysis.renderGreekGlobalView(withTokens), 'Johannes Bergmann');
  assert.includes(Analysis.renderGreekGlobalView(withTokens), '(Passo 4 de Bergmann)'.replace('Bergmann', 'Johannes Bergmann'));
  await installExample({ author: 'Ana <b>' });
  Grammars.select('exemplo-grego');
  assert.isTrue(Analysis.hasAnalysis(withTokens));
  assert.isFalse(Analysis.hasAnalysis(plain));
  const html = Analysis.renderGreekGlobalView(withTokens);
  assert.includes(html, 'Ana &lt;b&gt;');
  assert.isFalse(/Bergmann|Ana <b>/.test(html), 'autor errado ou sem escape');
  assert.includes(html, '(Passo 4)');
}));

suite.test('Análise do hebraico mostra o autor da gramática na regra fonética', () => {
  const html = Analysis.renderHebrewDissectionView({
    index: 0, category: 'article', part: { segment: 'הַ', type: 'Artigo definido', phonetics: 'Dagesh forte.' }, token: { text: 'הַמֶּלֶךְ' },
  }, { translations: ['x'] });
  assert.includes(html, 'Regra Fonética / Gramatical (Page H. Kelley)');
});

suite.test('Dicas continuam valendo numa importada, sem mandar o aluno à seção de outro livro', () => onDevice({}, async () => {
  const item = { term: 'ἄνθρωπος, -ου, ὁ', type: 'Substantivo', translations: ['homem'] };
  assert.includes(getAssimilationTip(item, 'greek').text, '(Bergmann §5.5)');
  await installExample();
  Grammars.select('exemplo-grego');
  const { text } = getAssimilationTip(item, 'greek');
  assert.includes(text, '2ª declinação');
  assert.isFalse(text.includes('Bergmann'), text);
  assert.includes(getAssimilationTip({ hebrew: 'בָּנָה', type: 'Verbo' }, 'hebrew').text, 'Kelley §72', 'o hebraico segue no Kelley');
}));

/* ---------------- sentidos da mesma palavra ---------------- */

suite.test('Mesma palavra em duas lições: com as duas juntas valem os sentidos de ambas', () => {
  const lesson = (id) => hebrewData.find((c) => c.id === id);
  const evil = lesson('kelley_08').items.find((i) => i.hebrew === 'רָעָה');
  const shepherd = lesson('kelley_20').items.find((i) => i.hebrew === 'רָעָה');
  const both = State.collectSenses([...lesson('kelley_08').items, ...lesson('kelley_20').items]);
  [evil, shepherd].forEach((item) => {
    const merged = State.withSenses(item, both);
    ['mal', 'pastorear'].forEach((answer) => assert.equal(evaluateAnswer(answer, merged.translations).status, 'correct', `${answer} recusado`));
    assert.equal(merged.translations[0], item.translations[0], 'o sentido da própria lição vem primeiro');
    assert.includes(merged.type, 'Verbo');
    assert.includes(merged.type, 'Substantivo');
  });
  // Uma lição só: vale só o sentido dela, e o item é o mesmo objeto
  assert.equal(State.withSenses(evil, State.collectSenses(lesson('kelley_08').items)), evil);
  assert.equal(evaluateAnswer('pastorear', evil.translations).status, 'incorrect');
  // Regra geral: em toda palavra repetida, nenhuma tradução cadastrada fica de fora
  [hebrewData, greekData].forEach((data) => {
    const items = data.flatMap((c) => c.items || []);
    const merged = new Map(State.uniqueByTerm(items).map((i) => [State.canonicalTerm(State.getTerm(i)), i]));
    items.forEach((item) => item.translations.forEach((t) => {
      assert.isTrue(merged.get(State.canonicalTerm(State.getTerm(item))).translations.includes(t), `${State.getTerm(item)}: ${t}`);
    }));
  });
  assert.equal(evil.translations.length, 2, 'os dados não podem ser alterados');
});

suite.test('εἰς aceita "por causa de" e "porque" nas duas lições em que aparece, sem virar alternativa certa de outra palavra', () => {
  const entries = greekData.flatMap((c) => (c.items || []).filter((i) => i.term === 'εἰς').map((item) => ({ id: c.id, item })));
  assert.deepEqual(entries.map((e) => e.id), ['bergmann_02', 'bergmann_08']);
  entries.forEach(({ id, item }) => {
    assert.equal(item.translations[0], 'para', 'a primeira é a que aparece nas alternativas');
    ['por causa de', 'porque'].forEach((answer) => assert.equal(evaluateAnswer(answer, item.translations, { glosses: new Set() }).status, 'correct', `${id}: ${answer}`));
  });
  // γάρ também é "porque": nas alternativas de uma não pode aparecer a outra
  const gar = greekData.find((c) => c.id === 'bergmann_03').items.find((i) => i.term === 'γάρ');
  for (let i = 0; i < 200; i++) {
    const options = State.buildChoiceOptions(gar, greekData.slice(1, 8), { count: 3 });
    assert.isFalse(options.some((o) => !o.isCorrect && o.term === 'εἰς'));
  }
});

suite.test('Sentidos das duas lições também na Chuva de Pedras e no vocabulário das Crônicas', () => {
  const { buildPhases } = require('../js/modules/stone-rain.js');
  const word = (phase) => phase.words.find((w) => w.term === 'רָעָה');
  const [first, second] = buildPhases(hebrewData, { chapterIds: ['kelley_08', 'kelley_20'] });
  assert.deepEqual([word(first).pt, word(second).pt], ['mal', 'pastorear'], 'cada fase mostra o sentido da sua lição');
  [first, second].forEach((phase) => assert.isTrue(['mal', 'pastorear'].every((t) => word(phase).item.translations.includes(t))));
  assert.isFalse(word(buildPhases(hebrewData, { chapterIds: ['kelley_08'] })[0]).item.translations.includes('pastorear'));
  assert.isTrue(Rules.buildVocabIndex(hebrewData).get('רָעָה').translations.includes('pastorear'));
});

/* ---------------- união do backup ---------------- */

suite.test('Restaurar backup antigo não apaga revisão mais recente, e o erro pendente não se perde', () => {
  const merge = (local, incoming, mastery = {}, incomingMastery = {}) => {
    const input = JSON.stringify([local, incoming]);
    const out = SRS.mergeRetention({ srs: { w: local }, mastery }, { srs: incoming ? { w: incoming } : {}, mastery: incomingMastery });
    assert.equal(JSON.stringify([local, incoming]), input, 'os registros recebidos foram alterados');
    return { ...out.srs.w, mastery: out.mastery.w || 0 };
  };
  const reviewed = (daysAgo, interval, extra = {}) => ({ interval, ef: 2.5, fails: 0, nextReview: NOW - daysAgo * DAY + interval * DAY, ...extra });
  // Aparelho mais recente vence, dos dois lados
  assert.equal(merge(reviewed(1, 30), reviewed(20, 4)).interval, 30);
  assert.equal(merge(reviewed(20, 4), reviewed(1, 30)).interval, 30);
  // Mais recente com intervalo menor (esqueceu e recomeçou) também vence: o de 60 dias é de antes
  assert.equal(merge(reviewed(1, 1), reviewed(40, 60)).interval, 1);
  assert.equal(merge(reviewed(3, 4), reviewed(3, 10)).interval, 10, 'empate: o mais avançado');
  // Erro de ontem aqui; no backup, dominada na semana passada
  const wrong = { interval: 0, ef: 2.5, fails: 2, pendingError: true, errorHits: 1, errorHitDay: '2026-12-23', nextReview: NOW - DAY };
  let out = merge(wrong, reviewed(7, 12, { fails: 1, pendingError: false }), {}, { w: 3 });
  assert.deepEqual([out.pendingError, out.fails, out.errorHits, out.mastery], [true, 2, 1, 0]);
  // O contrário: o erro está no backup e este aparelho não o conhece
  out = merge(reviewed(0, 12, { fails: 1, pendingError: false }), { ...wrong, nextReview: NOW - 5 * DAY }, { w: 3 }, { w: 1 });
  assert.deepEqual([out.pendingError, out.interval, out.mastery], [true, 12, 1]);
  // O erro do backup já foi resolvido aqui depois: não volta
  out = merge({ ...wrong, pendingError: false }, wrong, { w: 3 });
  assert.deepEqual([out.pendingError, out.mastery], [false, 3]);
  // Registro antigo, sem pendingError, com falha: conta como pendente
  assert.equal(merge(reviewed(9, 3), { interval: 0, fails: 1, nextReview: NOW }).pendingError, true);
  // Palavra que só existe num lado, e lixo no arquivo
  assert.equal(merge(reviewed(2, 5), null).interval, 5);
  assert.deepEqual(SRS.mergeRetention({ srs: {}, mastery: {} }, { srs: { a: 'x', b: [1] }, mastery: { c: 'muito', d: 99 } }), { srs: {}, mastery: { d: 3 } });
  // Restaurar duas vezes dá no mesmo
  const once = SRS.mergeRetention({ srs: { w: wrong }, mastery: {} }, { srs: { w: reviewed(7, 12) }, mastery: { w: 3 } });
  assert.deepEqual(SRS.mergeRetention(once, { srs: { w: reviewed(7, 12) }, mastery: { w: 3 } }), once);
});

/* ---------------- favoritas por perfil ---------------- */

suite.test('A data da última revisão fica no registro e decide a união; sem ela, vale a deduzida', () => onDevice({}, () => {
  const { AppState } = State;
  const before = { srs: AppState.srs, mastery: AppState.mastery };
  const item = { term: 'λόγος', translations: ['palavra'] };
  AppState.chapters = [{ id: 'c', title: 'C', items: [item] }];
  AppState.currentChapter = AppState.chapters[0];
  AppState.selectedChapterIds = ['c'];
  try {
    // Toda ação que mexe no registro deixa a data
    const dated = (what, fn) => {
      const from = Date.now();
      fn();
      const { reviewedAt } = AppState.srs['λόγος'];
      assert.isTrue(reviewedAt >= from && reviewedAt <= Date.now(), `${what}: reviewedAt ${reviewedAt}`);
    };
    const review = (grade) => () => { SRS.startAnki('errors'); SRS.answerAnki(grade); };
    AppState.srs = {};
    AppState.mastery = {};
    dated('errar', () => SRS.recordSRSError('λόγος'));
    ['hard', 'good', 'easy'].forEach((grade) => dated(grade, review(grade)));
    dated('acerto escrito', () => SRS.recordErrorListHit(item));
    dated('remover', () => SRS.removeFromErrorList(item));

    const merge = (local, incoming) => SRS.mergeRetention({ srs: { w: local }, mastery: {} }, { srs: { w: incoming }, mastery: {} }).srs.w;
    // Dois acertos escritos depois do backup não mudam a próxima revisão: só a data conta que este é o mais novo
    const wrong = { interval: 0, ef: 2.5, fails: 2, pendingError: true, nextReview: NOW - 5 * DAY, reviewedAt: NOW - 5 * DAY };
    const practiced = { ...wrong, errorHits: 2, errorHitDay: '2026-12-23', reviewedAt: NOW - DAY };
    assert.equal(merge(wrong, practiced).errorHits, 2, 'os acertos feitos no outro aparelho se perderam');
    assert.equal(merge(practiced, wrong).errorHits, 2);
    // Removida da lista aqui; o outro lado acertou uma vez depois: é o mesmo erro, já resolvido
    const removed = { ...wrong, pendingError: false, reviewedAt: NOW - 3 * DAY };
    assert.equal(merge(removed, practiced).pendingError, false);
    // Erro novo depois da remoção (mais falhas) continua valendo
    assert.equal(merge(removed, { ...wrong, fails: 3, nextReview: NOW - 2 * DAY, reviewedAt: NOW - 2 * DAY }).pendingError, true);
    // Registro antigo contra registro com data, dos dois lados
    const old = { interval: 30, ef: 2.5, fails: 0, nextReview: NOW + 28 * DAY };
    const recent = { interval: 4, ef: 2.5, fails: 0, nextReview: NOW + 3 * DAY, reviewedAt: NOW - DAY };
    assert.equal(merge(old, recent).interval, 4);
    assert.equal(merge(recent, old).interval, 4);
    assert.equal(merge({ ...old, nextReview: NOW + 30 * DAY }, recent).interval, 30);
    // A 2.68 revê a palavra e deixa no registro a data que veio da versão nova: vale a do agendamento
    const studiedOnOldVersion = { interval: 10, ef: 2.5, fails: 0, nextReview: NOW + 10 * DAY, reviewedAt: NOW - 40 * DAY };
    assert.equal(merge(recent, studiedOnOldVersion).interval, 10);
    // Data que não é número não vale nem derruba a união
    assert.equal(merge(recent, { ...old, nextReview: NOW + 20 * DAY, reviewedAt: 'ontem' }).interval, 4);
    // Duas grafias juntadas ficam com a data mais nova das duas, e não com a que a conta daria
    const joined = SRS.migrateRetention({ "ἐπ'": { interval: 30, nextReview: NOW + 29 * DAY, reviewedAt: NOW - DAY }, 'ἐπ᾽': { interval: 1, nextReview: NOW - 9 * DAY } }, {}).srs['ἐπ᾽'];
    assert.equal(joined.reviewedAt, NOW - DAY);
  } finally {
    Object.assign(AppState, before);
  }
}));

suite.test('Favoritas passam a ser do perfil: as atuais ficam para quem já existe, uma vez só', () => {
  const profiles = { version: 1, active: 'p_a', profiles: [{ id: 'p_a', name: 'Ana' }, { id: 'p_b', name: 'Beto' }] };
  const chapters = clone(greekData.slice(1, 3));
  chapters[0].items[0].favorite = true;
  chapters[1].sentences[0].favorite = true;
  const terms = [chapters[0].items[0].term, chapters[1].sentences[0].term];
  return onDevice({
    gamida_profiles: JSON.stringify(profiles),
    gamida_profile_store_p_b: JSON.stringify({ gamida_daily_goal: '9' }),
    gamida_greek_chapters: JSON.stringify(chapters),
  }, async (st) => {
    await Favorites.migrate();
    assert.deepEqual(Favorites.load('greek'), terms);
    assert.deepEqual(Favorites.load('hebrew'), []);
    // Beto tem as mesmas, e a partir daqui cada um mexe nas suas
    Favorites.set('greek', { term: terms[0] }, false);
    Profiles.switchProfile('p_b', { reload: false });
    assert.deepEqual(Favorites.load('greek'), terms);
    assert.equal(st.getItem('gamida_daily_goal'), '9');
    Profiles.switchProfile('p_a', { reload: false });
    assert.deepEqual(Favorites.load('greek'), [terms[1]]);
    // Perfil novo começa sem nenhuma, mesmo com as marcas antigas ainda nos capítulos
    Profiles.createProfile('Caio', { reload: false });
    await Favorites.migrate();
    assert.deepEqual(Favorites.load('greek'), []);
    const open = Favorites.apply('greek', clone(chapters));
    assert.isFalse(open.some((c) => [...c.items, ...c.sentences].some((i) => i.favorite)));
    assert.isTrue('gamida_greek_favorites' in Profiles.buildProfileFile().data, 'as favoritas não vão no arquivo de perfil');
  });
});

suite.test('Arquivo de perfil antigo, sem favoritas, não apaga as deste aparelho', () => onDevice({ gamida_greek_favorites: '["λόγος"]' }, (st) => {
  Profiles.applyProfileFile({ format: 'gamida-profile', formatVersion: 1, data: { gamida_daily_goal: '9' } }, { reload: false });
  assert.equal(st.getItem('gamida_greek_favorites'), '["λόγος"]');
  Profiles.applyProfileFile({ format: 'gamida-profile', formatVersion: 1, data: { gamida_greek_favorites: '[]' } }, { reload: false });
  assert.equal(st.getItem('gamida_greek_favorites'), '[]', 'o arquivo novo diz quais são');
}));

module.exports = suite;
if (require.main === module) {
  suite.run();
}
