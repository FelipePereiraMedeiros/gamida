/*! Gamida — Copyright (c) 2026 Felipe Pereira Medeiros. Todos os direitos reservados. Software proprietário: uso, cópia, modificação e distribuição sujeitos ao arquivo LICENSE. */
/**
 * ==========================================================================
 * Módulo 4: Sistema de Repetição Espaçada (SRS) & Anki Flashcards
 * ==========================================================================
 */

const { TestSuite, assert, loadSourceFiles } = require('./test-utils');

const suite = new TestSuite('Módulo 4: Sistema SRS & Anki Flashcards');
const { appJs } = loadSourceFiles();
const { recordSRSError, getSRSKey } = require('../js/modules/srs.js');
const { AppState } = require('../js/modules/state.js');

/**
 * Função de cálculo SRS idêntica à de produção (js/modules/srs.js: answerAnki)
 */
function calculateSRSNextReview(record, grade) {
  const current = record || {
    interval: 0,
    ef: 2.5,
    nextReview: 0,
    fails: 0,
  };

  const updated = { ...current };

  if (grade === "hard") {
    updated.interval = 0;
    updated.ef = Math.max(1.3, updated.ef - 0.2);
    updated.nextReview = Date.now() + 60 * 1000; // 60 segundos de revisão prioritária
  } else if (grade === "good") {
    updated.interval =
      updated.interval === 0 ? 1 : Math.round(updated.interval * updated.ef);
    updated.nextReview =
      Date.now() + updated.interval * 24 * 60 * 60 * 1000;
  } else if (grade === "easy") {
    updated.ef += 0.15;
    updated.interval =
      updated.interval === 0
        ? 4
        : Math.round(updated.interval * updated.ef * 1.3);
    updated.nextReview =
      Date.now() + updated.interval * 24 * 60 * 60 * 1000;
  }

  return updated;
}

suite.test('Preposição grega tem uma chave só, qualquer que seja o apóstrofo gravado', () => {
  const key = 'κατά (κατ\u1FBD, καθ\u1FBD)';
  ["κατά (κατ', καθ')", "κατά (κατ', καθ\u0384)", 'κατά (κατ\u1FBF, καθ\u2019)', key].forEach((spelling) => {
    assert.equal(getSRSKey(spelling), key, `grafia não unificada: ${spelling}`);
  });
  assert.equal(getSRSKey("Pi'el"), "Pi'el", 'fora do grego, o sinal fica como está');
});

suite.test('Progresso gravado com os apóstrofos antigos é aproveitado e juntado numa palavra só', () => {
  const { loadSRS, migrateRetention } = require('../js/modules/srs.js');
  const lesson4 = 'ἐπί (ἐπ\u1FBD, ἐφ\u1FBF)';
  const lesson8 = 'ἐπί (ἐπ\u1FBD, ἐφ\u1FBD)';
  const paraOld = "παρά (παρ')";
  const paraNew = 'παρά (παρ\u1FBD)';
  const store = {
    gamida_greek_srs: JSON.stringify({
      [lesson4]: { interval: 10, ef: 2.6, nextReview: 5000, fails: 1 },
      [lesson8]: { interval: 4, ef: 2.5, nextReview: 3000, fails: 2 },
      [paraOld]: { interval: 7, ef: 2.5, nextReview: 9000, fails: 0 },
      'λόγος, -ου, ὁ': { interval: 1, ef: 2.5, nextReview: 1, fails: 0 },
    }),
    gamida_greek_mastery: JSON.stringify({ [lesson4]: 3, [lesson8]: 1, [paraOld]: 2 }),
  };
  const previousStorage = global.localStorage;
  const previousLanguage = AppState.language;
  global.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = v; } };
  AppState.language = 'greek';
  try {
    loadSRS();
    assert.deepEqual(AppState.srs[lesson8], { interval: 10, ef: 2.6, nextReview: 3000, fails: 3 });
    assert.equal(AppState.srs[lesson4], undefined, 'a chave antiga ficou para trás');
    assert.equal(AppState.srs[paraNew].interval, 7, 'palavra de uma chave só perdeu o progresso');
    assert.equal(AppState.srs['λόγος, -ου, ὁ'].interval, 1);
    assert.deepEqual(AppState.mastery, { [lesson8]: 3, [paraNew]: 2 });
  } finally {
    global.localStorage = previousStorage;
    AppState.language = previousLanguage;
    AppState.srs = {};
    AppState.mastery = {};
  }

  const pending = migrateRetention(
    { [lesson4]: { interval: 30, nextReview: 9, fails: 0 }, [lesson8]: { interval: 0, nextReview: 2, fails: 1, pendingError: true } },
    { [lesson4]: 3 },
  );
  assert.equal(pending.srs[lesson8].interval, 0, 'o erro pendente prevalece sobre o intervalo longo');
  assert.isTrue(pending.srs[lesson8].pendingError);
  assert.deepEqual(pending.mastery, {}, 'palavra com erro pendente não segue dominada');
  const again = migrateRetention(pending.srs, pending.mastery);
  assert.deepEqual(again, pending, 'migrar de novo não muda nada');
});

