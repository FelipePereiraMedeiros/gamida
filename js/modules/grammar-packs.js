/*! Gamida — Copyright (c) 2026 Felipe Pereira Medeiros. Todos os direitos reservados. Software proprietário: uso, cópia, modificação e distribuição sujeitos ao arquivo LICENSE. */
/**
 * ==========================================================================
 * Gamida - Pacotes de gramática (importar, conferir, excluir)
 * ==========================================================================
 * O aluno ou o professor pode trazer uma gramática em um arquivo JSON. Este
 * módulo confere o arquivo, copia só os campos conhecidos (o resto é descartado),
 * guarda o conteúdo no aparelho (IndexedDB) e a ficha no registro
 * (GamidaGrammars). Formato e exemplo em docs/gramaticas.md.
 *
 * O pacote fica só no aparelho e no arquivo de perfil de quem o usa.
 */

(function () {
const _req = (path) => (typeof require !== "undefined" ? require(path) : null);
const Grammars = (typeof window !== "undefined" && window.GamidaGrammars) || _req("./grammars.js");
const loader = () => (typeof window !== "undefined" && window.DataLoader) || _req("../data-loader.js");
const State = () => (typeof window !== "undefined" && window.StateModule) || _req("./state.js");

const FORMAT = "gamida-grammar";
const FORMAT_VERSION = 1;
const MAX_BYTES = 5 * 1024 * 1024;
const MAX_CHAPTERS = 200;
const MAX_ENTRIES = 1000; // palavras, frases ou tabelas por lição
const MAX_TEXT = 2000;
const MAX_TITLE = 160;
const MAX_PROBLEMS = 6;

const CHAPTER_ID_RE = /^[A-Za-z0-9][\w-]{0,59}$/;
const SCRIPT = {
  hebrew: { re: /[\u05D0-\u05EA\uFB1D-\uFB4F]/, name: "hebraicas" },
  greek: { re: /[\u0370-\u03FF\u1F00-\u1FFF]/, name: "gregas" },
};
// Pontos que o guardião das Crônicas pergunta em cada idioma
const GATES = { hebrew: ["pessoa", "tronco"], greek: ["pessoa", "tempo", "caso"] };

const contentKey = (id) => `gamida_grammar_pack@${id}`;

/* ---------------- conferência ---------------- */

/**
 * Confere um pacote e devolve uma cópia só com os campos conhecidos
 * @param {any} raw
 * @returns {{ pack: Object|null, problems: Array<string>, ignored: Array<string> }}
 *   ignored: campos que o Gamida não conhece e deixou de fora (um nome escrito errado aparece aqui)
 */
function validate(raw) {
  const problems = [];
  const ignored = new Set();
  const fail = (message) => { problems.push(message); };
  const isObject = (v) => !!v && typeof v === "object" && !Array.isArray(v);
  const done = (pack) => ({ pack: problems.length ? null : pack, problems, ignored: [...ignored] });

  /** Texto opcional ou obrigatório, com limite de tamanho */
  const text = (obj, key, where, { required = false, max = MAX_TEXT } = {}) => {
    const value = obj[key];
    if (value === undefined || value === null || value === "") {
      if (required) fail(`${where}: falta "${key}".`);
      return undefined;
    }
    if (typeof value !== "string") {
      fail(`${where}: "${key}" precisa ser um texto entre aspas.`);
      return undefined;
    }
    const clean = value.trim();
    if (!clean && required) fail(`${where}: "${key}" está vazio.`);
    if (clean.length > max) fail(`${where}: "${key}" passa de ${max} caracteres.`);
    return clean || undefined;
  };
  /** Copia os textos opcionais que existirem */
  const copyTexts = (from, to, keys, where) => keys.forEach((key) => {
    const value = text(from, key, where);
    if (value !== undefined) to[key] = value;
  });
  const listOf = (obj, key, where, max = MAX_ENTRIES) => {
    const value = obj[key];
    if (value === undefined || value === null) return [];
    if (!Array.isArray(value)) {
      fail(`${where}: "${key}" precisa ser uma lista [ ].`);
      return [];
    }
    if (value.length > max) {
      fail(`${where}: "${key}" tem ${value.length} itens; o limite é ${max}.`);
      return [];
    }
    return value;
  };
  const noteUnknown = (obj, known) => Object.keys(obj).forEach((key) => {
    if (!known.includes(key) && !key.startsWith("_") && key !== "favorite") ignored.add(key.slice(0, 40));
  });

  if (!isObject(raw)) return done(fail("O arquivo não é um pacote de gramática (deveria começar com { )."));
  if (raw.format !== FORMAT) return done(fail(`Falta "format": "${FORMAT}". Este arquivo não é um pacote de gramática do Gamida.`));
  if (!Number.isInteger(raw.formatVersion) || raw.formatVersion < 1) return done(fail('"formatVersion" precisa ser o número 1.'));
  if (raw.formatVersion > FORMAT_VERSION) return done(fail("O pacote é de uma versão mais nova do Gamida. Atualize o aplicativo."));
  noteUnknown(raw, ["format", "formatVersion", "id", "language", "title", "author", "publisher", "source", "alphabet", "gates", "chapters", "importedAt"]);

  const where = "Pacote";
  const id = text(raw, "id", where, { required: true, max: 40 });
  if (id && !Grammars.ID_RE.test(id)) fail('Pacote: "id" aceita só letras minúsculas sem acento, números e hífen (de 2 a 40).');
  if (id && Grammars.BUILT_IN.some((g) => g.id === id)) fail(`Pacote: o id "${id}" é de uma gramática do próprio Gamida. Escolha outro.`);
  if (!Grammars.LANGUAGES.includes(raw.language)) {
    fail('Pacote: "language" precisa ser "hebrew" (hebraico) ou "greek" (grego).');
    return done(null);
  }
  const pack = { format: FORMAT, formatVersion: FORMAT_VERSION, id, language: raw.language };
  pack.title = text(raw, "title", where, { required: true, max: MAX_TITLE });
  pack.author = text(raw, "author", where, { required: true, max: MAX_TITLE });
  const publisher = text(raw, "publisher", where, { max: MAX_TITLE });
  if (publisher) pack.publisher = publisher;
  pack.source = text(raw, "source", where, { required: true, max: 400 });

  const script = SCRIPT[pack.language];
  const termField = pack.language === "hebrew" ? "hebrew" : "term";

  /** Palavra ou frase: o termo no alfabeto do idioma e pelo menos uma tradução */
  const entry = (item, at) => {
    if (!isObject(item)) {
      fail(`${at}: precisa ser um objeto { }.`);
      return null;
    }
    const term = text(item, item.term !== undefined ? "term" : item.hebrew !== undefined ? "hebrew" : "term", at, { required: true });
    if (term && !script.re.test(term)) fail(`${at}: o termo "${term.slice(0, 30)}" não tem letras ${script.name}.`);
    const translations = [];
    if (!Array.isArray(item.translations) || item.translations.length === 0) {
      fail(`${at}: "translations" precisa ser uma lista com pelo menos uma tradução.`);
    } else if (item.translations.length > 40) {
      fail(`${at}: mais de 40 traduções.`);
    } else {
      item.translations.forEach((t) => {
        if (typeof t !== "string" || !t.trim()) fail(`${at}: há uma tradução vazia ou que não é texto.`);
        else if (t.length > MAX_TEXT) fail(`${at}: há uma tradução com mais de ${MAX_TEXT} caracteres.`);
        else if (!translations.includes(t.trim())) translations.push(t.trim());
      });
    }
    const out = { [termField]: term, translations };
    copyTexts(item, out, ["transliteration", "type", "notes"], at);
    return out;
  };

  const word = (item, at) => {
    const out = entry(item, at);
    if (!out) return null;
    noteUnknown(item, ["term", "hebrew", "translations", "transliteration", "type", "notes", "name", "sound", "uppercase"]);
    copyTexts(item, out, ["name", "sound", "uppercase"], at);
    return out;
  };

  const token = (tok, at, index) => {
    if (!isObject(tok)) {
      fail(`${at}: precisa ser um objeto { }.`);
      return null;
    }
    noteUnknown(tok, ["index", "text", "transliteration", "lemma", "composite", "word_class", "syntax_role", "inflection", "context_meaning", "notes", "parts"]);
    const out = { index: index + 1, text: text(tok, "text", at, { required: true }) };
    copyTexts(tok, out, ["transliteration", "lemma", "word_class", "syntax_role", "inflection", "context_meaning", "notes"], at);
    const parts = listOf(tok, "parts", at, 20).map((part, i) => {
      const partAt = `${at}, parte ${i + 1}`;
      if (!isObject(part)) {
        fail(`${partAt}: precisa ser um objeto { }.`);
        return null;
      }
      noteUnknown(part, ["segment", "transliteration", "type", "meaning", "phonetics", "inflection"]);
      const outPart = { segment: text(part, "segment", partAt, { required: true }) };
      copyTexts(part, outPart, ["transliteration", "type", "meaning", "phonetics", "inflection"], partAt);
      return outPart;
    });
    out.composite = parts.length > 1;
    if (parts.length) out.parts = parts;
    return out;
  };

  const sentence = (item, at, defaultId) => {
    const out = entry(item, at);
    if (!out) return null;
    noteUnknown(item, ["id", "term", "hebrew", "translations", "transliteration", "type", "notes", "syntax_type", "tokens"]);
    out.id = text(item, "id", at, { max: 80 }) || defaultId;
    out.type = /^express/i.test(out.type || "") ? "Expressão" : "Frase";
    copyTexts(item, out, ["syntax_type"], at);
    const tokens = listOf(item, "tokens", at, 200).map((tok, i) => token(tok, `${at}, palavra ${i + 1} da análise`, i));
    if (tokens.length) out.tokens = tokens;
    return out;
  };

  const paradigm = (item, at) => {
    if (!isObject(item)) {
      fail(`${at}: precisa ser um objeto { }.`);
      return null;
    }
    noteUnknown(item, ["type", "title", "headers", "rows", "level", "concept", "elements"]);
    const out = { type: item.type, title: text(item, "title", at, { required: true, max: MAX_TITLE }) };
    if (item.type === "table") {
      const cells = (row, rowAt) => {
        if (!Array.isArray(row) || !row.length || row.length > 20 || row.some((c) => typeof c !== "string" || c.length > MAX_TEXT)) {
          fail(`${rowAt}: precisa ser uma lista de 1 a 20 textos.`);
          return [];
        }
        return row.slice();
      };
      out.headers = cells(item.headers, `${at}, "headers"`);
      out.rows = listOf(item, "rows", at, 100).map((row, i) => cells(row, `${at}, linha ${i + 1}`));
      if (!out.rows.length) fail(`${at}: a tabela não tem linhas ("rows").`);
      if (item.level === "consulta") out.level = "consulta";
    } else if (item.type === "diagram") {
      copyTexts(item, out, ["concept"], at);
      out.elements = listOf(item, "elements", at, 40).map((el, i) => {
        const elAt = `${at}, elemento ${i + 1}`;
        if (!isObject(el)) {
          fail(`${elAt}: precisa ser um objeto { }.`);
          return null;
        }
        return { term: text(el, "term", elAt, { required: true }), spatial_relation: text(el, "spatial_relation", elAt, { required: true }) };
      });
      if (!out.elements.length) fail(`${at}: o grafo não tem elementos ("elements").`);
    } else {
      fail(`${at}: "type" precisa ser "table" ou "diagram".`);
    }
    return out;
  };

  const rawChapters = listOf(raw, "chapters", where, MAX_CHAPTERS);
  if (!rawChapters.length && !problems.length) fail('Pacote: falta "chapters", a lista de lições.');
  const ids = new Set();
  pack.chapters = rawChapters.map((chap, c) => {
    if (problems.length >= MAX_PROBLEMS) return null;
    if (!isObject(chap)) {
      fail(`Lição ${c + 1}: precisa ser um objeto { }.`);
      return null;
    }
    noteUnknown(chap, ["id", "title", "items", "sentences", "paradigms"]);
    const chapId = text(chap, "id", `Lição ${c + 1}`, { required: true, max: 60 });
    const at = `Lição ${c + 1}${chapId ? ` (${chapId.slice(0, 30)})` : ""}`;
    if (chapId) {
      // "constructor" e parecidos são nomes internos do JavaScript: como chave de mapa, confundem o programa
      if (!CHAPTER_ID_RE.test(chapId) || chapId in {}) fail(`${at}: "id" aceita só letras sem acento, números, hífen e sublinhado.`);
      else if (ids.has(chapId)) fail(`${at}: o id se repete em outra lição.`);
      ids.add(chapId);
    }
    const out = { id: chapId, title: text(chap, "title", at, { required: true, max: MAX_TITLE }) };
    out.items = listOf(chap, "items", at).map((item, i) => word(item, `${at}, palavra ${i + 1}`));
    out.sentences = listOf(chap, "sentences", at).map((item, i) => sentence(item, `${at}, frase ${i + 1}`, `${chapId}_f${i + 1}`));
    const sentenceIds = out.sentences.map((s) => s && s.id);
    if (new Set(sentenceIds).size !== sentenceIds.length) fail(`${at}: há duas frases com o mesmo "id".`);
    const paradigms = listOf(chap, "paradigms", at, 100).map((item, i) => paradigm(item, `${at}, tabela ${i + 1}`));
    if (paradigms.length) out.paradigms = paradigms;
    if (!out.items.length && !out.sentences.length) fail(`${at}: a lição não tem palavras ("items") nem frases ("sentences").`);
    return out;
  });

  const alphabet = text(raw, "alphabet", where, { max: 60 });
  if (alphabet) {
    if (!ids.has(alphabet)) {
      fail(`Pacote: "alphabet" aponta para a lição "${alphabet.slice(0, 40)}", que não existe em "chapters".`);
    } else {
      pack.alphabet = alphabet;
      // Os jogos do alfabeto perguntam a ordem das letras: vale a ordem em que elas vêm no pacote
      const chapter = pack.chapters.find((c) => c && c.id === alphabet);
      (chapter ? chapter.items : []).forEach((item, i) => { if (item) item.order = i + 1; });
    }
  }
  if (raw.gates !== undefined && raw.gates !== null) {
    if (!isObject(raw.gates)) {
      fail('Pacote: "gates" precisa ser um objeto { }.');
    } else {
      pack.gates = {};
      Object.keys(raw.gates).forEach((kind) => {
        if (!GATES[pack.language].includes(kind)) fail(`Pacote: "gates" não tem o ponto "${kind.slice(0, 30)}". Valem: ${GATES[pack.language].join(", ")}.`);
        else if (typeof raw.gates[kind] !== "string" || !ids.has(raw.gates[kind])) fail(`Pacote: em "gates", "${kind}" precisa ser o id de uma lição do pacote.`);
        else pack.gates[kind] = raw.gates[kind];
      });
    }
  }
  if (Number.isFinite(raw.importedAt) && raw.importedAt > 0) pack.importedAt = Math.min(raw.importedAt, Date.now());

  // Última conferência pela mesma regra que vale para qualquer capítulo do app
  if (!problems.length && !(pack.chapters.every(State().isValidChapter) && State().hasUniqueChapterIds(pack.chapters))) {
    fail("Pacote: há uma lição com formato inválido.");
  }
  return done(pack);
}

/** Os problemas num texto curto para a tela */
function describe(problems) {
  const shown = problems.slice(0, MAX_PROBLEMS);
  return shown.join(" ") + (problems.length > shown.length ? ` E mais ${problems.length - shown.length}.` : "");
}

/** Lê o texto do arquivo e confere; lança Error com a explicação quando não serve */
function parse(content) {
  if (content.length > MAX_BYTES) throw new Error("O arquivo passa de 5 MB.");
  let raw = null;
  try {
    raw = JSON.parse(content.replace(/^\uFEFF/, ""));
  } catch (err) {
    throw new Error(`O arquivo não é um JSON válido (${err.message}).`);
  }
  const { pack, problems, ignored } = validate(raw);
  if (!pack) throw new Error(describe(problems));
  return { pack, ignored };
}

/* ---------------- guardar, ler e excluir ---------------- */

/** Ficha para o registro: o que o resto do código precisa saber sem abrir o conteúdo */
function cardOf(pack) {
  return {
    id: pack.id,
    language: pack.language,
    title: pack.title,
    author: pack.author,
    publisher: pack.publisher || "",
    source: pack.source,
    alphabet: pack.alphabet ? { chapter: pack.alphabet } : null,
    gates: pack.gates || {},
    chronicles: null,
    lessons: pack.chapters.length,
    words: pack.chapters.reduce((n, c) => n + c.items.length, 0),
    importedAt: pack.importedAt,
  };
}

function saveCards(cards) {
  localStorage.setItem(Grammars.PACKS_KEY, JSON.stringify(cards));
}

const cards = () => Grammars.LANGUAGES.flatMap((l) => Grammars.list(l)).filter((g) => g.imported);

// Conteúdo dos pacotes na memória: o arquivo de perfil é montado sem esperar o banco de dados
const contents = new Map();

/** Lê do aparelho o conteúdo dos pacotes instalados */
async function load() {
  for (const { id } of cards()) {
    if (contents.has(id)) continue;
    try {
      const raw = await loader().storage.getItem(contentKey(id));
      const pack = typeof raw === "string" ? JSON.parse(raw) : raw;
      if (pack && Array.isArray(pack.chapters)) contents.set(id, pack);
    } catch (err) {
      console.warn(`Aviso ao ler a gramática importada ${id}:`, err);
    }
  }
}

async function getContent(id) {
  await load();
  return contents.get(id) || null;
}

/**
 * Guarda um pacote já conferido. Mesmo id: substitui o que havia; as lições que o
 * aluno editou continuam como ele deixou (ver DataLoader.loadChapters), a não ser com
 * replaceEdits: o pacote do editor em formulário já as traz dentro dele.
 */
async function install(pack, { replaceEdits = false } = {}) {
  const saved = { ...pack, importedAt: pack.importedAt || Date.now() };
  const { storage } = loader();
  const previous = contents.get(saved.id);
  if ((await storage.setItem(contentKey(saved.id), JSON.stringify(saved))) === false) {
    throw new Error("Não há espaço neste aparelho para guardar a gramática.");
  }
  try {
    saveCards([...cards().filter((c) => c.id !== saved.id).map(({ imported, ...card }) => card), cardOf(saved)]);
  } catch (err) {
    if (previous) await storage.setItem(contentKey(saved.id), JSON.stringify(previous));
    else await storage.removeItem(contentKey(saved.id));
    throw new Error("Não há espaço neste aparelho para guardar a gramática.");
  }
  contents.set(saved.id, saved);
  Grammars.reload();
  const scope = Grammars.scope(saved.language, saved);
  loader().clearCache(scope);
  if (replaceEdits) await storage.removeItem(`gamida_${scope}_chapters`);
  // Sem a versão guardada, as lições são remontadas a partir do pacote novo na próxima abertura
  await storage.removeItem(`gamida_data_version_${scope}`);
  return Grammars.get(saved.id);
}

/** Tira o pacote do aparelho. O que o aluno aprendeu (por palavra) e o progresso dele ficam. */
async function remove(id) {
  const grammar = Grammars.get(id);
  if (!grammar || !grammar.imported) return false;
  const { storage } = loader();
  const scope = Grammars.scope(grammar.language, grammar);
  saveCards(cards().filter((c) => c.id !== id).map(({ imported, ...card }) => card));
  Grammars.markUsed(id, false);
  await storage.removeItem(contentKey(id));
  await storage.removeItem(`gamida_${scope}_chapters`);
  await storage.removeItem(`gamida_data_version_${scope}`);
  contents.delete(id);
  loader().clearCache(scope);
  Grammars.reload();
  return true;
}

/** Pacotes que o perfil usa, para o arquivo de perfil (chame load() antes) */
function forProfile() {
  return Grammars.used().map((id) => contents.get(id)).filter(Boolean);
}

/** Problema nos pacotes de um arquivo de perfil, ou null */
function problemIn(packs) {
  if (packs === undefined) return null;
  if (!Array.isArray(packs)) return "O arquivo de perfil traz gramáticas em formato inválido.";
  for (const raw of packs) {
    const { problems } = validate(raw);
    if (problems.length) return `Uma gramática do arquivo de perfil não serve. ${describe(problems.slice(0, 2))}`;
  }
  return null;
}

/** Pacotes do arquivo que faltam neste aparelho ou são mais novos que os daqui */
function missingFrom(packs) {
  return (packs || []).map((raw) => validate(raw).pack).filter((pack) => {
    const here = pack && Grammars.get(pack.id);
    return pack && !(here && (here.importedAt || 0) >= (pack.importedAt || 0));
  });
}

const GrammarPacks = { FORMAT, FORMAT_VERSION, MAX_BYTES, SCRIPT, validate, describe, parse, load, getContent, install, remove, forProfile, problemIn, missingFrom };

// Suporte universal (Browser Global / Node CommonJS)
if (typeof window !== "undefined") window.GrammarPacks = GrammarPacks;
if (typeof module !== "undefined" && module.exports) module.exports = GrammarPacks;
})();
