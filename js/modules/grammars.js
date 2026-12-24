/*! Gamida — Copyright (c) 2026 Felipe Pereira Medeiros. Todos os direitos reservados. Software proprietário: uso, cópia, modificação e distribuição sujeitos ao arquivo LICENSE. */
/**
 * ==========================================================================
 * Gamida - Gramáticas: registro único
 * ==========================================================================
 * Uma gramática é um conjunto de lições de um idioma, na ordem de um livro (ou
 * de um material próprio), mais o que o programa precisa saber dela: qual lição
 * é a do alfabeto, a partir de qual lição cada ponto gramatical pode ser
 * perguntado e se ela tem história nas Crônicas do Escriba.
 *
 * O resto do código pergunta à gramática ativa (GamidaGrammars.active) e nunca
 * testa prefixo de id nem escreve nome de autor.
 *
 * Para acrescentar uma gramática embutida: o arquivo de dados em data/ e uma
 * entrada em BUILT_IN. A primeira de cada idioma é a padrão. As importadas pelo
 * aluno (grammar-packs.js) entram na mesma lista. Ver docs/gramaticas.md.
 */

(function () {
/**
 * @typedef {Object} Grammar
 * @property {string} id
 * @property {'hebrew'|'greek'} language
 * @property {string} title
 * @property {string} author
 * @property {string} [shortName] como as dicas a citam: "Kelley §18.2"
 * @property {string} [publisher]
 * @property {string} [source] de onde vem o conteúdo
 * @property {string} [file] arquivo em data/ (só nas embutidas)
 * @property {string} [idPrefix] prefixo dos ids das lições, para reconhecer capítulo de outro curso na importação
 * @property {{chapter: string, letters?: number}|null} [alphabet] lição do alfabeto
 * @property {Object<string, string>} [gates] ponto gramatical → lição que o ensina; sem entrada, o ponto não é perguntado
 * @property {'hebrew'|'greek'|null} [chronicles] história, mapa e relíquias em scribe-*.js; sem isso, aventura genérica
 * @property {boolean} [imported]
 */

/** @type {Array<Grammar>} */
const BUILT_IN = [
  {
    id: "kelley",
    language: "hebrew",
    title: "Hebraico Bíblico: uma gramática introdutória",
    author: "Page H. Kelley",
    shortName: "Kelley",
    publisher: "Editora Sinodal",
    source: "Vocabulário e exercícios das lições do livro; análises e notas do Gamida.",
    file: "hebrew_chapters.json",
    idPrefix: "kelley_",
    alphabet: { chapter: "kelley_01", letters: 22 },
    gates: { pessoa: "kelley_12", tronco: "kelley_14" },
    chronicles: "hebrew",
  },
  {
    id: "bergmann",
    language: "greek",
    title: "Introdução ao Grego Bíblico",
    author: "Johannes Bergmann",
    shortName: "Bergmann",
    publisher: "Editora Thomas Nelson Brasil",
    source: "Vocabulário e exercícios das lições do livro; análises e notas do Gamida.",
    file: "greek_chapters.json",
    idPrefix: "bergmann_",
    alphabet: { chapter: "bergmann_01", letters: 24 },
    gates: { pessoa: "bergmann_01", tempo: "bergmann_04", caso: "bergmann_05" },
    chronicles: "greek",
  },
];

const LANGUAGES = ["hebrew", "greek"];
/** Letras, números e hífen: o id entra em chaves de armazenamento e em nomes de arquivo */
const ID_RE = /^[a-z0-9][a-z0-9-]{1,39}$/;

// Fichas das gramáticas importadas neste aparelho (o conteúdo fica no IndexedDB)
const PACKS_KEY = "gamida_grammar_packs";
// Do perfil: a gramática escolhida em cada idioma e as importadas que ele usa
const CHOICE_KEY = (language) => `gamida_grammar_${language}`;
const USED_KEY = "gamida_grammars";

function read(key) {
  try {
    return typeof localStorage !== "undefined" ? localStorage.getItem(key) : null;
  } catch (_) {
    return null;
  }
}

function readList(key) {
  try {
    const list = JSON.parse(read(key) || "[]");
    return Array.isArray(list) ? list : [];
  } catch (_) {
    return [];
  }
}

let packs = null;
let chosen = null;

/** Relê do armazenamento as importadas e a escolha do perfil */
function reload() {
  packs = readList(PACKS_KEY)
    .filter((p) => p && ID_RE.test(p.id) && LANGUAGES.includes(p.language) && !BUILT_IN.some((g) => g.id === p.id))
    .map((p) => ({ ...p, imported: true }));
  chosen = {};
  LANGUAGES.forEach((language) => { chosen[language] = read(CHOICE_KEY(language)); });
}

function all() {
  if (!packs) reload();
  return [...BUILT_IN, ...packs];
}

/** Gramáticas do idioma: as embutidas e depois as importadas */
function list(language) {
  return all().filter((g) => g.language === language);
}

function get(id) {
  return all().find((g) => g.id === id) || null;
}

function defaultOf(language) {
  return BUILT_IN.find((g) => g.language === language) || BUILT_IN[0];
}

/**
 * Gramática em uso no idioma. A escolha fica na memória e só muda por select():
 * trocar de perfil recarrega a página, e até lá nada é gravado na chave errada.
 */
function active(language) {
  const options = list(language);
  return options.find((g) => g.id === chosen[language]) || defaultOf(language);
}

/** Torna a gramática a ativa do idioma dela e guarda a escolha no perfil */
function select(id) {
  const grammar = get(id);
  if (!grammar) return null;
  chosen[grammar.language] = grammar.id;
  try {
    localStorage.setItem(CHOICE_KEY(grammar.language), grammar.id);
  } catch (err) {
    console.warn("Aviso ao salvar a gramática escolhida:", err);
  }
  if (grammar.imported) markUsed(grammar.id);
  return grammar;
}

/** Importadas que este perfil usa: são as que vão no arquivo de perfil dele */
function used() {
  return readList(USED_KEY).filter((id) => typeof id === "string");
}

function markUsed(id, on = true) {
  const next = used().filter((x) => x !== id);
  if (on) next.push(id);
  try {
    localStorage.setItem(USED_KEY, JSON.stringify(next));
  } catch (err) {
    console.warn("Aviso ao salvar as gramáticas do perfil:", err);
  }
}

/**
 * Trecho das chaves de armazenamento do que é da gramática (lições selecionadas,
 * capítulos guardados, Caminho do domínio, Crônicas). A padrão usa só o idioma,
 * como sempre foi ("gamida_hebrew_chapters"), e quem já usa o app não perde nada;
 * as outras, "hebrew@id". Revisão, domínio, erros e favoritas são da palavra e
 * continuam na chave do idioma.
 */
function scope(language, grammar = active(language)) {
  return grammar.id === defaultOf(language).id ? language : `${language}@${grammar.id}`;
}

/** O id é o da lição do alfabeto de alguma gramática em uso? */
function isAlphabetId(chapterId) {
  return LANGUAGES.some((language) => {
    const { alphabet } = active(language);
    return !!alphabet && alphabet.chapter === chapterId;
  });
}

/** Gramática embutida a que um id de lição pertence, pelo prefixo (ou null) */
function ownerOf(chapterId) {
  return BUILT_IN.find((g) => g.idPrefix && String(chapterId || "").startsWith(g.idPrefix)) || null;
}

const GamidaGrammars = {
  BUILT_IN,
  LANGUAGES,
  ID_RE,
  PACKS_KEY,
  USED_KEY,
  CHOICE_KEY,
  reload,
  list,
  get,
  defaultOf,
  active,
  select,
  used,
  markUsed,
  scope,
  isAlphabetId,
  ownerOf,
};

// Suporte universal (Browser Global / Node CommonJS)
if (typeof window !== "undefined") window.GamidaGrammars = GamidaGrammars;
if (typeof module !== "undefined" && module.exports) module.exports = GamidaGrammars;
})();