suite.test('getSRSKey normaliza chaves Unicode (NFC) eliminando duplicidades por marcas diacríticas/nikkud', () => {
  // Forma composta (NFC) vs Decomposta (NFD)
  const nfcWord = "שָׁלוֹם";
  const nfdWord = nfcWord.normalize("NFD");

  assert.equal(getSRSKey(nfcWord), getSRSKey(nfdWord), "getSRSKey deve unificar NFC e NFD");
  assert.equal(getSRSKey("  " + nfcWord + "  "), getSRSKey(nfdWord), "getSRSKey deve fazer trim()");

  AppState.srs = {};
  recordSRSError(nfdWord);
  assert.isTrue(!!AppState.srs[nfcWord], "recordSRSError com termo NFD deve salvar sob a chave NFC");
  assert.equal(AppState.srs[nfcWord].fails, 1, "Falha registrada corretamente");

  // Chamada subsequente com NFC deve acumular falhas na mesma entrada sem duplicar chave
  recordSRSError(nfcWord);
  assert.equal(AppState.srs[nfcWord].fails, 2, "Falhas devem acumular na chave NFC estável");
  assert.equal(Object.keys(AppState.srs).length, 1, "Não deve criar chaves duplicadas no SRS");
});

suite.test('recordSRSError inicializa e contabiliza falhas com revisão imediata em AppState.srs', () => {
  AppState.srs = {};
  const term = "shalom";

  recordSRSError(term);

  assert.isTrue(!!AppState.srs[term], 'Termo deve ser registrado no AppState.srs');
  assert.equal(AppState.srs[term].fails, 1, 'Falha deve ser contabilizada');
  assert.equal(AppState.srs[term].ef, 2.5, 'EF inicial padrão deve ser 2.5');
  assert.isGreaterThan(AppState.srs[term].nextReview, 0, 'nextReview deve ser timestamp positivo');

  // Segunda falha
  recordSRSError(term);
  assert.equal(AppState.srs[term].fails, 2, 'Falhas devem acumular');
});

suite.test('Classificação "hard" reseta intervalo para 0, agenda revisão em 60s e reduz EF em 0.2', () => {
  const initial = { interval: 5, ef: 2.5, nextReview: 0, fails: 0 };
  const beforeTime = Date.now();
  const updated = calculateSRSNextReview(initial, "hard");

  assert.equal(updated.interval, 0, 'Intervalo do hard deve zerar');
  assert.equal(Math.round(updated.ef * 10) / 10, 2.3, 'EF deve decrescer em 0.2');
  assert.isTrue(
    updated.nextReview >= beforeTime + 59000 && updated.nextReview <= Date.now() + 61000,
    'Próxima revisão deve ser agendada para ~60 segundos depois',
  );
});

suite.test('Classificação "hard" respeita piso mínimo de EF = 1.3', () => {
  const lowEF = { interval: 2, ef: 1.4, nextReview: 0, fails: 2 };
  const updated = calculateSRSNextReview(lowEF, "hard");
  assert.equal(updated.ef, 1.3, 'EF não pode cair abaixo do piso 1.3');
});

