/*! Gamida — Copyright (c) 2026 Felipe Pereira Medeiros. Todos os direitos reservados. Software proprietário: uso, cópia, modificação e distribuição sujeitos ao arquivo LICENSE. */
/**
 * ==========================================================================
 * Módulo 28: rascunho de gramática (regras do editor em formulário)
 * ==========================================================================
 */

const fs = require('fs');
const path = require('path');
const { TestSuite, assert } = require('./test-utils');
const Draft = require('../js/modules/grammar-draft.js');
const Packs = require('../js/modules/grammar-packs.js');
const SRS = require('../js/modules/srs.js');
const { AppState } = require('../js/modules/state.js');

const suite = new TestSuite('Módulo 28: Rascunho de gramática');
const example = () => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'docs', 'exemplo-gramatica.json'), 'utf8'));
const values = (fields) => ({ ...Draft.EMPTY_ENTRY, ...fields });

/** Rascunho completo, com uma lição e uma palavra */
function complete(language = 'hebrew') {
  const draft = Draft.create(language);
  Object.assign(draft.pack, { title: 'Hebraico da Turma', author: 'Ana', source: 'Lista própria' });
  const chapter = Draft.newChapter(draft, 'Lição 1 - Família');
  chapter.items.push(Draft.applyEntry({}, values({ term: language === 'greek' ? 'λόγος' : 'אָב', translations: 'pai' }), 'items'));
  return draft;
}

suite.test('Abrir uma gramática e exportar sem mexer devolve o mesmo pacote, com tabelas, análises e marcos', () => {
  const { pack } = Packs.validate(example());
  const draft = Draft.fromPack(pack);
  assert.deepEqual(Draft.problems(draft), []);
  assert.deepEqual(Draft.renamed(draft), []);
  const file = JSON.parse(Draft.toFile(Draft.toPack(draft)));
  const again = Packs.validate(file);
  assert.deepEqual(again.problems, []);
  assert.deepEqual(again.ignored, [], 'o arquivo exportado leva campo que a importação não conhece');
  assert.equal(JSON.stringify(sortKeys(again.pack)), JSON.stringify(sortKeys(pack)));
  assert.isFalse(/_was|favorite|importedAt/.test(JSON.stringify(file)));
});

function sortKeys(v) {
  if (Array.isArray(v)) return v.map(sortKeys);
  if (!v || typeof v !== 'object') return v;
  return Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys(v[k])]));
}

suite.test('Lição do alfabeto do hebraico: o termo volta em "hebrew" e a ordem segue a posição', () => {
  const raw = { ...example(), id: 'alfabeto-hebraico', language: 'hebrew', alphabet: 'l1', gates: undefined,
    chapters: [{ id: 'l1', title: 'Alfabeto', items: ['א', 'ב', 'ג'].map((term) => ({ term, translations: ['letra'], name: term, sound: 'x' })) }] };
  const draft = Draft.fromPack(Packs.validate(raw).pack);
  Draft.move(draft.pack.chapters[0].items, 0, 1);
  const pack = Draft.toPack(draft);
  assert.deepEqual(pack.chapters[0].items.map((i) => [i.hebrew, i.order]), [['ב', 1], ['א', 2], ['ג', 3]]);
  assert.deepEqual(Packs.validate(JSON.parse(Draft.toFile(pack))).ignored, []);
  // Sem a lição, o pacote não pode continuar apontando para ela
  Draft.removeChapter(draft, 0);
  assert.equal(draft.pack.alphabet, undefined);
});

