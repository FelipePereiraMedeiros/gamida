/*! Gamida — Copyright (c) 2026 Felipe Pereira Medeiros. Todos os direitos reservados. Software proprietário: uso, cópia, modificação e distribuição sujeitos ao arquivo LICENSE. */
/**
 * ==========================================================================
 * Gamida - Rascunho de gramática (as regras do editor em formulário, sem tela)
 * ==========================================================================
 * O rascunho é um pacote ainda incompleto (grammar-packs.js), com o termo sempre em
 * "term". Campos com "_" são só do editor, e a conferência do pacote os descarta:
 *   _was   grafia que a palavra tinha ao ser aberta, para o progresso não se perder numa troca
 * A tela fica em js/screens/grammar-editor.js.
 */

(function () {
const _req = (path) => (typeof require !== "undefined" ? require(path) : null);
const Packs = (typeof window !== "undefined" && window.GrammarPacks) || _req("./grammar-packs.js");
const State = (typeof window !== "undefined" && window.StateModule) || _req("./state.js");
const loader = () => (typeof window !== "undefined" && window.DataLoader) || _req("../data-loader.js");

// Do aparelho, como os pacotes. O "@" evita a cópia no localStorage (ver DataLoader.storage)
const DRAFT_KEY = "gamida_grammar_pack_draft@1";
const LETTERS = { hebrew: "hebraicas", greek: "gregas" };
const MAX_TRANSLATIONS = 40;

const EMPTY_ENTRY = { term: "", translations: "", transliteration: "", type: "" };

/** Sem marcas de direção invisíveis (vêm do Word e fariam duas palavras iguais parecerem diferentes) */
const cleanText = (value) => String(value || "").replace(/[\u200E\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, "").replace(/\s+/g, " ").trim().normalize("NFC");

const randomPart = () => Math.random().toString(36).slice(2, 7).padEnd(5, "0");

/** Identificador do pacote: do título, mais um trecho sorteado para não coincidir com o de outra pessoa */
function makeId(title) {
  const slug = String(title || "").normalize("NFD").toLowerCase().replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").slice(0, 28).replace(/^-+|-+$/g, "");
  return `${slug || "gramatica"}-${randomPart()}`;
}

function create(language = "hebrew") {
  return { pack: { format: Packs.FORMAT, formatVersion: Packs.FORMAT_VERSION, id: "", language, title: "", author: "", source: "", chapters: [] }, entries: {}, edit: null, open: null, kind: "items", changedAt: 0 };
}

/**
 * Rascunho a partir de uma gramática deste aparelho, com as lições como o aluno as vê
 * (as editadas em JSON inclusive)
 * @param {Object} pack
 * @param {Array<Object>} [chapters]
 */
function fromPack(pack, chapters = pack.chapters) {
  const copy = JSON.parse(JSON.stringify({ ...pack, chapters }));
  copy.chapters = copy.chapters.map(({ id, title, items, sentences, paradigms }) => {
    const open = (list) => (list || []).map(({ hebrew, favorite, order, ...item }) => {
      const term = item.term || hebrew;
      return { ...item, term, _was: term };
    });
    return { id, title, items: open(items), sentences: open(sentences), ...(paradigms ? { paradigms } : {}) };
  });
  return { ...create(), pack: copy, base: fingerprint(pack, chapters) };
}

/** Resumo do conteúdo, para saber se a gramática mudou por fora enquanto o rascunho estava aberto */
function fingerprint(pack, chapters = pack.chapters) {
  const lessons = (chapters || []).map(({ id, title, items, sentences, paradigms }) => [id, title, [...(items || []), ...(sentences || [])].map(({ favorite, ...item }) => item), paradigms]);
  const text = JSON.stringify([pack.title, pack.author, pack.source, lessons]);
  let hash = 0;
  for (let i = 0; i < text.length; i++) hash = (Math.imul(hash, 31) + text.charCodeAt(i)) | 0;
  return `${text.length}:${hash}`;
}

const entryKey = (chapterId, kind) => `${chapterId}:${kind}`;
const hasText = (values) => !!values && !!(cleanText(values.term) || cleanText(values.translations));
const hasEntries = (draft) => draft.pack.chapters.some((c) => c.items.length || c.sentences.length);

/** Lista de traduções escrita uma por linha */
const splitTranslations = (text) => [...new Set(String(text || "").split("\n").map(cleanText).filter(Boolean))];

function entryValues(item) {
  // No formulário entra a lista como foi escrita, com as grafias que as telas de estudo juntam
  const lines = item.translations || [];
  return { term: item.term || "", translations: lines.join("\n"), transliteration: item.transliteration || "", type: item.type || "" };
}

/**
 * Confere uma palavra ou frase do formulário
 * @param {Object} draft
 * @param {{chapter: Object, kind: 'items'|'sentences', index: number|null}} where index null: é nova
 * @returns {Object<string, string>} campo → problema; vazio quando está tudo certo
 */
function entryErrors(draft, { chapter, kind, index }, values) {
  const errors = {};
  const { language } = draft.pack;
  const what = kind === "items" ? "palavra" : "frase";
  const term = cleanText(values.term);
  if (!term) errors.term = `Escreva a ${what} em ${language === "greek" ? "grego" : "hebraico"}.`;
  else if (!Packs.SCRIPT[language].re.test(term)) errors.term = `Aqui não há letras ${LETTERS[language]}. Troque o teclado do aparelho ou cole a ${what}.`;
  else {
    const key = State.canonicalTerm(term);
    const sameAsBefore = index !== null && !!chapter[kind][index] && State.canonicalTerm(chapter[kind][index].term) === key;
    // A que já veio repetida num pacote pode ser editada; o formulário só não cria outra repetição
    if (!sameAsBefore && chapter[kind].some((item) => State.canonicalTerm(item.term) === key)) errors.term = `Esta ${what} já está na lição.`;
  }
  const translations = splitTranslations(values.translations);
  if (!translations.length) errors.translations = "Escreva pelo menos uma tradução.";
  else if (translations.length > MAX_TRANSLATIONS) errors.translations = `São ${translations.length} traduções; o limite é ${MAX_TRANSLATIONS}.`;
  return errors;
}

/** O item com o que está no formulário; o que o formulário não mostra (notas, análise...) continua */
function applyEntry(item, values, kind) {
  const term = cleanText(values.term);
  const next = { ...item, term, translations: splitTranslations(values.translations) };
  ["transliteration", "type"].forEach((field) => {
    const value = cleanText(values[field]);
    if (value) next[field] = value;
    else delete next[field];
  });
  if (kind === "sentences" && item && item.term !== term) delete next.tokens;
  return next;
}

/** Tira a lição e as indicações do pacote que apontavam para ela */
function removeChapter(draft, index) {
  const [gone] = draft.pack.chapters.splice(index, 1);
  const { pack } = draft;
  if (pack.alphabet === gone.id) delete pack.alphabet;
  Object.keys(pack.gates || {}).forEach((kind) => { if (pack.gates[kind] === gone.id) delete pack.gates[kind]; });
  Object.keys(draft.entries).forEach((key) => { if (key.startsWith(`${gone.id}:`)) delete draft.entries[key]; });
}

function newChapter(draft, title) {
  let id;
  do id = `licao_${randomPart()}`; while (draft.pack.chapters.some((c) => c.id === id));
  const chapter = { id, title: cleanText(title), items: [], sentences: [] };
  draft.pack.chapters.push(chapter);
  return chapter;
}

/** Troca o item de lugar com o vizinho; devolve o novo índice */
function move(list, index, step) {
  const to = index + step;
  if (to < 0 || to >= list.length) return index;
  [list[index], list[to]] = [list[to], list[index]];
  return to;
}

/**
 * O que falta para o rascunho virar gramática, em linguagem de formulário
 * @returns {Array<{text: string, field?: string, chapter?: number, kind?: string, index?: number|null}>}
 */
function problems(draft) {
  const { pack } = draft;
  const out = [];
  if (!cleanText(pack.title)) out.push({ text: "Falta o título da gramática.", field: "title" });
  if (!cleanText(pack.author)) out.push({ text: "Falta o autor.", field: "author" });
  if (!cleanText(pack.source)) out.push({ text: "Falta a origem do conteúdo.", field: "source" });
  if (!pack.chapters.length) out.push({ text: "Falta pelo menos uma lição.", field: "new-lesson" });
  pack.chapters.forEach((chapter, c) => {
    const name = `Lição “${chapter.title || c + 1}”`;
    if (!cleanText(chapter.title)) out.push({ text: `A ${c + 1}ª lição está sem título.`, chapter: c, field: "lesson-title" });
    if (!chapter.items.length && !chapter.sentences.length) out.push({ text: `${name}: falta pelo menos uma palavra ou frase.`, chapter: c, kind: "items", index: null, field: "term" });
    ["items", "sentences"].forEach((kind) => {
      const what = kind === "items" ? "palavra" : "frase";
      if (hasText(draft.entries[entryKey(chapter.id, kind)])) out.push({ text: `${name}: há uma ${what} escrita e ainda não acrescentada.`, chapter: c, kind, index: null, field: "term" });
      chapter[kind].forEach((item, index) => {
        const errors = entryErrors(draft, { chapter, kind, index }, entryValues(item));
        Object.keys(errors).forEach((field) => out.push({ text: `${name}, ${index + 1}ª ${what}: ${errors[field]}`, chapter: c, kind, index, field }));
      });
    });
  });
  if (out.length) return out;
  // A conferência do pacote tem a última palavra: é a mesma da importação
  return Packs.validate(withId(draft)).problems.map((text) => ({ text }));
}

/** O pacote com identificador: o da gramática aberta ou um novo, que fica no rascunho */
function withId(draft) {
  if (!draft.pack.id) draft.pack.id = makeId(draft.pack.title);
  return draft.pack;
}

/** Pacote pronto para guardar ou exportar (chame problems() antes) */
function toPack(draft) {
  const { pack } = Packs.validate(withId(draft));
  // A data é de quem guarda, e a ordem das letras sai da posição delas
  delete pack.importedAt;
  return pack;
}

/** Conteúdo do arquivo exportado: o mesmo que a importação lê */
function toFile(pack) {
  return JSON.stringify(pack, (key, value) => (key === "order" ? undefined : value), 2);
}

/** Palavras e frases que mudaram de grafia desde que a gramática foi aberta */
function renamed(draft) {
  const pairs = new Map();
  draft.pack.chapters.forEach((chapter) => [...chapter.items, ...chapter.sentences].forEach((item) => {
    const from = State.canonicalTerm(item._was || "");
    const to = State.canonicalTerm(item.term);
    if (from && from !== to) pairs.set(`${from}\n${to}`, { from, to });
  }));
  return Array.from(pairs.values());
}

/** @returns {Promise<boolean>} false quando não coube no aparelho */
async function save(draft) {
  return (await loader().storage.setItem(DRAFT_KEY, JSON.stringify(draft))) !== false;
}

async function load() {
  try {
    const raw = await loader().storage.getItem(DRAFT_KEY);
    const draft = typeof raw === "string" ? JSON.parse(raw) : raw;
    return draft && draft.pack && Array.isArray(draft.pack.chapters) ? { ...create(), ...draft } : null;
  } catch (err) {
    console.warn("Aviso ao ler o rascunho de gramática:", err);
    return null;
  }
}

const discard = () => loader().storage.removeItem(DRAFT_KEY);

const GrammarDraft = {
  EMPTY_ENTRY, create, fromPack, fingerprint, entryKey, hasText, hasEntries, entryValues, entryErrors, applyEntry,
  newChapter, removeChapter, move, problems, toPack, toFile, renamed, save, load, discard,
};

// Suporte universal (Browser Global / Node CommonJS)
if (typeof window !== "undefined") window.GrammarDraft = GrammarDraft;
if (typeof module !== "undefined" && module.exports) module.exports = GrammarDraft;
})();
