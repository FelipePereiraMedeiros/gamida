/*! Gamida — Copyright (c) 2026 Felipe Pereira Medeiros. Todos os direitos reservados. Software proprietário: uso, cópia, modificação e distribuição sujeitos ao arquivo LICENSE. */
/**
 * ==========================================================================
 * Gamida - Gerenciamento Centralizado de Estado da Aplicação
 * ==========================================================================
 */

(function () {
const APP_VERSION =
  (typeof window !== "undefined" && (window.APP_VERSION || (window.DataLoader && window.DataLoader.VERSION))) ||
  "2.68.0";

/** Registro das gramáticas: lição do alfabeto e chaves do que é de cada uma (grammars.js) */
const grammars = () => (typeof window !== "undefined" && window.GamidaGrammars) || require("./grammars.js");

/**
 * Sanitiza texto contra XSS (injeção de tags e entidades HTML)
 * @param {string} str
 * @returns {string}
 */
function escapeHTML(str) {
  return ((typeof window !== "undefined" && window.GamidaHTML) || require("./html.js")).escapeHTML(str);
}

const AppState = (typeof window !== "undefined" && window.AppState) || {
  language:
    typeof localStorage !== "undefined"
      ? localStorage.getItem("gamida_language") || "hebrew"
      : "hebrew", // 'hebrew' ou 'greek'
  chapters: [],
  currentChapter: null,
  currentQuestionIndex: 0,
  currentQuestion: null,
  exerciseMode: "typing", // 'typing', 'choice', 'sentences'
  alphabetSubmode: "order", // 'order', 'impostors', 'shapes', 'classic'
  score: 0,
  streak: 0,
  totalAnswered: 0,
  correctCount: 0,
  roundMisses: [],
  previousRound: null,
  isPracticeAnswered: false,
  distractorCache: { words: [], sentences: [] },
  srs: {},
  mastery: {},
  survivalHighScore: 0,
  currentTab: "practice",
  isPracticeCumulative: false,
  practiceCategory: "all",
  isVocabCumulative: false,
  vocabCategory: "all",
  selectedChapterIds: [],
  chapterOrder: "asc", // 'asc' (Primeira ➔ Última) ou 'desc' (Última ➔ Primeira)
  mixChapters: false, // na prática, embaralha os itens de todas as lições selecionadas juntos
};

const SimConfig = {
  amount: 25,
  time: 0,
  focus: "mixed", // 'mixed', 'words', 'sentences'
};

/**
 * Extrai o termo ou glifo de um item linguístico (suporta hebraico e grego)
 * @param {Object} item
 * @returns {string}
 */
function getTerm(item) {
  if (!item) return "";
  return item.term || item.hebrew || "";
}

// Sinais usados no lugar do apóstrofo grego (᾽, U+1FBD): aspas retas e curvas, coronis, tonos, agudo
const GREEK_APOSTROPHES = /(?<=\p{Script=Greek})['’ʼ᾿΄´]/gu;

/**
 * Grafia única de um termo: Unicode NFC e um só apóstrofo no grego.
 * É a chave do progresso, para "ἐπί (ἐπ᾽, ἐφ᾿)" e "ἐπί (ἐπ᾽, ἐφ᾽)" serem a mesma palavra.
 * @param {string} term
 * @returns {string}
 */
function canonicalTerm(term) {
  return String(term || "").trim().normalize("NFC").replace(GREEK_APOSTROPHES, "\u1FBD");
}

/**
 * Leva um mapa gravado por termo para a grafia única, juntando os registros da mesma palavra
 * @param {Object} map
 * @param {(a: any, b: any) => any} merge junta dois registros que eram de grafias diferentes
 * @returns {{ map: Object, merged: Array<string> }} merged: chaves que tinham mais de um registro
 */
function unifyTermKeys(map, merge) {
  const out = {};
  const merged = [];
  Object.entries(map && typeof map === "object" ? map : {}).forEach(([key, value]) => {
    const unified = canonicalTerm(key);
    if (Object.prototype.hasOwnProperty.call(out, unified)) {
      out[unified] = merge(out[unified], value);
      merged.push(unified);
    } else {
      out[unified] = value;
    }
  });
  return { map: out, merged };
}

/**
 * Reúne os sentidos de cada termo nas lições abertas: רָעָה é "mal" numa lição e "pastorear"
 * em outra, e com as duas juntas valem os dois.
 * @param {Array<Object>} items palavras (ou frases) de todas as lições em uso
 * @returns {Map<string, {translations: Array<string>, types: Array<string>}>}
 */
function collectSenses(items) {
  const senses = new Map();
  (items || []).forEach((item) => {
    const key = canonicalTerm(getTerm(item));
    if (!key) return;
    if (!senses.has(key)) senses.set(key, { translations: [], types: [] });
    const entry = senses.get(key);
    (Array.isArray(item.translations) ? item.translations : []).forEach((t) => {
      if (!entry.translations.includes(t)) entry.translations.push(t);
    });
    if (item.type && !entry.types.includes(item.type)) entry.types.push(item.type);
  });
  return senses;
}

/**
 * O item com os sentidos que o termo tem nas outras lições em uso, depois dos dele.
 * Sem sentido a mais, devolve o próprio item.
 * @param {Object} item
 * @param {Map} senses resultado de collectSenses
 * @returns {Object}
 */
function withSenses(item, senses) {
  const entry = item && senses.get(canonicalTerm(getTerm(item)));
  const own = item && Array.isArray(item.translations) ? item.translations : [];
  const extra = entry ? entry.translations.filter((t) => !own.includes(t)) : [];
  if (!extra.length) return item;
  const merged = { ...item, translations: [...own, ...extra] };
  // "Substantivo (f) / Verbo": o filtro por classe do dicionário acha a palavra pelas duas
  if (item.type && !isSentenceItem(item)) merged.type = [item.type, ...entry.types.filter((t) => t !== item.type)].join(" / ");
  return merged;
}

/** Uma entrada por termo, com os sentidos de todas as lições em uso */
function uniqueByTerm(items) {
  const senses = collectSenses(items);
  return Array.from(new Map((items || []).map((item) => [getTerm(item), item])).values()).map((item) => withSenses(item, senses));
}

/**
 * Valida a integridade estrutural de um capítulo
 * @param {Object} chapter
 * @returns {boolean}
 */
function isValidChapter(chapter) {
  if (!chapter || typeof chapter !== "object") return false;
  if (typeof chapter.id !== "string" || !chapter.id.trim()) return false;
  if (typeof chapter.title !== "string" || !chapter.title.trim()) return false;
  const collections = [chapter.items, chapter.sentences].filter(Array.isArray);
  if (collections.length === 0) return false;
  const allItems = collections.flat();
  if (allItems.length === 0) return false; // Impede capítulos vazios sem vocabulário
  return allItems.every((item) => {
    const term = item && getTerm(item);
    return (
      item &&
      typeof term === "string" &&
      term.trim() &&
      Array.isArray(item.translations) &&
      item.translations.length > 0 &&
      item.translations.every((translation) => typeof translation === "string")
    );
  });
}

/**
 * Valida se todos os capítulos de uma lista possuem IDs únicos
 * @param {Array} chapters
 * @returns {boolean}
 */
function hasUniqueChapterIds(chapters) {
  if (!Array.isArray(chapters)) return false;
  const ids = chapters.map((chapter) => chapter && chapter.id);
  return ids.every((id, index) => id && ids.indexOf(id) === index);
}

/**
 * Verifica se um capítulo corresponde à Lição do Alfabeto
 * @param {Object|string} chapter
 * @returns {boolean}
 */
function isAlphabetChapter(chapter) {
  if (!chapter) return false;
  if (typeof chapter === "string") return grammars().isAlphabetId(chapter);
  if (grammars().isAlphabetId(chapter.id)) return true;
  // A gramática importada diz qual é a lição do alfabeto; nas outras, o aluno pode ter criado uma pelo título
  if (grammars().active(AppState.language).imported) return false;
  return typeof chapter.title === "string" && chapter.title.toLowerCase().includes("alfabeto");
}

/**
 * Embaralha um array de forma estatisticamente uniforme via algoritmo Fisher-Yates
 * @param {Array} arr
 * @returns {Array} Novo array embaralhado
 */
function shuffleArray(arr) {
  if (!Array.isArray(arr)) return [];
  const newArr = [...arr];
  for (let i = newArr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [newArr[i], newArr[j]] = [newArr[j], newArr[i]];
  }
  return newArr;
}

/**
 * Alterna a visibilidade de um elemento do DOM de forma defensiva
 * @param {string} id
 * @param {boolean} isVisible
 * @returns {HTMLElement|null}
 */
function safeToggle(id, isVisible) {
  if (typeof document === "undefined") return null;
  const el = document.getElementById(id);
  if (!el) return null;
  if (isVisible) {
    el.classList.remove("hidden");
  } else {
    el.classList.add("hidden");
  }
  return el;
}

/**
 * Exibe alertas no navegador ou log de aviso defensivo
 * @param {string} msg
 */
function safeAlert(msg) {
  if (typeof window !== "undefined" && typeof window.alert === "function") {
    window.alert(msg);
  } else if (typeof alert === "function") {
    alert(msg);
  } else {
    console.warn("[Gamida Alert]:", msg);
  }
}

/**
 * Salva a coleção de capítulos da gramática em uso
 * @returns {Promise<boolean>|undefined} false quando não coube no aparelho
 */
function saveChaptersToStorage() {
  if (typeof localStorage === "undefined" && typeof DataLoader === "undefined") return undefined;
  try {
    if (typeof DataLoader !== "undefined" && typeof DataLoader.saveChapters === "function") {
      return DataLoader.saveChapters(AppState.language, AppState.chapters);
    }
    if (typeof localStorage !== "undefined") {
      const scope = grammars().scope(AppState.language);
      localStorage.setItem(`gamida_${scope}_chapters`, JSON.stringify(AppState.chapters));
      localStorage.setItem(`gamida_data_version_${scope}`, APP_VERSION);
    }
  } catch (err) {
    console.warn("Aviso ao salvar capítulos no storage:", err);
  }
  return undefined;
}

/**
 * Constrói o cache de distratores para as questões de múltipla escolha
 */
function buildDistractorCache() {
  let w = [], s = [];
  AppState.chapters.forEach((c) => {
    (c.items || []).forEach((i) => w.push(...(i.translations || [])));
    (c.sentences || []).forEach((st) => s.push(...(st.translations || [])));
  });
  AppState.distractorCache.words = [...new Set(w)];
  AppState.distractorCache.sentences = [...new Set(s)];
}

/** Compara traduções sem acento, pontuação nem observações entre parênteses */
function normalizeGloss(str) {
  return String(str || "")
    .replace(/\(.*?\)/g, "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N} ]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Tradução para exibir numa alternativa: a primeira cadastrada, trocada pela grafia
 * acentuada quando o cadastro traz as duas ("nao" e "não")
 * @param {Array<string>} translations
 * @returns {string}
 */
function preferredGloss(translations) {
  const list = Array.isArray(translations) ? translations.filter((t) => typeof t === "string") : [];
  const first = list[0] || "";
  const strip = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (strip(first) !== first.normalize("NFD")) return first;
  return list.find((t) => t !== first && strip(t).toLowerCase() === first.toLowerCase()) || first;
}

function isSentenceItem(item) {
  return !!item && (item.type === "Frase" || item.type === "Expressão" ||
    (Array.isArray(item.tokens) && item.tokens.length > 0));
}

/**
 * Monta as alternativas da múltipla escolha.
 * Os distratores vêm de outros termos, de preferência da mesma classe gramatical,
 * e nunca compartilham um significado com a resposta: assim só há uma alternativa certa
 * e a classe da palavra deixa de entregar a resposta.
 * @param {Object} question
 * @param {Array<Object>} chapters
 * @param {{direction?: 'forward'|'reverse', count?: number}} [opts]
 *   forward: mostra o termo original, escolhe a tradução; reverse: mostra a tradução, escolhe o termo
 * @returns {Array<{text: string, isCorrect: boolean, term: string, translations: Array<string>}>}
 */
function buildChoiceOptions(question, chapters, opts = {}) {
  if (!question) return [];
  const isReverse = opts.direction === "reverse";
  const count = Number.isFinite(opts.count) ? opts.count : 3;
  const ownTerm = getTerm(question);
  const ownTranslations = Array.isArray(question.translations) ? question.translations : [];
  const ownGlosses = new Set(ownTranslations.map(normalizeGloss));
  const wantsSentences = isSentenceItem(question);
  const category = WORD_CATEGORIES.find((c) => c.match.test(question.type || ""));
  const safeChapters = Array.isArray(chapters) ? chapters : [];
  // Letras só concorrem com letras; o vocabulário não recebe letras como alternativa
  const isLetterQuestion = safeChapters.some(
    (chap) => isAlphabetChapter(chap) && (chap.items || []).some((it) => getTerm(it) === ownTerm),
  );

  const optionOf = (item, isCorrect) => ({
    text: isReverse ? getTerm(item) : preferredGloss(item.translations),
    isCorrect,
    term: getTerm(item),
    translations: [...(item.translations || [])],
    transliteration: item.transliteration || "",
  });

  const seenTexts = new Set([normalizeGloss(isReverse ? ownTerm : ownTranslations[0]) || ownTerm]);
  const sameClass = [];
  const otherClass = [];
  safeChapters.forEach((chap) => {
    if (!chap) return;
    const pool = wantsSentences ? chap.sentences : chap.items;
    if (!wantsSentences && isAlphabetChapter(chap) !== isLetterQuestion) return;
    (pool || []).forEach((item) => {
      const term = getTerm(item);
      const translations = Array.isArray(item.translations) ? item.translations : [];
      if (!term || term === ownTerm || translations.length === 0) return;
      if (translations.some((t) => ownGlosses.has(normalizeGloss(t)))) return;
      const option = optionOf(item, false);
      const textKey = normalizeGloss(option.text) || option.text;
      if (!option.text || seenTexts.has(textKey)) return;
      seenTexts.add(textKey);
      (category && category.match.test(item.type || "") ? sameClass : otherClass).push(option);
    });
  });

  const distractors = [...shuffleArray(sameClass), ...shuffleArray(otherClass)].slice(0, count);
  return shuffleArray([optionOf(question, true), ...distractors]);
}

/**
 * Resume a rodada atual; a comparação só existe entre rodadas do mesmo tamanho
 * @param {Object} [state]
 * @returns {{ total: number, correct: number, wrong: number, accuracy: number, delta: number|null, misses: Array<Object> }}
 */
function getRoundSummary(state = AppState) {
  const total = state.totalAnswered || 0;
  const correct = state.correctCount || 0;
  const previous = state.previousRound;
  return {
    total,
    correct,
    wrong: total - correct,
    accuracy: total > 0 ? Math.round((correct / total) * 100) : 0,
    delta: previous && previous.total === total ? correct - previous.correct : null,
    misses: [...(state.roundMisses || [])],
  };
}

/**
 * Guarda o resultado da rodada para comparação e zera os contadores de rodada
 * @param {Object} [state]
 */
function startNewRound(state = AppState) {
  state.previousRound = { total: state.totalAnswered || 0, correct: state.correctCount || 0 };
  state.totalAnswered = 0;
  state.correctCount = 0;
  state.roundMisses = [];
}

/**
 * Zera as estatísticas da sessão atual
 */
function resetStats() {
  AppState.score = 0;
  AppState.streak = 0;
  AppState.totalAnswered = 0;
  AppState.correctCount = 0;
  AppState.roundMisses = [];
  AppState.previousRound = null;
  AppState.isPracticeAnswered = false;
  updateStatsUI();

  if (typeof document !== "undefined") {
    const alphaScore = document.getElementById("alphabet-score-indicator");
    const alphaProgress = document.getElementById("alphabet-progress-indicator");
    const alphaCombo = document.getElementById("alphabet-combo-badge");
    if (alphaScore) alphaScore.textContent = "⭐ Pontos: 0";
    if (alphaProgress) alphaProgress.textContent = "Streak: 0";
    if (alphaCombo) alphaCombo.classList.add("hidden");
  }
}

/**
 * Atualiza os indicadores de pontuação, sequência e precisão na barra superior
 */
function updateStatsUI() {
  if (typeof document === "undefined") return;
  const streakEl = document.getElementById("stat-streak");
  const scoreEl = document.getElementById("stat-score");
  const accEl = document.getElementById("stat-accuracy");

  if (streakEl) streakEl.textContent = AppState.streak;
  if (scoreEl) scoreEl.textContent = AppState.score;
  if (accEl) {
    const acc =
      AppState.totalAnswered > 0
        ? Math.round((AppState.correctCount / AppState.totalAnswered) * 100)
        : 100;
    accEl.textContent = `${acc}%`;
  }
}

const WORD_CATEGORIES = [
  { id: "substantivo", label: "Substantivos", match: /substantivo/i },
  { id: "verbo", label: "Verbos", match: /verbo/i },
  { id: "adjetivo", label: "Adjetivos", match: /adjetivo/i },
  { id: "preposicao", label: "Preposições", match: /preposi[cç][aã]o/i },
  { id: "pronome", label: "Pronomes", match: /pronome/i },
  { id: "adverbio", label: "Advérbios", match: /adv[eé]rbio/i },
  { id: "conjuncao", label: "Conjunções", match: /conjun[cç][aã]o/i },
  { id: "artigo", label: "Artigos", match: /artigo/i },
  { id: "particula", label: "Partículas", match: /part[ií]cula/i },
  { id: "numeral", label: "Numerais", match: /numeral/i },
  { id: "nome_proprio", label: "Nomes Próprios", match: /nome pr[oó]prio|nome divino/i },
  { id: "interjeicao", label: "Interjeições", match: /interjei[cç][aã]o/i },
];

/**
 * Verifica se um item de vocabulário pertence à categoria gramatical especificada
 * @param {Object} item
 * @param {string} categoryId
 * @returns {boolean}
 */
function matchItemCategory(item, categoryId) {
  if (!categoryId || categoryId === "all") return true;
  if (categoryId === "favorites") return !!item?.favorite;
  const cat = WORD_CATEGORIES.find((c) => c.id === categoryId);
  if (!cat) return true;
  return cat.match.test(item?.type || "");
}

/**
 * Retorna a lista de capítulos selecionados para prática ou dicionário,
 * respeitando a seleção específica (selectedChapterIds) e a ordenação ('asc' ou 'desc').
 * @param {Object} [state]
 * @param {Object} [options]
 * @returns {Array<Object>}
 */
function getSelectedChapters(state = AppState, options = {}) {
  if (!state) return [];
  const chapters = Array.isArray(state.chapters) ? state.chapters : [];
  const forVocab = !!options.forVocab;
  const order = options.order || state.chapterOrder || "asc";

  let result = [];
  const isCumulFlag = forVocab ? !!state.isVocabCumulative : !!state.isPracticeCumulative;
  const hasCustomSelection =
    Array.isArray(state.selectedChapterIds) &&
    state.selectedChapterIds.length > 0 &&
    (!state._syncedChapterId || !state.currentChapter || state._syncedChapterId === state.currentChapter.id) &&
    (forVocab
      ? (state._syncedVocabCumulative === undefined || state._syncedVocabCumulative === isCumulFlag)
      : (state._syncedCumulative === undefined || state._syncedCumulative === isCumulFlag));

  if (hasCustomSelection && chapters.length > 0) {
    const selectedSet = new Set(state.selectedChapterIds);
    result = chapters.filter((c) => c && selectedSet.has(c.id));
    if (result.length > 1) {
      result = result.filter((c) => !isAlphabetChapter(c));
    }
  }

  if (result.length === 0) {
    const activeChapterId = state.currentChapter?.id;
    const activeIdx = chapters.findIndex((c) => c && c.id === activeChapterId);

    if (isCumulFlag && chapters.length > 0) {
      let cumulativeChapters = chapters.slice(
        0,
        activeIdx >= 0 ? activeIdx + 1 : chapters.length,
      );
      if (activeIdx > 0) {
        cumulativeChapters = cumulativeChapters.filter((c) => !isAlphabetChapter(c));
      }
      result = cumulativeChapters;
    } else if (state.currentChapter) {
      result = [state.currentChapter];
    } else if (chapters.length > 0) {
      result = [chapters[0]];
    }
  }

  result = standaloneSpecial(result, state.currentChapter);

  if (order === "desc" && result.length > 1) {
    result = [...result].reverse();
  }

  return result;
}

/**
 * Lições especiais (um modo à parte, como foi o "Estudo para exame") ficam sozinhas: aberta, só ela;
 * numa seleção de várias lições, ficam de fora
 * @param {Array<Object>} list
 * @param {Object} [current]
 * @returns {Array<Object>}
 */
function standaloneSpecial(list, current) {
  if (!Array.isArray(list) || list.length < 2 || !list.some((c) => c && c.special)) return list;
  if (current && current.special && list.includes(current)) return [current];
  const regular = list.filter((c) => c && !c.special);
  return regular.length ? regular : list;
}

/**
 * Define explicitamente os IDs de capítulos selecionados para prática e persiste no localStorage
 * @param {Array<string>} chapterIds
 * @param {Object} [state]
 * @returns {Array<Object>}
 */
function setSelectedChapters(chapterIds, state = AppState) {
  if (!state) return [];
  const chapters = Array.isArray(state.chapters) ? state.chapters : [];
  const validIds = Array.isArray(chapterIds)
    ? chapterIds.filter((id) => chapters.some((c) => c && c.id === id))
    : [];

  let finalIds = [...new Set(validIds)];
  // Várias lições marcadas: as especiais (exame) não entram, para a lição atual não virar o exame
  if (finalIds.length > 1) {
    const regular = finalIds.filter((id) => !(chapters.find((c) => c && c.id === id) || {}).special);
    if (regular.length) finalIds = regular;
  }
  if (finalIds.length > 1) {
    const nonAlpha = finalIds.filter((id) => {
      const ch = chapters.find((c) => c && c.id === id);
      return ch && !isAlphabetChapter(ch);
    });
    if (nonAlpha.length > 0) {
      finalIds = nonAlpha;
    }
  }

  if (finalIds.length === 0) {
    if (state.currentChapter && state.currentChapter.id) {
      finalIds = [state.currentChapter.id];
    } else if (chapters[0] && chapters[0].id) {
      finalIds = [chapters[0].id];
    }
  }

  // Ordena os IDs na ordem canônica dos capítulos
  const canonicalOrderIds = chapters
    .filter((c) => c && finalIds.includes(c.id))
    .map((c) => c.id);

  state.selectedChapterIds = canonicalOrderIds;

  // Atualiza currentChapter para o último capítulo selecionado na ordem canônica
  if (canonicalOrderIds.length > 0) {
    const primaryId = canonicalOrderIds[canonicalOrderIds.length - 1];
    const found = chapters.find((c) => c && c.id === primaryId);
    if (found) {
      state.currentChapter = found;
      state.activeChapterId = found.id;
    }
  }

  state._syncedChapterId = state.currentChapter?.id || null;
  state._syncedCumulative = !!state.isPracticeCumulative;
  state._syncedVocabCumulative = !!state.isVocabCumulative;

  if (typeof localStorage !== "undefined" && state.language) {
    try {
      localStorage.setItem(
        `gamida_selectedChaps_${grammars().scope(state.language)}`,
        JSON.stringify(state.selectedChapterIds),
      );
      if (state.currentChapter?.id) {
        localStorage.setItem(`gamida_lastChap_${grammars().scope(state.language)}`, state.currentChapter.id);
      }
    } catch (err) {
      console.warn("Aviso ao salvar seleção de capítulos no localStorage:", err);
    }
  }

  return getSelectedChapters(state);
}

/**
 * Alterna (marca/desmarca) um capítulo específico na seleção de prática
 * @param {string} chapterId
 * @param {Object} [state]
 * @returns {Array<Object>}
 */
function toggleChapterSelection(chapterId, state = AppState) {
  if (!state || !chapterId) return getSelectedChapters(state);
  const chapters = Array.isArray(state.chapters) ? state.chapters : [];
  const targetChap = chapters.find((c) => c && c.id === chapterId);
  if (!targetChap) return getSelectedChapters(state);

  // Se clicou no capítulo do Alfabeto (Lição 1), seleciona exclusivamente ele
  if (isAlphabetChapter(targetChap)) {
    state.isPracticeCumulative = false;
    state.isVocabCumulative = false;
    return setSelectedChapters([chapterId], state);
  }

  const currentSelected = getSelectedChapters(state).map((c) => c.id);
  let nextIds = currentSelected.filter((id) => {
    const ch = chapters.find((c) => c && c.id === id);
    return ch && !isAlphabetChapter(ch);
  });

  if (nextIds.includes(chapterId)) {
    if (nextIds.length > 1) {
      nextIds = nextIds.filter((id) => id !== chapterId);
    }
  } else {
    nextIds.push(chapterId);
  }

  state.isPracticeCumulative = nextIds.length > 1;
  state.isVocabCumulative = nextIds.length > 1;
  return setSelectedChapters(nextIds, state);
}

/**
 * Marca todos os capítulos de vocabulário ou, se já estiverem todos marcados,
 * desmarca-os mantendo o primeiro, pois a sessão precisa de ao menos um capítulo
 * @param {Object} [state]
 * @returns {Array<Object>}
 */
function toggleAllChapterSelection(state = AppState) {
  if (!state) return [];
  const chapters = Array.isArray(state.chapters) ? state.chapters : [];
  const vocabIds = chapters.filter((c) => c && !isAlphabetChapter(c) && !c.special).map((c) => c.id);
  if (vocabIds.length === 0) return getSelectedChapters(state);

  const selectedIds = new Set(getSelectedChapters(state).map((c) => c.id));
  const allSelected = vocabIds.every((id) => selectedIds.has(id));
  const nextIds = allSelected ? [vocabIds[0]] : vocabIds;

  state.isPracticeCumulative = nextIds.length > 1;
  state.isVocabCumulative = nextIds.length > 1;
  return setSelectedChapters(nextIds, state);
}

/**
 * Define a direção de ordenação dos capítulos ('asc': Primeira ➔ Última, 'desc': Última ➔ Primeira)
 * @param {'asc'|'desc'} order
 * @param {Object} [state]
 * @returns {'asc'|'desc'}
 */
/**
 * Liga ou desliga a mistura das lições na prática: com várias lições, as palavras
 * (ou frases) de todas são embaralhadas juntas em vez de seguir lição por lição
 * @param {boolean} on
 * @param {Object} [state]
 * @returns {boolean}
 */
function setMixChapters(on, state = AppState) {
  if (!state) return false;
  state.mixChapters = !!on;
  if (typeof localStorage !== "undefined" && state.language) {
    try {
      localStorage.setItem(`gamida_mixChapters_${grammars().scope(state.language)}`, state.mixChapters ? "1" : "0");
    } catch (err) {
      console.warn("Aviso ao salvar a mistura das lições no localStorage:", err);
    }
  }
  return state.mixChapters;
}

function setChapterOrder(order, state = AppState) {
  if (!state) return "asc";
  const normalized = order === "desc" ? "desc" : "asc";
  state.chapterOrder = normalized;
  if (typeof localStorage !== "undefined" && state.language) {
    try {
      localStorage.setItem(`gamida_chapterOrder_${grammars().scope(state.language)}`, normalized);
    } catch (err) {
      console.warn("Aviso ao salvar ordenação de capítulos no localStorage:", err);
    }
  }
  return normalized;
}

/**
 * Extrai as categorias disponíveis para a prática com base nos capítulos selecionados
 * @param {Object} [state]
 * @returns {{ total: number, categories: Array<{ id: string, label: string, count: number }> }}
 */
function getAvailablePracticeCategories(state = AppState) {
  let pool = [];
  const selectedChapters = getSelectedChapters(state, { forVocab: false });
  selectedChapters.forEach((chap) => {
    (chap?.items || []).forEach((item) => pool.push(item));
  });

  // Deduplica itens por termo único
  pool = uniqueByTerm(pool);

  const available = [];
  WORD_CATEGORIES.forEach((cat) => {
    const count = pool.filter((item) => cat.match.test(item?.type || "")).length;
    if (count > 0) {
      available.push({ ...cat, count });
    }
  });

  return { total: pool.length, categories: available };
}

/**
 * Extrai as categorias disponíveis para o dicionário com base nos capítulos selecionados
 * Retorna contagem de palavras, frases, favoritos e categorias gramaticais de palavras
 * @param {Object} [state]
 * @returns {{ totalItems: number, totalWords: number, totalSentences: number, totalFavorites: number, categories: Array<{ id: string, label: string, count: number }> }}
 */
function getAvailableVocabCategories(state = AppState) {
  let wordsPool = [];
  let sentencesPool = [];
  const selectedChapters = getSelectedChapters(state, { forVocab: true });

  selectedChapters.forEach((chap) => {
    (chap?.items || []).forEach((item) => wordsPool.push(item));
    (chap?.sentences || []).forEach((s) => sentencesPool.push(s));
  });

  // Deduplica palavras por termo único
  wordsPool = uniqueByTerm(wordsPool);
  // Deduplica frases por termo único
  sentencesPool = uniqueByTerm(sentencesPool);

  const categories = [];
  WORD_CATEGORIES.forEach((cat) => {
    const count = wordsPool.filter((item) => cat.match.test(item?.type || "")).length;
    if (count > 0) {
      categories.push({ ...cat, count });
    }
  });

  const totalFavorites = [...wordsPool, ...sentencesPool].filter((item) => !!item?.favorite).length;

  return {
    totalItems: wordsPool.length + sentencesPool.length,
    totalWords: wordsPool.length,
    totalSentences: sentencesPool.length,
    totalFavorites,
    categories,
  };
}

// Suporte universal (Browser Global / Node CommonJS)
if (typeof window !== "undefined") {
  window.APP_VERSION = APP_VERSION;
  window.escapeHTML = escapeHTML;
  window.AppState = AppState;
  window.SimConfig = SimConfig;
  window.WORD_CATEGORIES = WORD_CATEGORIES;
  window.matchItemCategory = matchItemCategory;
  window.getSelectedChapters = getSelectedChapters;
  window.setSelectedChapters = setSelectedChapters;
  window.toggleChapterSelection = toggleChapterSelection;
  window.toggleAllChapterSelection = toggleAllChapterSelection;
  window.setChapterOrder = setChapterOrder;
  window.setMixChapters = setMixChapters;
  window.getAvailablePracticeCategories = getAvailablePracticeCategories;
  window.getAvailableVocabCategories = getAvailableVocabCategories;
  window.getTerm = getTerm;
  window.canonicalTerm = canonicalTerm;
  window.unifyTermKeys = unifyTermKeys;
  window.collectSenses = collectSenses;
  window.withSenses = withSenses;
  window.uniqueByTerm = uniqueByTerm;
  window.isValidChapter = isValidChapter;
  window.hasUniqueChapterIds = hasUniqueChapterIds;
  window.isAlphabetChapter = isAlphabetChapter;
  window.shuffleArray = shuffleArray;
  window.safeToggle = safeToggle;
  window.safeAlert = safeAlert;
  window.saveChaptersToStorage = saveChaptersToStorage;
  window.buildDistractorCache = buildDistractorCache;
  window.buildChoiceOptions = buildChoiceOptions;
  window.preferredGloss = preferredGloss;
  window.resetStats = resetStats;
  window.getRoundSummary = getRoundSummary;
  window.startNewRound = startNewRound;
  window.updateStatsUI = updateStatsUI;
  window.StateModule = {
    canonicalTerm,
    unifyTermKeys,
    collectSenses,
    withSenses,
    uniqueByTerm,
    APP_VERSION,
    escapeHTML,
    AppState,
    SimConfig,
    WORD_CATEGORIES,
    matchItemCategory,
    getSelectedChapters,
    setSelectedChapters,
    toggleChapterSelection,
    toggleAllChapterSelection,
    setChapterOrder,
    setMixChapters,
    getAvailablePracticeCategories,
    getAvailableVocabCategories,
    getTerm,
    isValidChapter,
    hasUniqueChapterIds,
    isAlphabetChapter,
    shuffleArray,
    safeToggle,
    safeAlert,
    saveChaptersToStorage,
    buildDistractorCache,
    buildChoiceOptions,
    preferredGloss,
    resetStats,
    getRoundSummary,
    startNewRound,
    updateStatsUI,
  };
}
if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    APP_VERSION,
    escapeHTML,
    AppState,
    SimConfig,
    WORD_CATEGORIES,
    matchItemCategory,
    getSelectedChapters,
    setSelectedChapters,
    toggleChapterSelection,
    toggleAllChapterSelection,
    setChapterOrder,
    setMixChapters,
    getAvailablePracticeCategories,
    getAvailableVocabCategories,
    getTerm,
    canonicalTerm,
    unifyTermKeys,
    collectSenses,
    withSenses,
    uniqueByTerm,
    isValidChapter,
    hasUniqueChapterIds,
    isAlphabetChapter,
    shuffleArray,
    safeToggle,
    safeAlert,
    saveChaptersToStorage,
    buildDistractorCache,
    buildChoiceOptions,
    preferredGloss,
    resetStats,
    getRoundSummary,
    startNewRound,
    updateStatsUI,
  };
}
})();