suite.test('Diz o que falta em linguagem de formulário e aponta o campo; sem origem não conclui', () => {
  const empty = Draft.problems(Draft.create());
  assert.deepEqual(empty.map((p) => p.field), ['title', 'author', 'source', 'new-lesson']);
  assert.isFalse(empty.some((p) => /JSON|"|\{|\[/.test(p.text)));
  const draft = complete();
  assert.deepEqual(Draft.problems(draft), []);
  draft.pack.source = '   ';
  assert.deepEqual(Draft.problems(draft).map((p) => p.field), ['source']);
  draft.pack.source = 'Lista própria';
  const chapter = Draft.newChapter(draft, 'Lição 2');
  assert.deepEqual(Draft.problems(draft).map((p) => [p.chapter, p.field]), [[1, 'term']]);
  // Palavra digitada e esquecida no formulário não some em silêncio
  chapter.items.push(Draft.applyEntry({}, values({ term: 'אֵם', translations: 'mãe' }), 'items'));
  draft.entries[Draft.entryKey(chapter.id, 'items')] = values({ term: 'בֵּן' });
  assert.includes(Draft.problems(draft)[0].text, 'ainda não acrescentada');
});

suite.test('Palavra: letras do idioma, tradução obrigatória e repetida na lição', () => {
  const draft = complete();
  const [chapter] = draft.pack.chapters;
  const errors = (fields, index = null) => Object.keys(Draft.entryErrors(draft, { chapter, kind: 'items', index }, values(fields)));
  assert.deepEqual(errors({}), ['term', 'translations']);
  assert.deepEqual(errors({ term: 'casa', translations: 'casa' }), ['term']);
  assert.deepEqual(errors({ term: 'λόγος', translations: 'palavra' }), ['term']);
  assert.deepEqual(errors({ term: 'אָב', translations: 'pai' }), ['term'], 'repetida');
  assert.deepEqual(errors({ term: 'אָב', translations: 'pai' }, 0), [], 'a própria palavra não é repetição');
  assert.deepEqual(errors({ term: 'אֵם', translations: Array(41).fill(0).map((_, i) => `t${i}`).join('\n') }), ['translations']);
  // Pacote que já veio com a palavra repetida: dá para editar a tradução dela e salvar
  chapter.items.push({ term: 'אָב', translations: ['pai'] });
  assert.deepEqual(errors({ term: 'אָב', translations: 'ancestral' }, 1), []);
  assert.deepEqual(Draft.problems(draft), []);
  chapter.items.pop();
  // Colada do Word, com marca de direção invisível: é a mesma palavra
  assert.deepEqual(errors({ term: '\u200Fאָב\u200F', translations: 'pai' }), ['term']);
  const item = Draft.applyEntry({ notes: 'nota' }, values({ term: ' \u200Fאֵם ', translations: 'mãe\n\n mãe \nmamãe', type: '' }), 'items');
  assert.deepEqual(item, { notes: 'nota', term: 'אֵם', translations: ['mãe', 'mamãe'] });
});

suite.test('Mudar o texto da frase apaga a análise dela; mudar só a tradução, não', () => {
  const draft = Draft.fromPack(Packs.validate(example()).pack);
  const sentence = draft.pack.chapters[1].sentences[0];
  const same = Draft.entryValues(sentence);
  assert.equal(Draft.applyEntry(sentence, { ...same, translations: 'O amigo fala.' }, 'sentences').tokens.length, 4);
  assert.equal(Draft.applyEntry(sentence, { ...same, term: 'ὁ φίλος γράφει.' }, 'sentences').tokens, undefined);
});

suite.test('Identificador: do título, válido em qualquer alfabeto, e o mesmo ao exportar e ao salvar', () => {
  ['Hebraico da Turma ção 2027!', 'א', 'x'.repeat(150), '---'].forEach((title) => {
    const draft = complete();
    draft.pack.title = title;
    const { id } = Draft.toPack(draft);
    assert.isTrue(/^[a-z0-9][a-z0-9-]{1,39}$/.test(id), id);
    assert.equal(Draft.toPack(draft).id, id);
  });
  assert.isFalse(Draft.toPack(complete()).id === Draft.toPack(complete()).id, 'duas gramáticas de mesmo título trocariam uma pela outra');
});

suite.test('Troca de grafia leva o progresso sem apagar o da grafia antiga; reordenar e excluir não são troca', () => {
  const draft = Draft.fromPack(Packs.validate(example()).pack);
  const [first, second] = draft.pack.chapters;
  Draft.move(first.items, 0, 1);
  second.items.splice(0, 1);
  assert.deepEqual(Draft.renamed(draft), []);
  first.items[1] = Draft.applyEntry(first.items[1], { ...Draft.entryValues(first.items[1]), term: 'λόγος' }, 'items');
  // O rascunho recarregado continua sabendo a grafia de antes
  const pairs = Draft.renamed(JSON.parse(JSON.stringify(draft)));
  assert.deepEqual(pairs, [{ from: 'λόγος, -ου, ὁ', to: 'λόγος' }]);

  const before = { language: AppState.language, srs: AppState.srs, mastery: AppState.mastery };
  try {
    AppState.language = 'greek';
    AppState.srs = { 'λόγος, -ου, ὁ': { interval: 9, ef: 2.5, fails: 1, pendingError: false, nextReview: 5, reviewedAt: 100 } };
    AppState.mastery = { 'λόγος, -ου, ὁ': 3 };
    SRS.copyRetention('greek', pairs);
    assert.deepEqual([AppState.srs['λόγος'].interval, AppState.mastery['λόγος']], [9, 3]);
    assert.deepEqual([AppState.srs['λόγος, -ου, ὁ'].interval, AppState.mastery['λόγος, -ου, ὁ']], [9, 3]);
  } finally {
    Object.assign(AppState, before);
  }
});

suite.test('Resumo do conteúdo muda com o conteúdo, e não com as favoritas', () => {
  const pack = example();
  const print = Draft.fingerprint(pack);
  const starred = example();
  starred.chapters[0].items[0].favorite = true;
  assert.equal(Draft.fingerprint(starred), print);
  starred.chapters[0].items[0].translations.push('verbo');
  assert.isFalse(Draft.fingerprint(starred) === print);
});

module.exports = suite;