suite.test('Classificação "good" avança intervalo baseado no Ease Factor', () => {
  // Novo card
  const r1 = calculateSRSNextReview(null, "good");
  assert.equal(r1.interval, 1, 'Primeiro intervalo de good deve ser 1 dia');

  // Segunda revisão com EF padrão (2.5) -> round(1 * 2.5) = 3 dias
  const r2 = calculateSRSNextReview(r1, "good");
  assert.equal(r2.interval, 3, 'Segundo intervalo deve ser 3 dias');
});

suite.test('Classificação "easy" aplica bônus de intervalo (4 dias inicial) e eleva EF em 0.15', () => {
  const r1 = calculateSRSNextReview(null, "easy");
  assert.equal(r1.interval, 4, 'Primeiro intervalo de fácil deve ser 4 dias');
  assert.equal(Math.round(r1.ef * 100) / 100, 2.65, 'EF deve ser elevado em 0.15');

  // Próxima revisão: round(4 * 2.80 * 1.3) = round(14.56) = 15 dias
  const r2 = calculateSRSNextReview(r1, "easy");
  assert.equal(r2.interval, 15, 'Segundo intervalo deve aplicar multiplicador 1.3x');
});

suite.test('Declaração das funções do Anki no app.js e módulos', () => {
  assert.includes(appJs, 'function startAnki', 'startAnki ausente');
  assert.includes(appJs, 'function renderAnkiCard', 'renderAnkiCard ausente');
  assert.includes(appJs, 'function revealAnki', 'revealAnki ausente');
  assert.includes(appJs, 'function answerAnki', 'answerAnki ausente');
  assert.includes(appJs, 'function finishAnki', 'finishAnki ausente');
});

suite.test('startAnki, revealAnki e finishAnki operam no DOM com tolerância defensiva', () => {
  const elementsById = {};
  const mockClassList = () => ({
    classes: new Set(),
    add(c) { this.classes.add(c); },
    remove(c) { this.classes.delete(c); },
    contains(c) { return this.classes.has(c); },
  });

  const createMockEl = (id) => {
    const el = {
      id,
      textContent: '',
      classList: mockClassList(),
    };
    elementsById[id] = el;
    return el;
  };

  createMockEl('assess-dashboard');
  createMockEl('anki-active');
  createMockEl('anki-results');
  createMockEl('anki-counter');
  createMockEl('anki-type-tag');
  createMockEl('anki-hebrew');
  createMockEl('anki-translit');
  createMockEl('anki-translation');
  createMockEl('anki-next-good');
  createMockEl('anki-next-easy');
  createMockEl('anki-back');
  createMockEl('anki-reveal-container');
  createMockEl('anki-res-hard');
  createMockEl('anki-res-good');
  createMockEl('anki-res-easy');

  const oldDoc = global.document;
  const oldWindow = global.window;
  const oldAlert = global.alert;

  global.document = {
    getElementById: (id) => elementsById[id] || null,
    querySelectorAll: () => [],
    addEventListener: () => {},
  };
  global.alert = () => {};

  const srsModule = require('../js/modules/srs.js');

  AppState.currentChapter = {
    id: "chap_srs_test",
    title: "Lição SRS Teste",
    items: [
      { term: "אֱלֹהִים", translations: ["Deus", "deuses"] },
    ],
  };
  AppState.chapters = [AppState.currentChapter];
  AppState.srs = {};

  srsModule.startAnki();

  assert.isTrue(
    elementsById['assess-dashboard'].classList.contains('hidden'),
    'assess-dashboard deve ser ocultado',
  );
  assert.isFalse(
    elementsById['anki-active'].classList.contains('hidden'),
    'anki-active deve ser exibido',
  );
  assert.equal(
    elementsById['anki-hebrew'].textContent,
    'אֱלֹהִים',
    'anki-hebrew deve exibir a palavra correta',
  );

  srsModule.revealAnki();

  assert.isTrue(
    elementsById['anki-reveal-container'].classList.contains('hidden'),
    'anki-reveal-container deve sumir após revelar',
  );
  assert.isFalse(
    elementsById['anki-back'].classList.contains('hidden'),
    'anki-back deve aparecer ao revelar resposta',
  );

  srsModule.finishAnki();

  assert.isTrue(
    elementsById['anki-active'].classList.contains('hidden'),
    'anki-active deve sumir após finalizar',
  );
  assert.isFalse(
    elementsById['anki-results'].classList.contains('hidden'),
    'anki-results deve aparecer',
  );

  // Limpeza
  if (oldDoc === undefined) delete global.document; else global.document = oldDoc;
  if (oldWindow === undefined) delete global.window; else global.window = oldWindow;
  if (oldAlert === undefined) delete global.alert; else global.alert = oldAlert;
});

