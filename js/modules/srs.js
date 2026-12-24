/*! Gamida — Copyright (c) 2026 Felipe Pereira Medeiros. Todos os direitos reservados. Software proprietário: uso, cópia, modificação e distribuição sujeitos ao arquivo LICENSE. */
/**
 * ==========================================================================
 * Gamida - Sistema de Repetição Espaçada (SRS) & Anki Flashcards
 * ==========================================================================
 */

(function () {
const _stateModule = (typeof require !== "undefined") ? require("./state.js") : (typeof window !== "undefined" ? window : {});
const AppState = (typeof window !== "undefined" && window.AppState) || _stateModule.AppState;
const getTerm = (typeof window !== "undefined" && window.getTerm) || _stateModule.getTerm;
const shuffleArray = (typeof window !== "undefined" && window.shuffleArray) || _stateModule.shuffleArray;
const canonicalTerm = (typeof window !== "undefined" && window.canonicalTerm) || _stateModule.canonicalTerm;
const unifyTermKeys = (typeof window !== "undefined" && window.unifyTermKeys) || _stateModule.unifyTermKeys;

const ProgressStore = (typeof window !== "undefined" && window.ProgressStore) || require("./progress-store.js");
const glossText = (typeof window !== "undefined" && window.glossText) || require("./evaluation.js").glossText;

/** Acertos escritos, em dias diferentes, que tiram um termo da lista de erros */
const ERROR_EXIT_DAYS = 3;

let ankiQueue = [];
let ankiCurrentCard = null;
let ankiStats = { hard: 0, good: 0, easy: 0 };
let ankiTotalCards = 0;
let ankiMode = "normal";

// Acertos seguidos em Digitação ou Frases para um termo ser considerado dominado
const MASTERY_GOAL = 3;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Data da última revisão pelo agendamento: a próxima revisão menos o intervalo */
const scheduledAt = (r) => (Number(r.nextReview) || 0) - (Number(r.interval) || 0) * DAY_MS;

/**
 * Quando a palavra foi estudada pela última vez. Desde a 3.1.0 a data fica no registro
 * (reviewedAt); nos antigos, vale a do agendamento. A do agendamento também vale quando é mais
 * nova: a 2.68 mexe no registro e deixa nele a reviewedAt que veio da versão nova.
 */
const reviewedAt = (r) => Math.max(Number(r.reviewedAt) || 0, scheduledAt(r));

/**
 * Junta dois registros da mesma palavra, gravados sob grafias diferentes.
 * O erro pendente prevalece; sem erro, vale o intervalo mais longo. A revisão fica na data mais próxima.
 */
function mergeRecords(a, b) {
  if (!a || typeof a !== "object") return b;
  if (!b || typeof b !== "object") return a;
  const pending = a.pendingError ? a : b.pendingError ? b : null;
  const base = pending || ((b.interval || 0) > (a.interval || 0) ? b : a);
  // Com a data de um e o intervalo do outro, o agendamento não diz mais quando foi
  const at = Math.max(reviewedAt(a), reviewedAt(b));
  return {
    ...base,
    fails: (a.fails || 0) + (b.fails || 0),
    nextReview: Math.min(a.nextReview || 0, b.nextReview || 0),
    ...(at > 0 ? { reviewedAt: at } : {}),
  };
}

/**
 * Une o progresso de um backup ao deste aparelho, palavra por palavra: vale o registro
 * mais recente (empate: o de intervalo mais longo), qualquer que seja o lado.
 * Um erro pendente só some se o outro lado já o conhecia (tem as mesmas falhas) e o resolveu depois.
 * @param {{srs: Object, mastery: Object}} local
 * @param {{srs: Object, mastery: Object}} incoming já com as chaves atuais (migrateRetention)
 * @returns {{srs: Object, mastery: Object}} mapas novos; os recebidos não são alterados
 */
function mergeRetention(local, incoming) {
  const srs = { ...local.srs };
  const mastery = { ...local.mastery };
  const hits = (side, key) => Math.min(MASTERY_GOAL, Math.max(0, Math.floor(Number((side.mastery || {})[key]) || 0)));
  const isRecord = (r) => !!r && typeof r === "object" && !Array.isArray(r);
  const keys = new Set([...Object.keys(incoming.srs || {}), ...Object.keys(incoming.mastery || {})]);
  keys.forEach((key) => {
    if (!key) return;
    const a = isRecord((local.srs || {})[key]) ? local.srs[key] : null;
    const b = isRecord((incoming.srs || {})[key]) ? incoming.srs[key] : null;
    let hit = Math.max(hits(local, key), hits(incoming, key));
    if (a || b) {
      const incomingIsNewer = !a || (!!b && (reviewedAt(b) > reviewedAt(a)
        || (reviewedAt(b) === reviewedAt(a) && (Number(b.interval) || 0) > (Number(a.interval) || 0))));
      const merged = { ...(incomingIsNewer ? b : a), fails: Math.max((a && a.fails) || 0, (b && b.fails) || 0) };
      const resolvedBy = (other, pending) => !!other && !isPendingError(other)
        // Do lado com erro vale a data do agendamento: acertar uma palavra da lista não é errar de novo
        && (other.fails || 0) >= (pending.fails || 0) && reviewedAt(other) >= scheduledAt(pending);
      const holders = [[a, b, local], [b, a, incoming]].filter(([own, other]) => isPendingError(own) && !resolvedBy(other, own));
      if (holders.length) {
        const [record, , side] = holders.length === 2 && incomingIsNewer ? holders[1] : holders[0];
        merged.pendingError = true;
        // A conta de acertos para sair da lista é a do lado que tem o erro
        resetErrorHits(merged);
        if (record.errorHits) Object.assign(merged, { errorHits: record.errorHits, errorHitDay: record.errorHitDay });
        // Quem errou perdeu o domínio; o do outro lado é de antes do erro
        hit = hits(side, key);
      } else if (merged.fails > 0) {
        merged.pendingError = false;
      }
      srs[key] = merged;
    }
    if (hit) mastery[key] = hit;
    else delete mastery[key];
  });
  return { srs, mastery };
}

/**
 * Leva um progresso gravado (aparelho, perfil ou backup) para as chaves atuais
 * @param {Object} srs
 * @param {Object} mastery
 * @returns {{ srs: Object, mastery: Object }}
 */
function migrateRetention(srs, mastery) {
  const records = unifyTermKeys(srs, mergeRecords);
  const hits = unifyTermKeys(mastery, (a, b) => Math.max(Number(a) || 0, Number(b) || 0)).map;
  // Palavra que estava dominada numa grafia e com erro na outra não segue dominada
  records.merged.forEach((key) => {
    if (records.map[key] && records.map[key].pendingError) delete hits[key];
  });
  return { srs: records.map, mastery: hits };
}

/** Progresso gravado de um idioma, com as chaves atuais */
function readRetention(language) {
  const read = (name) => {
    try {
      const parsed = JSON.parse(ProgressStore.getItem(`gamida_${language}_${name}`) || "{}");
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch (e) {
      return {};
    }
  };
  return migrateRetention(read("srs"), read("mastery"));
}

/** Progresso de um idioma, esteja ele aberto ou não */
const retentionOf = (language) => (language === AppState.language ? { srs: AppState.srs, mastery: AppState.mastery } : readRetention(language));

/**
 * Leva o progresso de palavras que mudaram de grafia para a chave nova. A antiga fica com o dela:
 * outra gramática do idioma pode usá-la. Se a nova já tinha progresso, vale a união dos dois.
 * @param {string} language
 * @param {Array<{from: string, to: string}>} pairs
 */
function copyRetention(language, pairs) {
  const local = retentionOf(language);
  const incoming = { srs: {}, mastery: {} };
  pairs.forEach(({ from, to }) => {
    if (local.srs[from]) incoming.srs[to] = local.srs[from];
    if (local.mastery[from]) incoming.mastery[to] = local.mastery[from];
  });
  const merged = mergeRetention(local, incoming);
  if (language === AppState.language) Object.assign(AppState, merged);
  ProgressStore.setItem(`gamida_${language}_srs`, JSON.stringify(merged.srs));
  ProgressStore.setItem(`gamida_${language}_mastery`, JSON.stringify(merged.mastery));
}

/**
 * Carrega os registros de SRS e pontuação máxima do localStorage
 */
function loadSRS() {
  if (typeof localStorage === "undefined") return;
  Object.assign(AppState, readRetention(AppState.language));

  const high = ProgressStore.getItem(`gamida_${AppState.language}_survival_high`);
  const parsedHigh = high ? parseInt(high, 10) : 0;
  AppState.survivalHighScore = Number.isFinite(parsedHigh) ? parsedHigh : 0;
  if (typeof document !== "undefined") {
    const cardHigh = document.getElementById("surv-card-high");
    if (cardHigh) cardHigh.textContent = AppState.survivalHighScore || 0;
    const topHigh = document.getElementById("survival-top-high");
    if (topHigh) topHigh.textContent = AppState.survivalHighScore || 0;
  }
}

/**
 * Salva os registros de SRS (sem espaço, ficam na memória e um aviso aparece: progress-store.js)
 */
function saveSRS() {
  ProgressStore.setItem(`gamida_${AppState.language}_srs`, JSON.stringify(AppState.srs));
}

/**
 * Salva o domínio à parte do SRS: um registro de SRS tiraria o termo dos cartões novos da revisão
 */
function saveMastery() {
  ProgressStore.setItem(`gamida_${AppState.language}_mastery`, JSON.stringify(AppState.mastery));
}

/**
 * Retorna a chave estável do termo (NFC e apóstrofo único, ver canonicalTerm) para indexação no SRS
 * @param {string|Object} termOrItem
 * @returns {string}
 */
function getSRSKey(termOrItem) {
  if (!termOrItem) return "";
  const raw = typeof termOrItem === "string" ? termOrItem : getTerm(termOrItem);
  return canonicalTerm(raw);
}

/**
 * Registra uma falha de retenção no termo e agenda revisão prioritária
 * @param {string|Object} termStr
 */
function recordSRSError(termStr) {
  if (!termStr) return;
  const key = getSRSKey(termStr);
  if (!key) return;
  if (!AppState.srs[key]) {
    AppState.srs[key] = {
      interval: 0,
      ef: 2.5,
      nextReview: 0,
      fails: 0,
    };
  }
  AppState.srs[key].fails = (AppState.srs[key].fails || 0) + 1;
  AppState.srs[key].pendingError = true;
  resetErrorHits(AppState.srs[key]);
  AppState.srs[key].nextReview = Date.now();
  // Quem esqueceu recomeça do intervalo curto, como em "Errei": sem isto, um "Lembrei" logo
  // depois do erro multiplicava o intervalo antigo e a palavra só voltava meses mais tarde
  AppState.srs[key].interval = 0;
  AppState.srs[key].reviewedAt = Date.now();
  saveSRS();
  clearMastery(key);
  refreshReviewBadge();
}

/**
 * Soma um acerto que conta para o domínio do termo
 * @param {Object} item
 * @returns {boolean} true se o termo acabou de ser dominado
 */
function recordMasteryHit(item) {
  const key = getSRSKey(item);
  if (!key) return false;
  recordErrorListHit(item);
  const before = AppState.mastery[key] || 0;
  AppState.mastery[key] = Math.min(before + 1, MASTERY_GOAL);
  saveMastery();
  refreshReviewBadge();
  return before < MASTERY_GOAL && AppState.mastery[key] === MASTERY_GOAL;
}

function clearMastery(key) {
  if (!AppState.mastery[key]) return;
  delete AppState.mastery[key];
  saveMastery();
}

function isItemMastered(item) {
  return (AppState.mastery[getSRSKey(item)] || 0) >= MASTERY_GOAL;
}

/**
 * Conta termos dominados e na lista de erros, sem repetir termos entre capítulos
 * @param {Array<Object>} chapters
 * @returns {{ total: number, mastered: number, review: number }}
 */
function getMasterySummary(chapters) {
  const terms = new Map();
  (chapters || []).forEach((chap) => {
    if (!chap) return;
    [...(chap.items || []), ...(chap.sentences || [])].forEach((item) => {
      const key = getSRSKey(item);
      if (key && !terms.has(key)) terms.set(key, item);
    });
  });
  const items = Array.from(terms.values());
  return {
    total: items.length,
    mastered: items.filter(isItemMastered).length,
    review: items.filter(isItemInErrorList).length,
  };
}

/**
 * Fotografa o estado de retenção de um termo (SRS e domínio) antes de registrar um erro
 * @param {Object|string} item
 * @returns {{key: string, record: Object|null, mastery: number}}
 */
function snapshotRetention(item) {
  const key = getSRSKey(item);
  return {
    key,
    record: key && AppState.srs[key] ? { ...AppState.srs[key] } : null,
    mastery: (key && AppState.mastery[key]) || 0,
  };
}

/**
 * Desfaz um erro registrado, devolvendo o termo ao estado fotografado
 * @param {{key: string, record: Object|null, mastery: number}} snapshot
 */
function restoreRetention(snapshot) {
  if (!snapshot || !snapshot.key) return;
  if (snapshot.record) AppState.srs[snapshot.key] = { ...snapshot.record };
  else delete AppState.srs[snapshot.key];
  if (snapshot.mastery) AppState.mastery[snapshot.key] = snapshot.mastery;
  else delete AppState.mastery[snapshot.key];
  saveSRS();
  saveMastery();
  refreshReviewBadge();
}

function refreshReviewBadge() {
  if (typeof window !== "undefined" && typeof window.updateReviewDueBadge === "function") {
    window.updateReviewDueBadge();
  }
}

/** Dia do calendário no aparelho do aluno (AAAA-MM-DD) */
function localDay(now) {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function resetErrorHits(record) {
  delete record.errorHits;
  delete record.errorHitDay;
}

/**
 * Conta um acerto escrito de um termo da lista de erros. Com ERROR_EXIT_DAYS acertos em dias
 * diferentes, sem erro no meio, ele sai da lista; repetir no mesmo dia não conta de novo.
 * @param {Object|string} item
 * @param {number} [now]
 */
function recordErrorListHit(item, now = Date.now()) {
  const key = getSRSKey(item);
  const record = AppState.srs[key] || AppState.srs[getTerm(item)];
  const today = localDay(now);
  if (!isPendingError(record) || record.errorHitDay === today) return;
  record.errorHits = (Number(record.errorHits) || 0) + 1;
  record.errorHitDay = today;
  record.reviewedAt = now;
  if (record.errorHits >= ERROR_EXIT_DAYS) {
    record.pendingError = false;
    resetErrorHits(record);
  }
  saveSRS();
  refreshReviewBadge();
}

/** Registros antigos não têm pendingError: quem já errou conta como pendente até revisar */
function isPendingError(record) {
  return !!record && (record.fails || 0) > 0 && record.pendingError !== false;
}

/** Indica se o termo está na lista de erros */
function isItemInErrorList(item) {
  const key = getSRSKey(item);
  return !!key && isPendingError(AppState.srs[key] || AppState.srs[getTerm(item)]);
}

/**
 * Tira o termo da lista de erros sem apagar o histórico de falhas
 * @param {Object} item
 * @returns {boolean} true se o termo estava na lista
 */
function removeFromErrorList(item) {
  if (!isItemInErrorList(item)) return false;
  const key = getSRSKey(item);
  const record = AppState.srs[key] || AppState.srs[getTerm(item)];
  record.pendingError = false;
  resetErrorHits(record);
  record.reviewedAt = Date.now();
  saveSRS();
  refreshReviewBadge();
  return true;
}

/**
 * Reúne os termos errados de todos os capítulos do idioma, ainda não revisados com sucesso
 * @returns {Array<Object>}
 */
function getErrorCards() {
  const cards = new Map();
  (AppState.chapters || []).forEach((chap) => {
    const collect = (item, kind) => {
      const key = getSRSKey(item);
      if (!key || cards.has(key)) return;
      if (isPendingError(AppState.srs[key] || AppState.srs[getTerm(item)])) {
        cards.set(key, { ...item, chapterId: chap.id, chapterTitle: chap.title, kind });
      }
    };
    (chap.items || []).forEach((item) => collect(item, "word"));
    (chap.sentences || []).forEach((item) => collect(item, "sentence"));
  });
  return Array.from(cards.values());
}

/**
 * Reúne os cartões já estudados cuja revisão venceu, em todos os capítulos do idioma.
 * A repetição espaçada só funciona se o vencido aparecer mesmo com outro capítulo ativo.
 * @param {number} [now]
 * @returns {Array<Object>}
 */
function getDueCards(now = Date.now()) {
  const cards = new Map();
  (AppState.chapters || []).forEach((chap) => {
    if (!chap) return;
    const collect = (item, kind) => {
      const key = getSRSKey(item);
      if (!key || cards.has(key)) return;
      const record = AppState.srs[key] || AppState.srs[getTerm(item)];
      if (record && (record.nextReview || 0) <= now) {
        cards.set(key, { ...item, chapterId: chap.id, chapterTitle: chap.title, kind });
      }
    };
    (chap.items || []).forEach((item) => collect(item, "word"));
    (chap.sentences || []).forEach((item) => collect(item, "sentence"));
  });
  return Array.from(cards.values());
}

// Cartões por sessão de revisões vencidas: o restante fica para a sessão seguinte
const DUE_SESSION_LIMIT = 30;

const safeToggle = (typeof window !== "undefined" && window.safeToggle) || _stateModule.safeToggle || function safeToggle(id, isVisible) {
  if (typeof document === "undefined") return null;
  const el = document.getElementById(id);
  if (!el) return null;
  if (isVisible) el.classList.remove("hidden"); else el.classList.add("hidden");
  return el;
};

const safeAlert = (typeof window !== "undefined" && window.safeAlert) || _stateModule.safeAlert || function safeAlert(msg) {
  if (typeof window !== "undefined" && typeof window.alert === "function") window.alert(msg);
  else if (typeof alert === "function") alert(msg);
  else console.warn("[Gamida Alert]:", msg);
};

/** Cartão já agendado que ainda não venceu */
const isEarlyReview = (record, now = Date.now()) => (Number(record.interval) || 0) > 0 && (record.nextReview || 0) > now;

/**
 * Próximo intervalo, em dias, para "Lembrei" e "Fácil".
 * Cartão revisto antes de vencer (o modo Erros repete a lista quantas vezes o aluno quiser)
 * mantém o intervalo: lembrar de novo no mesmo dia não prova que a palavra dura semanas.
 * @param {{interval: number, ef: number, nextReview: number}} record
 * @param {'good'|'easy'} grade
 * @param {number} [now]
 * @returns {number}
 */
function nextInterval(record, grade, now = Date.now()) {
  const interval = Number(record.interval) || 0;
  const ef = Number(record.ef) || 2.5;
  if (interval === 0) return grade === "easy" ? 4 : 1;
  if (isEarlyReview(record, now)) return interval;
  return Math.round(grade === "easy" ? interval * (ef + 0.15) * 1.3 : interval * ef);
}

function openAnkiSession(queue, chapters = AppState.chapters) {
  // A mesma palavra em duas lições em uso: o cartão mostra os sentidos das duas
  const { collectSenses, withSenses } = (typeof window !== "undefined" && window.StateModule) || _stateModule;
  const all = (kind) => collectSenses((chapters || []).flatMap((c) => (c && c[kind]) || []));
  const senses = { word: all("items"), sentence: all("sentences") };
  ankiQueue = queue.map((card) => withSenses(card, senses[card.kind] || senses.word));
  ankiTotalCards = ankiQueue.length;
  ankiStats = { hard: 0, good: 0, easy: 0 };

  if (typeof document !== "undefined") {
    safeToggle("assess-dashboard", false);
    safeToggle("anki-active", true);
  }

  renderAnkiCard();
}

/**
 * Inicia a revisão de Flashcards (Anki)
 * @param {'normal'|'due'|'errors'} [mode] normal: capítulos ativos; due: revisões vencidas de todos os capítulos; errors: termos errados pendentes
 */
function startAnki(mode = "normal") {
  ankiMode = mode === "errors" || mode === "due" ? mode : "normal";

  if (ankiMode === "errors") {
    const errors = shuffleArray(getErrorCards());
    if (errors.length === 0) {
      safeAlert("🎉 Nenhum erro pendente. Continue praticando!");
      return;
    }
    openAnkiSession(errors);
    return;
  }

  if (ankiMode === "due") {
    const due = shuffleArray(getDueCards());
    if (due.length === 0) {
      safeAlert("🎉 Nenhuma revisão vencida. Volte mais tarde ou estude cartões novos no modo Normal.");
      return;
    }
    openAnkiSession(due.slice(0, DUE_SESSION_LIMIT));
    return;
  }

  const now = Date.now();
  let dueCards = [];
  let newCards = [];

  const activeChapterId = AppState.currentChapter?.id || AppState.activeChapterId;
  if (!activeChapterId) {
    safeAlert("Não há capítulos disponíveis para iniciar a revisão.");
    return;
  }
  if (!AppState.currentChapter && activeChapterId && Array.isArray(AppState.chapters)) {
    AppState.currentChapter = AppState.chapters.find((c) => c.id === activeChapterId) || null;
  }

  const getSelFn =
    (typeof window !== "undefined" && typeof window.getSelectedChapters === "function" && window.getSelectedChapters) ||
    (_stateModule && typeof _stateModule.getSelectedChapters === "function" && _stateModule.getSelectedChapters) ||
    null;
  const selectedChaps =
    getSelFn && Array.isArray(AppState.selectedChapterIds) && AppState.selectedChapterIds.length > 1
      ? getSelFn(AppState)
      : (AppState.currentChapter ? [AppState.currentChapter] : []);
  const selectedIdsSet = new Set(selectedChaps.map((c) => c && c.id).filter(Boolean));
  if (activeChapterId && selectedIdsSet.size === 0) selectedIdsSet.add(activeChapterId);

  const orderedChapters =
    AppState.chapterOrder === "desc" && AppState.chapters.length > 1
      ? [...AppState.chapters].reverse()
      : AppState.chapters;

  orderedChapters.filter((chap) => selectedIdsSet.has(chap.id)).forEach((chap) => {
    const processItem = (it, kind) => {
      const entry = {
        ...it,
        chapterId: chap.id,
        chapterTitle: chap.title,
        kind,
      };
      const key = getSRSKey(it);
      const rawTerm = getTerm(it);
      const record = AppState.srs[key] || AppState.srs[rawTerm];
      if (record && record.nextReview <= now) dueCards.push(entry);
      else if (!record) newCards.push(entry);
    };
    (chap.items || []).forEach((i) => processItem(i, "word"));
    (chap.sentences || []).forEach((s) => processItem(s, "sentence"));
  });

  dueCards = Array.from(
    new Map(dueCards.map((w) => [getSRSKey(w), w])).values(),
  );
  newCards = Array.from(
    new Map(newCards.map((w) => [getSRSKey(w), w])).values(),
  );

  dueCards = shuffleArray(dueCards);
  newCards = shuffleArray(newCards);

  const queue = [...dueCards.slice(0, 20), ...newCards.slice(0, 10)];

  if (queue.length === 0) {
    safeAlert(
      "🎉 Você não tem revisões pendentes nem palavras novas nos capítulos ativos. Excelente trabalho!",
    );
    return;
  }

  openAnkiSession(queue, orderedChapters.filter((chap) => selectedIdsSet.has(chap.id)));
}

/**
 * Renderiza o cartão da fila atual
 */
function renderAnkiCard() {
  if (ankiQueue.length === 0) {
    finishAnki();
    return;
  }

  ankiCurrentCard = ankiQueue[0];

  if (typeof document === "undefined") return;
  const counter = document.getElementById("anki-counter");
  if (counter) {
    const prefix = ankiMode === "errors" ? "Erros · " : ankiMode === "due" ? "Vencidas · " : "";
    counter.textContent = `${prefix}Cartão ${ankiTotalCards - ankiQueue.length + 1} de ${ankiTotalCards}`;
  }
  const typeTag = document.getElementById("anki-type-tag");
  if (typeTag) {
    typeTag.textContent = ankiCurrentCard.kind === "word" ? "Palavra" : "Frase";
  }

  const heb = document.getElementById("anki-hebrew");
  if (heb) {
    heb.textContent = getTerm(ankiCurrentCard);
    heb.className = `${AppState.language === "hebrew" ? "hebrew-text" : "greek-text"} text-5xl md:text-7xl font-bold text-white tracking-wide drop-shadow-md pb-6`;
  }
  const translit = document.getElementById("anki-translit");
  if (translit) {
    translit.textContent = ankiCurrentCard.transliteration
      ? `(${ankiCurrentCard.transliteration})`
      : "";
  }
  const translation = document.getElementById("anki-translation");
  if (translation) {
    translation.textContent = glossText(ankiCurrentCard.translations);
  }

  const cardKey = getSRSKey(ankiCurrentCard);
  const rawTerm = getTerm(ankiCurrentCard);
  const record = AppState.srs[cardKey] || AppState.srs[rawTerm] || {
    interval: 0,
    ef: 2.5,
    nextReview: 0,
  };
  const goodInt = nextInterval(record, "good");
  const easyInt = nextInterval(record, "easy");

  const goodEl = document.getElementById("anki-next-good");
  if (goodEl) {
    goodEl.textContent = goodInt + (goodInt === 1 ? " dia" : " dias");
  }
  const easyEl = document.getElementById("anki-next-easy");
  if (easyEl) {
    easyEl.textContent = easyInt + (easyInt === 1 ? " dia" : " dias");
  }

  const isSentenceCard =
    ankiCurrentCard.kind === "sentence" ||
    ankiCurrentCard.type === "Frase" ||
    ankiCurrentCard.type === "Expressão" ||
    (Array.isArray(ankiCurrentCard.tokens) && ankiCurrentCard.tokens.length > 0);
  // Na gramática importada a análise é opcional (SentenceAnalysisModule.hasAnalysis)
  const analysis = typeof window !== "undefined" ? window.SentenceAnalysisModule : null;
  const canAnalyzeCard = isSentenceCard && (!analysis || !analysis.hasAnalysis || analysis.hasAnalysis(ankiCurrentCard));
  safeToggle("btn-anki-analyze", canAnalyzeCard);

  safeToggle("anki-back", false);
  safeToggle("anki-reveal-container", true);
}

/**
 * Abre a análise morfológica da frase atual em exibição no Anki
 */
function openCurrentAnkiSentenceAnalysis() {
  if (!ankiCurrentCard) return;
  if (typeof window !== "undefined" && typeof window.openSentenceAnalysisModal === "function") {
    window.openSentenceAnalysisModal(ankiCurrentCard);
  } else if (
    typeof window !== "undefined" &&
    window.SentenceAnalysisModule &&
    typeof window.SentenceAnalysisModule.openSentenceAnalysisModal === "function"
  ) {
    window.SentenceAnalysisModule.openSentenceAnalysisModal(ankiCurrentCard);
  }
}

/**
 * Revela a resposta do cartão atual
 */
function revealAnki() {
  if (typeof document === "undefined") return;
  safeToggle("anki-reveal-container", false);
  safeToggle("anki-back", true);
}

/**
 * Registra a avaliação do usuário sobre o cartão e recalcula o agendamento
 * @param {'hard'|'good'|'easy'} grade
 */
function answerAnki(grade) {
  if (!ankiCurrentCard) return;
  if (typeof window !== "undefined" && typeof window.recordActivity === "function") window.recordActivity();
  ankiStats[grade]++;
  const cardKey = getSRSKey(ankiCurrentCard);
  const rawTerm = getTerm(ankiCurrentCard);
  const record = AppState.srs[cardKey] || AppState.srs[rawTerm] || {
    interval: 0,
    ef: 2.5,
    nextReview: 0,
    fails: 0,
  };

  if (grade === "hard") {
    record.interval = 0;
    record.ef = Math.max(1.3, (Number(record.ef) || 2.5) - 0.2);
    record.nextReview = Date.now() + 60 * 1000;
    record.fails = (record.fails || 0) + 1;
    record.pendingError = true;
    resetErrorHits(record);
    clearMastery(cardKey);
    ankiQueue.push(ankiCurrentCard);
    ankiTotalCards++;
  } else if (grade === "good") {
    // "Lembrei" não tira da lista de erros: só acertos escritos (recordErrorListHit) ou "Remover"
    record.interval = nextInterval(record, "good");
    record.nextReview =
      Date.now() + record.interval * 24 * 60 * 60 * 1000;
  } else if (grade === "easy") {
    const early = isEarlyReview(record);
    record.interval = nextInterval(record, "easy");
    record.ef = (Number(record.ef) || 2.5) + (early ? 0 : 0.15);
    record.nextReview =
      Date.now() + record.interval * 24 * 60 * 60 * 1000;
  }

  record.reviewedAt = Date.now();
  AppState.srs[cardKey] = record;
  saveSRS();
  refreshReviewBadge();

  ankiQueue.shift();
  renderAnkiCard();
}

/**
 * Finaliza a sessão de flashcards e exibe o resumo de acertos
 */
function finishAnki() {
  if (typeof document === "undefined") return;
  safeToggle("anki-active", false);
  safeToggle("anki-results", true);
  const hard = document.getElementById("anki-res-hard");
  if (hard) hard.textContent = ankiStats.hard;
  const good = document.getElementById("anki-res-good");
  if (good) good.textContent = ankiStats.good;
  const easy = document.getElementById("anki-res-easy");
  if (easy) easy.textContent = ankiStats.easy;
}

// Suporte universal (Browser Global / Node CommonJS)
if (typeof window !== "undefined") {
  window.getSRSKey = getSRSKey;
  window.loadSRS = loadSRS;
  window.saveSRS = saveSRS;
  window.recordSRSError = recordSRSError;
  window.recordErrorListHit = recordErrorListHit;
  window.getErrorCards = getErrorCards;
  window.getDueCards = getDueCards;
  window.getMasterySummary = getMasterySummary;
  window.startAnki = startAnki;
  window.renderAnkiCard = renderAnkiCard;
  window.revealAnki = revealAnki;
  window.answerAnki = answerAnki;
  window.finishAnki = finishAnki;
  window.openCurrentAnkiSentenceAnalysis = openCurrentAnkiSentenceAnalysis;
  window.SRSModule = {
    getSRSKey,
    migrateRetention,
    mergeRetention,
    retentionOf,
    copyRetention,
    saveMastery,
    loadSRS,
    saveSRS,
    recordSRSError,
    getErrorCards,
    getDueCards,
    recordMasteryHit,
    recordErrorListHit,
    isItemMastered,
    getMasterySummary,
    isItemInErrorList,
    removeFromErrorList,
    snapshotRetention,
    restoreRetention,
    isPendingError,
    startAnki,
    renderAnkiCard,
    revealAnki,
    answerAnki,
    finishAnki,
    openCurrentAnkiSentenceAnalysis,
    getAnkiQueue: () => ankiQueue,
    getAnkiCurrentCard: () => ankiCurrentCard,
    getAnkiStats: () => ankiStats,
  };
}
if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    getSRSKey,
    migrateRetention,
    mergeRetention,
    retentionOf,
    copyRetention,
    saveMastery,
    loadSRS,
    saveSRS,
    recordSRSError,
    getErrorCards,
    getDueCards,
    recordMasteryHit,
    recordErrorListHit,
    isItemMastered,
    getMasterySummary,
    isItemInErrorList,
    removeFromErrorList,
    snapshotRetention,
    restoreRetention,
    isPendingError,
    startAnki,
    renderAnkiCard,
    revealAnki,
    answerAnki,
    finishAnki,
    openCurrentAnkiSentenceAnalysis,
    getAnkiQueue: () => ankiQueue,
    getAnkiCurrentCard: () => ankiCurrentCard,
    getAnkiStats: () => ankiStats,
  };
}
})();
