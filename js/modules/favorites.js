/*! Gamida — Copyright (c) 2026 Felipe Pereira Medeiros. Todos os direitos reservados. Software proprietário: uso, cópia, modificação e distribuição sujeitos ao arquivo LICENSE. */
/**
 * ==========================================================================
 * Gamida - Favoritas (palavras e frases marcadas com estrela)
 * ==========================================================================
 * Cada perfil tem as suas, por idioma e pelo termo, como a revisão: valem em
 * todas as gramáticas do idioma e vão no arquivo de perfil. Nos capítulos
 * abertos, `item.favorite` é só o reflexo desta lista, refeito a cada carga.
 *
 * Até a versão 2.68 elas ficavam dentro dos capítulos guardados no aparelho,
 * iguais para todos os perfis; migrate() as entrega a cada perfil existente.
 */

(function () {
const _req = (path) => (typeof require !== "undefined" ? require(path) : null);
const State = () => (typeof window !== "undefined" && window.StateModule) || _req("./state.js");
const LANGUAGES = ["hebrew", "greek"];
const storageKey = (language) => `gamida_${language}_favorites`;
// Do aparelho, não do perfil (ver SYSTEM_KEYS em profiles.js)
const MIGRATED_KEY = "gamida_data_version_favorites";

const keyOf = (item) => State().canonicalTerm(State().getTerm(item));

function load(language) {
  try {
    const list = JSON.parse(localStorage.getItem(storageKey(language)) || "[]");
    return Array.isArray(list) ? list.filter((t) => typeof t === "string" && t) : [];
  } catch (_) {
    return [];
  }
}

function save(language, terms) {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(storageKey(language), JSON.stringify([...new Set(terms)]));
  } catch (err) {
    console.warn("Aviso ao salvar as favoritas:", err);
  }
}

function set(language, item, on) {
  const key = keyOf(item);
  if (!key) return;
  const rest = load(language).filter((t) => t !== key);
  save(language, on ? [...rest, key] : rest);
}

/** Termos marcados dentro de capítulos (backup ou aparelho de versão antiga) */
function inChapters(chapters) {
  const found = [];
  (Array.isArray(chapters) ? chapters : []).forEach((chap) => {
    if (!chap) return;
    [chap.items, chap.sentences].filter(Array.isArray).flat().forEach((item) => {
      if (item && item.favorite === true) found.push(keyOf(item));
    });
  });
  return [...new Set(found.filter(Boolean))];
}

/** Marca nos capítulos abertos as favoritas do perfil (e só elas) */
function apply(language, chapters) {
  const favorites = new Set(load(language));
  (chapters || []).forEach((chap) => {
    if (!chap) return;
    [chap.items, chap.sentences].filter(Array.isArray).flat().forEach((item) => {
      if (!item) return;
      if (favorites.has(keyOf(item))) item.favorite = true;
      else if (item.favorite) item.favorite = false;
    });
  });
  return chapters;
}

/**
 * Uma vez por aparelho: as favoritas guardadas nos capítulos passam para todos os
 * perfis que já existem. Perfil criado depois começa sem nenhuma.
 */
async function migrate() {
  if (typeof localStorage === "undefined") return;
  const profiles = (typeof window !== "undefined" && window.ProfilesModule) || _req("./profiles.js");
  if (!localStorage.getItem(MIGRATED_KEY)) {
    const storage = ((typeof window !== "undefined" && window.DataLoader) || _req("../data-loader.js")).storage;
    const old = {};
    for (const language of LANGUAGES) {
      let chapters = [];
      try {
        const raw = await storage.getItem(`gamida_${language}_chapters`);
        chapters = typeof raw === "string" ? JSON.parse(raw) : raw;
      } catch (_) {}
      old[storageKey(language)] = JSON.stringify(inChapters(chapters));
    }
    // Se não couber, a marca não é gravada e a migração tenta de novo na próxima abertura
    if (!profiles.addToAllProfiles(old)) return;
    try {
      localStorage.setItem(MIGRATED_KEY, "1");
    } catch (_) {
      return;
    }
  }
  // A chave existe sempre, mesmo vazia: é o que distingue "sem favoritas" de arquivo de versão antiga
  LANGUAGES.forEach((language) => {
    if (localStorage.getItem(storageKey(language)) === null) save(language, []);
  });
}

const FavoritesModule = { storageKey, load, save, set, inChapters, apply, migrate };

// Suporte universal (Browser Global / Node CommonJS)
if (typeof window !== "undefined") window.FavoritesModule = FavoritesModule;
if (typeof module !== "undefined" && module.exports) module.exports = FavoritesModule;
})();