suite.test('Modo Erros reúne erros de todos os capítulos e rever com "Lembrei" não tira da lista', () => {
  const srsModule = require('../js/modules/srs.js');
  const a = { id: 'a', title: 'A', items: [{ term: 'um', translations: ['1'] }, { term: 'dois', translations: ['2'] }] };
  const b = { id: 'b', title: 'B', items: [{ term: 'tres', translations: ['3'] }] };
  AppState.chapters = [a, b];
  AppState.currentChapter = a;
  AppState.activeChapterId = 'a';
  AppState.selectedChapterIds = ['a'];
  AppState.srs = {};

  srsModule.recordSRSError('tres');
  assert.deepEqual(srsModule.getErrorCards().map((c) => c.term), ['tres'], 'Erro de outro capítulo deve aparecer');

  srsModule.startAnki('errors');
  assert.deepEqual(srsModule.getAnkiQueue().map((c) => c.term), ['tres']);

  srsModule.answerAnki('hard');
  assert.equal(srsModule.getErrorCards().length, 1, 'Errei mantém o termo pendente');
  srsModule.answerAnki('good');
  assert.equal(srsModule.getErrorCards().length, 1, 'Lembrar na revisão não tira o termo da lista de erros');
  srsModule.answerAnki('easy');
  assert.equal(srsModule.getErrorCards().length, 1, 'Fácil na revisão também mantém o erro');

  assert.isTrue(srsModule.removeFromErrorList(b.items[0]), 'Remover tira o termo da lista');
  assert.equal(srsModule.getErrorCards().length, 0);

  srsModule.recordSRSError('tres');
  assert.equal(srsModule.getErrorCards().length, 1, 'Novo erro volta a ficar pendente');
});

/** Revê um único termo no modo Erros com a nota dada e devolve o registro dele */
function reviewError(srsModule, term, grade) {
  srsModule.startAnki('errors');
  assert.equal(srsModule.getAnkiCurrentCard().term, term);
  srsModule.answerAnki(grade);
  return AppState.srs[term];
}

function withSingleTerm(record, fn) {
  const chap = { id: 'x', title: 'X', items: [{ term: 'um', translations: ['1'] }] };
  AppState.chapters = [chap];
  AppState.currentChapter = chap;
  AppState.selectedChapterIds = ['x'];
  AppState.srs = record ? { um: record } : {};
  fn(require('../js/modules/srs.js'));
}

suite.test('Errar uma palavra já bem agendada recomeça do intervalo curto', () => {
  const DAY = 24 * 60 * 60 * 1000;
  withSingleTerm({ interval: 60, ef: 2.5, nextReview: Date.now() + 40 * DAY, fails: 0 }, (srsModule) => {
    srsModule.recordSRSError('um');
    const record = reviewError(srsModule, 'um', 'good');
    assert.equal(record.interval, 1, `voltaria só em ${record.interval} dias`);
  });
  // Desfazer o erro ("Contar como acerto") devolve o intervalo que a palavra tinha
  withSingleTerm({ interval: 60, ef: 2.5, nextReview: Date.now() + 40 * DAY, fails: 0 }, (srsModule) => {
    const before = srsModule.snapshotRetention({ term: 'um' });
    srsModule.recordSRSError('um');
    srsModule.restoreRetention(before);
    assert.equal(AppState.srs.um.interval, 60);
  });
});

suite.test('Rever a lista de erros várias vezes no mesmo dia não joga a palavra para semanas depois', () => {
  withSingleTerm(null, (srsModule) => {
    srsModule.recordSRSError('um');
    for (let i = 0; i < 4; i++) reviewError(srsModule, 'um', 'good');
    assert.equal(AppState.srs.um.interval, 1);
    for (let i = 0; i < 3; i++) reviewError(srsModule, 'um', 'easy');
    assert.equal(AppState.srs.um.interval, 1);
    assert.equal(AppState.srs.um.ef, 2.5, 'antes de vencer, "Fácil" também não aumenta a facilidade');
    // Vencida, a palavra volta a crescer normalmente
    AppState.srs.um.nextReview = Date.now() - 1;
    assert.equal(reviewError(srsModule, 'um', 'good').interval, 3);
    AppState.srs.um.nextReview = Date.now() - 1;
    assert.equal(reviewError(srsModule, 'um', 'easy').interval, Math.round(3 * 2.65 * 1.3));
    assert.equal(AppState.srs.um.ef, 2.65);
  });
});

suite.test('Modo Normal usa apenas os capítulos ativos', () => {
  const srsModule = require('../js/modules/srs.js');
  const a = { id: 'a', title: 'A', items: [{ term: 'um', translations: ['1'] }] };
  const b = { id: 'b', title: 'B', items: [{ term: 'tres', translations: ['3'] }] };
  AppState.chapters = [a, b];
  AppState.currentChapter = a;
  AppState.activeChapterId = 'a';
  AppState.selectedChapterIds = ['a'];
  AppState.srs = { tres: { interval: 0, ef: 2.5, nextReview: 0, fails: 1 } };

  srsModule.startAnki('normal');
  assert.deepEqual(srsModule.getAnkiQueue().map((c) => c.term), ['um']);
});

suite.test('Registro antigo com falhas conta como erro pendente', () => {
  const { isPendingError } = require('../js/modules/srs.js');
  assert.isTrue(isPendingError({ fails: 2 }));
  assert.isFalse(isPendingError({ fails: 2, pendingError: false }));
  assert.isFalse(isPendingError({ fails: 0 }));
  assert.isFalse(isPendingError(undefined));
});

suite.test('Lista de erros: acertar na prática mantém o termo e remover tira sem apagar o histórico', () => {
  const { isItemInErrorList, removeFromErrorList } = require('../js/modules/srs.js');
  const item = { hebrew: 'בַּיִת', translations: ['casa'] };
  const key = getSRSKey(item);
  delete AppState.srs[key];

  assert.isFalse(isItemInErrorList(item), 'Termo sem erro não está na lista');
  assert.isFalse(removeFromErrorList(item), 'Remover termo fora da lista não tem efeito');

  recordSRSError(item);
  assert.isTrue(isItemInErrorList(item), 'Errar coloca o termo na lista');
  const fails = AppState.srs[key].fails;

  assert.isTrue(removeFromErrorList(item), 'Remover confirma a saída da lista');
  assert.isFalse(isItemInErrorList(item), 'Termo removido sai da lista');
  assert.equal(AppState.srs[key].fails, fails, 'O histórico de falhas é preservado');

  recordSRSError(item);
  assert.isTrue(isItemInErrorList(item), 'Errar de novo devolve o termo à lista');
  delete AppState.srs[key];
});

suite.test('Três acertos escritos em dias diferentes tiram o termo da lista de erros', () => {
  const at = (day, hour) => new Date(2027, 0, day, hour).getTime();
  withSingleTerm(null, (srsModule) => {
    const hit = (day, hour) => srsModule.recordErrorListHit('um', at(day, hour));
    const pending = () => srsModule.isItemInErrorList('um');
    srsModule.recordSRSError('um');
    for (let i = 0; i < 5; i++) hit(4, 8 + i);
    hit(5, 0);
    assert.isTrue(pending(), 'cinco acertos no mesmo dia e um no seguinte são só dois dias');
    // Errar no meio recomeça a conta
    srsModule.recordSRSError('um');
    hit(6, 10);
    hit(7, 10);
    assert.isTrue(pending(), 'o erro devia zerar a contagem');
    hit(9, 10);
    assert.isFalse(pending(), 'os dias não precisam ser seguidos');
    assert.equal(AppState.srs.um.fails, 2, 'o histórico de falhas fica');
    // Voltar para a lista recomeça do zero
    srsModule.recordSRSError('um');
    hit(10, 10);
    assert.isTrue(pending());
  });
  // Acerto de termo fora da lista não cria registro
  withSingleTerm(null, (srsModule) => {
    srsModule.recordErrorListHit('um');
    assert.isTrue(AppState.srs.um === undefined);
  });
});

suite.test('Modo Erros da prática usa a lista, tem botão exclusivo e a prática não mexe na lista por conta própria', () => {
  const fs = require('fs');
  const path = require('path');
  const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  assert.includes(html, 'id="mode-errors"', 'Botão do modo Erros ausente');
  assert.includes(html, 'id="btn-practice-remove-error"', 'Botão de remover ausente');
  assert.includes(html, 'class="remove-error-btn hidden"', 'Botão de remover deve iniciar oculto');
  assert.includes(appJs, '.filter(isItemInErrorList)', 'Fila do modo Erros deve vir da lista');
  assert.includes(appJs, 'AppState.exerciseMode !== "errors" || practiceQueue.length === 0', 'Botão de remover é exclusivo do modo Erros');
  assert.isFalse(appJs.includes('pendingError'), 'A regra de saída da lista fica no srs.js');
});

suite.test('Trocar de capítulo preserva os erros e só filtra o que aparece no modo Erros', () => {
  const srsModule = require('../js/modules/srs.js');
  const { setSelectedChapters, getSelectedChapters } = require('../js/modules/state.js');
  const a = { id: 'a', title: 'A', items: [{ term: 'alfa', translations: ['1'] }, { term: 'beta', translations: ['2'] }] };
  const b = { id: 'b', title: 'B', items: [{ term: 'gama', translations: ['3'] }] };
  AppState.chapters = [a, b];
  AppState.srs = {};
  AppState.isPracticeCumulative = false;
  const visibleErrors = () => getSelectedChapters(AppState)
    .flatMap((c) => c.items)
    .filter(srsModule.isItemInErrorList)
    .map((i) => i.term);
  const goTo = (chap) => {
    AppState.currentChapter = chap;
    AppState.activeChapterId = chap.id;
    setSelectedChapters([chap.id], AppState);
  };

  goTo(a);
  srsModule.recordSRSError('alfa');
  goTo(b);
  srsModule.recordSRSError('gama');
  assert.deepEqual(visibleErrors(), ['gama'], 'No capítulo B aparecem só os erros de B');

  goTo(a);
  assert.deepEqual(visibleErrors(), ['alfa'], 'Voltar ao capítulo A mostra o erro de A de novo');
  assert.equal(srsModule.getErrorCards().length, 2, 'Nenhum erro é apagado pela troca de capítulo');

  setSelectedChapters(['a', 'b'], AppState);
  assert.deepEqual(visibleErrors().sort(), ['alfa', 'gama'], 'Com os dois capítulos selecionados, aparecem todos');
  AppState.srs = {};
});

suite.test('Domínio: 3 acertos seguidos dominam o termo e um erro zera a contagem', () => {
  const { recordMasteryHit, isItemMastered, getMasterySummary } = require('../js/modules/srs.js');
  const item = { hebrew: 'מֶלֶךְ', translations: ['rei'] };
  const key = getSRSKey(item);
  AppState.mastery = {};
  delete AppState.srs[key];

  assert.isFalse(recordMasteryHit(item), 'Primeiro acerto não domina');
  assert.isFalse(recordMasteryHit(item), 'Segundo acerto não domina');
  assert.isFalse(isItemMastered(item), 'Dois acertos ainda não dominam');
  assert.isTrue(recordMasteryHit(item), 'Terceiro acerto seguido domina');
  assert.isTrue(isItemMastered(item), 'Termo fica dominado');
  assert.isFalse(recordMasteryHit(item), 'Acertos seguintes não anunciam de novo');
  assert.isFalse(key in AppState.srs, 'Acertar não cria registro de SRS, que tiraria o termo dos cartões novos');

  recordSRSError(item);
  assert.isFalse(isItemMastered(item), 'Um erro tira o domínio');
  assert.isFalse(recordMasteryHit(item), 'A contagem recomeça depois do erro');
  delete AppState.srs[key];
  AppState.mastery = {};
});

suite.test('Resumo de domínio conta cada termo uma vez entre capítulos', () => {
  const { recordMasteryHit, getMasterySummary } = require('../js/modules/srs.js');
  const a = { hebrew: 'סוּס', translations: ['cavalo'] };
  const b = { hebrew: 'כֶּלֶב', translations: ['cão'] };
  const c = { hebrew: 'בֹּקֶר', translations: ['manhã'] };
  AppState.mastery = {};
  [1, 2, 3].forEach(() => recordMasteryHit(a));
  recordSRSError(b);

  const summary = getMasterySummary([{ items: [a, b] }, { items: [a], sentences: [c] }]);
  assert.equal(summary.total, 3, 'Termo repetido conta uma vez');
  assert.equal(summary.mastered, 1, 'Conta os dominados');
  assert.equal(summary.review, 1, 'Conta a lista de erros');
  delete AppState.srs[getSRSKey(b)];
  AppState.mastery = {};
});

suite.test('Escolha não conta para o domínio, e o backup inclui o progresso', () => {
  assert.includes(appJs, 'AppState.exerciseMode !== "choice" && recordMasteryHit', 'Escolha não pode somar domínio');
  assert.includes(appJs, 'mastery: AppState.mastery', 'Backup deve exportar o domínio');
  assert.includes(appJs, 'SRSModule.migrateRetention(backup.srs, backup.mastery)', 'Backup deve importar o domínio');
});

suite.test('Revisões vencidas reúnem todos os capítulos, sem cartões novos nem futuros', () => {
  const { getDueCards } = require('../js/modules/srs.js');
  const now = 1_000_000_000;
  const savedChapters = AppState.chapters;
  const savedSrs = AppState.srs;
  AppState.chapters = [
    { id: 'a', title: 'A', items: [{ hebrew: 'אָב', translations: ['pai'] }, { hebrew: 'אֵם', translations: ['mãe'] }], sentences: [] },
    { id: 'b', title: 'B', items: [{ hebrew: 'בֵּן', translations: ['filho'] }, { hebrew: 'אָב', translations: ['pai'] }], sentences: [{ hebrew: 'אָב וּבֵן', translations: ['pai e filho'] }] },
  ];
  AppState.srs = {
    [getSRSKey('אָב')]: { interval: 1, ef: 2.5, nextReview: now - 1 },
    [getSRSKey('בֵּן')]: { interval: 4, ef: 2.5, nextReview: now + 1 },
    [getSRSKey('אָב וּבֵן')]: { interval: 1, ef: 2.5, nextReview: now },
  };
  const due = getDueCards(now);
  assert.deepEqual(due.map((c) => c.hebrew), ['אָב', 'אָב וּבֵן'], 'Só o que venceu, sem repetir o termo');
  assert.equal(due[0].chapterId, 'a');
  assert.equal(due[1].kind, 'sentence');
  AppState.chapters = savedChapters;
  AppState.srs = savedSrs;
});

suite.test('Desfazer um erro devolve o termo ao estado anterior', () => {
  const { snapshotRetention, restoreRetention, recordMasteryHit, isItemInErrorList } = require('../js/modules/srs.js');
  const item = { hebrew: 'מֶלֶךְ', translations: ['rei'] };
  const key = getSRSKey(item);
  delete AppState.srs[key];
  delete AppState.mastery[key];
  recordMasteryHit(item);
  recordMasteryHit(item);

  const snapshot = snapshotRetention(item);
  recordSRSError(item);
  assert.isTrue(isItemInErrorList(item));
  assert.equal(AppState.mastery[key] || 0, 0, 'Errar zera o domínio');

  restoreRetention(snapshot);
  assert.isFalse(isItemInErrorList(item), 'O erro desfeito sai da lista');
  assert.equal(AppState.srs[key], undefined, 'Sem registro anterior, nada fica no SRS');
  assert.equal(AppState.mastery[key], 2, 'O domínio volta ao que era');
});

module.exports = suite;
if (require.main === module) {
  suite.run();
}
