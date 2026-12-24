/*! Gamida — Copyright (c) 2026 Felipe Pereira Medeiros. Todos os direitos reservados. Software proprietário: uso, cópia, modificação e distribuição sujeitos ao arquivo LICENSE. */
/**
 * ==========================================================================
 * Gamida - Data Loader Module
 * Responsável pelo carregamento assíncrono dos arquivos JSON de banco de dados,
 * fallback offline/file:// e pela sincronização com o localStorage do navegador.
 * ==========================================================================
 */

/** Registro das gramáticas (js/modules/grammars.js): arquivo de dados, lição do alfabeto e chaves de cada uma */
const grammarRegistry = () => (typeof window !== "undefined" && window.GamidaGrammars) || require("./modules/grammars.js");

const DataLoader = {
  get VERSION() {
    return (typeof window !== "undefined" && window.APP_VERSION) || "3.0.0";
  },
  cache: {},

  /**
   * Helper para extrair o termo/glifo do item (hebraico ou grego)
   * @param {Object} item
   * @returns {string}
   */
  getTerm(item) {
    if (typeof window !== "undefined" && window.StateModule && typeof window.StateModule.getTerm === "function") {
      return window.StateModule.getTerm(item);
    }
    if (!item) return "";
    return item.term || item.hebrew || "";
  },

  /**
   * Chave de comparação do termo: grafias com apóstrofos diferentes são a mesma palavra
   * @param {Object} item
   * @returns {string}
   */
  termKey(item) {
    const state = (typeof window !== "undefined" && window.StateModule) || (typeof require !== "undefined" ? require("./modules/state.js") : null);
    const term = DataLoader.getTerm(item);
    return state && state.canonicalTerm ? state.canonicalTerm(term) : term;
  },

  /**
   * Valida a integridade estrutural de um capítulo
   * @param {Object} chapter
   * @returns {boolean}
   */
  isValidChapter(chapter) {
    if (typeof window !== "undefined" && window.StateModule && typeof window.StateModule.isValidChapter === "function") {
      return window.StateModule.isValidChapter(chapter);
    }
    if (typeof isValidChapter === "function" && isValidChapter !== DataLoader.isValidChapter) {
      return isValidChapter(chapter);
    }
    if (!chapter || typeof chapter !== "object") return false;
    if (typeof chapter.id !== "string" || !chapter.id.trim()) return false;
    if (typeof chapter.title !== "string" || !chapter.title.trim()) return false;
    const collections = [chapter.items, chapter.sentences].filter(Array.isArray);
    if (collections.length === 0) return false;
    const allItems = collections.flat();
    if (allItems.length === 0) return false; // Impede capítulos vazios sem vocabulário
    return allItems.every((item) => {
      const term = item && DataLoader.getTerm(item);
      return (
        item &&
        typeof term === "string" &&
        term.trim() &&
        Array.isArray(item.translations) &&
        item.translations.length > 0 &&
        item.translations.every(
          (translation) => typeof translation === "string" && translation.trim(),
        )
      );
    });
  },

  /**
   * Valida se todos os capítulos possuem IDs únicos
   * @param {Array} chapters
   * @returns {boolean}
   */
  hasUniqueChapterIds(chapters) {
    if (typeof window !== "undefined" && window.StateModule && typeof window.StateModule.hasUniqueChapterIds === "function") {
      return window.StateModule.hasUniqueChapterIds(chapters);
    }
    if (typeof hasUniqueChapterIds === "function" && hasUniqueChapterIds !== DataLoader.hasUniqueChapterIds) {
      return hasUniqueChapterIds(chapters);
    }
    if (!Array.isArray(chapters)) return false;
    const ids = chapters.map((c) => c && c.id);
    return ids.every((id, index) => id && ids.indexOf(id) === index);
  },

  /**
   * Valida se o capítulo do alfabeto (Capítulo 1) está presente na coleção
   * (gramática sem lição do alfabeto não tem o que conferir)
   * @param {Array} chapters
   * @param {'hebrew'|'greek'} language
   * @param {Object} [grammar]
   * @returns {boolean}
   */
  hasAlphabetChapter(chapters, language, grammar = grammarRegistry().active(language)) {
    if (!Array.isArray(chapters) || chapters.length === 0) return false;
    const { alphabet } = grammar;
    if (!alphabet) return true;
    const chapter = chapters.find((c) => c && c.id === alphabet.chapter);
    return !!(chapter && Array.isArray(chapter.items) && (!alphabet.letters || chapter.items.length === alphabet.letters));
  },

  /**
   * Limpa o cache em memória
   * @param {string|null} [scope=null] idioma ou, para uma gramática que não é a padrão, "idioma@id"
   */
  clearCache(scope = null) {
    if (scope) {
      delete this.cache[scope];
    } else {
      this.cache = {};
    }
  },

  /**
   * Carrega data/data-bundle.js sob demanda (abertura direta do disco, file://)
   * @returns {Promise<void>}
   */
  loadBundle() {
    if (typeof window === "undefined" || typeof document === "undefined" || window.GAMIDA_DEFAULT_DATA) return Promise.resolve();
    if (!this._bundlePromise) {
      this._bundlePromise = new Promise((resolve) => {
        const script = document.createElement("script");
        script.src = "data/data-bundle.js";
        script.onload = () => resolve();
        script.onerror = () => resolve();
        document.head.appendChild(script);
      });
    }
    return this._bundlePromise;
  },

  /**
   * Busca as lições originais da gramática: do arquivo de dados ou, nas importadas, do pacote.
   * Suporta fetch HTTP com fallback resiliente para bundle offline / file:// protocol.
   * @param {'hebrew'|'greek'} language
   * @param {Object} [grammar] por padrão, a que está em uso no idioma
   * @returns {Promise<Array>} Array com os capítulos
   */
  async fetchDefaultChapters(language, grammar = grammarRegistry().active(language)) {
    const scope = grammarRegistry().scope(language, grammar);
    if (this.cache[scope]) {
      return this.cache[scope];
    }

    if (grammar.imported) {
      const pack = await ((typeof window !== "undefined" && window.GrammarPacks) || require("./modules/grammar-packs.js")).getContent(grammar.id);
      if (!pack) throw new Error(`O pacote da gramática "${grammar.title}" não está neste aparelho.`);
      this.cache[scope] = pack.chapters;
      return pack.chapters;
    }

    // 1. Tenta buscar via fetch (servidor HTTP / Web) com validação de versão
    try {
      const version = (typeof APP_VERSION !== "undefined" && APP_VERSION) ? APP_VERSION : this.VERSION;
      const res = await fetch(`./data/${grammar.file}?v=${encodeURIComponent(version)}`);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data) && data.length > 0) {
          this.cache[scope] = data;
          return data;
        }
      }
    } catch (e) {
      // Fetch pode falhar em ambiente local file:// devido a restrições de CORS do navegador
      console.warn(`Fetch HTTP não disponível para ${language} (possível execução via file://). Usando data-bundle fallback.`);
    }

    // 2. Fallback offline / file:// via window.GAMIDA_DEFAULT_DATA.
    // O pacote (1,5 MB) só é baixado aqui, quando o fetch falhou: num servidor
    // normal ele nunca é carregado, e a página fica mais leve.
    await this.loadBundle();
    if (
      typeof window !== "undefined" &&
      window.GAMIDA_DEFAULT_DATA &&
      Array.isArray(window.GAMIDA_DEFAULT_DATA[scope]) &&
      window.GAMIDA_DEFAULT_DATA[scope].length > 0
    ) {
      const data = window.GAMIDA_DEFAULT_DATA[scope];
      this.cache[scope] = data;
      return data;
    }

    // 3. Fallback Node.js (se executado em ambiente Node/testes)
    if (typeof process !== "undefined" && process.versions && process.versions.node) {
      try {
        const fs = require("fs");
        const path = require("path");
        const filePath = path.resolve(__dirname, `../data/${grammar.file}`);
        if (fs.existsSync(filePath)) {
          const data = JSON.parse(fs.readFileSync(filePath, "utf8"));
          this.cache[scope] = data;
          return data;
        }
      } catch (nodeErr) {
        console.warn(`Fallback Node.js não pôde ler o arquivo de dados para ${language}:`, nodeErr.message);
      }
    }

    throw new Error(`Falha ao obter banco de dados padrão para ${language}`);
  },

  /**
   * Camada de armazenamento assíncrona (IndexedDB com fallback para localStorage)
   */
  storage: {
    _db: null,
    _mem: {},
    isAvailable() {
      return typeof window !== "undefined" && typeof window.indexedDB !== "undefined";
    },
    async _getDB() {
      if (!this.isAvailable()) return null;
      if (this._db) return this._db;
      return new Promise((resolve) => {
        try {
          const req = window.indexedDB.open("gamida_db", 1);
          req.onupgradeneeded = (e) => {
            const db = e.target.result;
            if (!db.objectStoreNames.contains("keyval")) {
              db.createObjectStore("keyval");
            }
          };
          req.onsuccess = (e) => {
            this._db = e.target.result;
            resolve(this._db);
          };
          req.onerror = () => resolve(null);
        } catch (e) {
          resolve(null);
        }
      });
    },
    async getItem(key) {
      const db = await this._getDB();
      if (db) {
        try {
          const res = await new Promise((resolve, reject) => {
            const tx = db.transaction("keyval", "readonly");
            const store = tx.objectStore("keyval");
            const req = store.get(key);
            req.onsuccess = () => resolve(req.result !== undefined ? req.result : null);
            req.onerror = () => reject(req.error);
          });
          if (res !== null) return res;
        } catch (e) {
          console.warn("Aviso ao ler do IndexedDB:", e);
        }
      }
      if (typeof localStorage !== "undefined") {
        const item = localStorage.getItem(key);
        if (item !== null && item !== undefined) return item;
      }
      return this._mem[key] !== undefined ? this._mem[key] : null;
    },
    /** @returns {Promise<boolean>} false quando o valor só ficou na memória (sem espaço no aparelho) */
    async setItem(key, val) {
      const strVal = typeof val === "string" ? val : JSON.stringify(val);
      this._mem[key] = strVal;
      let saved = false;
      const db = await this._getDB();
      if (db) {
        try {
          await new Promise((resolve, reject) => {
            const tx = db.transaction("keyval", "readwrite");
            const store = tx.objectStore("keyval");
            store.put(val, key);
            // Só a transação concluída garante a gravação: a falta de espaço aparece no fim dela
            tx.oncomplete = () => resolve();
            tx.onerror = () => reject(tx.error);
            tx.onabort = () => reject(tx.error);
          });
          saved = true;
        } catch (e) {
          console.warn("Aviso ao gravar no IndexedDB:", e);
        }
      }
      // As gramáticas importadas (chaves com "@") não são espelhadas: o localStorage tem cerca de
      // 5 MB para tudo, e sem espaço nele a revisão do aluno deixaria de ser gravada
      if (typeof localStorage !== "undefined" && !(saved && key.includes("@"))) {
        try {
          localStorage.setItem(key, strVal);
          // A leitura olha primeiro o IndexedDB: se a gravação lá falhou, a cópia velha não pode valer
          if (db && !saved) await this._deleteFromDB(db, key);
          saved = true;
        } catch (storageErr) {
          console.warn("Aviso ao espelhar no localStorage (cota excedida ou restrição de storage):", storageErr);
        }
      }
      return saved;
    },
    async _deleteFromDB(db, key) {
      try {
        await new Promise((resolve, reject) => {
          const tx = db.transaction("keyval", "readwrite");
          const store = tx.objectStore("keyval");
          const req = store.delete(key);
          req.onsuccess = () => resolve();
          req.onerror = () => reject(req.error);
        });
      } catch (e) {
        console.warn("Aviso ao remover do IndexedDB:", e);
      }
    },
    async removeItem(key) {
      delete this._mem[key];
      const db = await this._getDB();
      if (db) await this._deleteFromDB(db, key);
      if (typeof localStorage !== "undefined") {
        try {
          localStorage.removeItem(key);
        } catch (e) {}
      }
    },
  },

  /**
   * Salva uma coleção de capítulos no storage unificado
   * @param {'hebrew'|'greek'} language
   * @param {Array} chapters
   * @param {string} [version=null]
   * @param {Object} [grammar] por padrão, a que está em uso no idioma
   * @returns {Promise<boolean>} false quando não coube no aparelho
   */
  async saveChapters(language, chapters, version = null, grammar = grammarRegistry().active(language)) {
    const scope = grammarRegistry().scope(language, grammar);
    const v = version || ((typeof APP_VERSION !== "undefined" && APP_VERSION) ? APP_VERSION : this.VERSION);
    const saved = await this.storage.setItem(`gamida_${scope}_chapters`, JSON.stringify(chapters));
    // Sem os capítulos, a versão nova não pode ser marcada: a cópia velha passaria por atualizada
    if (saved !== false) await this.storage.setItem(`gamida_data_version_${scope}`, v);
    return saved !== false;
  },

  /**
   * Remove completamente os capítulos e preferências de escopo da gramática em uso no idioma
   * @param {'hebrew'|'greek'} language
   */
  async resetChapters(language) {
    const scope = grammarRegistry().scope(language);
    this.clearCache(scope);
    const keys = [
      `gamida_${scope}_chapters`,
      `gamida_data_version_${scope}`,
      `gamida_lastChap_${scope}`,
      `gamida_selectedChaps_${scope}`,
      `gamida_chapterOrder_${scope}`,
    ];
    for (const k of keys) {
      await this.storage.removeItem(k);
    }
  },

  /**
   * Capítulo padrão editado pelo usuário (no editor ou, em versões antigas, só por
   * ter uma palavra favorita): as edições ficam, e o que o padrão trouxe de novo entra.
   * - palavras do vocabulário que faltam no capítulo guardado são acrescentadas
   *   (sem isso, a prática e a caçada completa das Crônicas ficavam sem elas);
   * - campos novos das palavras (referências bíblicas, transliteração...) são
   *   preenchidos onde faltam, sem trocar o que o usuário escreveu;
   * - a classificação gramatical segue a do padrão;
   * - tabelas e frases novas são acrescentadas sem tocar nas existentes.
   */
  syncItemClassification(storedChap, defChap) {
    const keyOf = (item) => DataLoader.termKey(item);
    const clone = (v) => (v && typeof v === "object" ? JSON.parse(JSON.stringify(v)) : v);
    const defaultsByTerm = new Map((defChap.items || []).map((item) => [keyOf(item), item]));
    const storedTerms = new Set();
    (storedChap.items || []).forEach((item) => {
      storedTerms.add(keyOf(item));
      const defItem = defaultsByTerm.get(keyOf(item));
      if (!defItem) return;
      // Só o apóstrofo muda: a grafia segue a do padrão
      if (item.term && defItem.term) item.term = defItem.term;
      item.type = defItem.type;
      if (defItem.notes) item.notes = defItem.notes;
      Object.keys(defItem).forEach((key) => {
        if (item[key] === undefined) item[key] = clone(defItem[key]);
      });
    });
    const newItems = (defChap.items || []).filter((item) => !storedTerms.has(keyOf(item)));
    if (newItems.length > 0) {
      storedChap.items = [...(storedChap.items || []), ...newItems.map(clone)];
    }
    const titleOf = (p) => p && (p.title || p.name);
    const storedTitles = new Set((storedChap.paradigms || []).map(titleOf));
    const newParadigms = (defChap.paradigms || []).filter((p) => !storedTitles.has(titleOf(p)));
    if (newParadigms.length > 0) {
      storedChap.paradigms = [...(storedChap.paradigms || []), ...newParadigms];
    }
    const storedSentenceIds = new Set((storedChap.sentences || []).map((s) => s && s.id));
    const newSentences = (defChap.sentences || []).filter((s) => !storedSentenceIds.has(s.id));
    if (newSentences.length > 0) {
      storedChap.sentences = [...(storedChap.sentences || []), ...newSentences];
    }
    return storedChap;
  },

  /**
   * Carrega os capítulos para a aplicação:
   * 1. Verifica se existem no storage unificado (IndexedDB/localStorage), se a versão confere e se o alfabeto está presente.
   * 2. Se não existir, for inválido ou estiver desatualizado, busca do padrão (fetch/bundle).
   * 3. Aplica o padrão Overlay: preserva customizações e edições explícitas do usuário mesmo após migrações de versão.
   * @param {'hebrew'|'greek'} language
   * @param {Object} [grammar] por padrão, a que está em uso no idioma
   * @returns {Promise<Array>} Array de capítulos carregados
   */
  async loadChapters(language, grammar = grammarRegistry().active(language)) {
    const version = (typeof APP_VERSION !== "undefined" && APP_VERSION) ? APP_VERSION : this.VERSION;
    const scope = grammarRegistry().scope(language, grammar);
    const stored = await this.storage.getItem(`gamida_${scope}_chapters`);
    const storedVersion = await this.storage.getItem(`gamida_data_version_${scope}`);
    const validatorFn = (typeof isValidChapter === "function") ? isValidChapter : this.isValidChapter;
    const uniqueFn = (typeof hasUniqueChapterIds === "function") ? hasUniqueChapterIds : this.hasUniqueChapterIds;

    let parsedStored = null;
    let hasAlphabet = false;
    if (stored) {
      try {
        const parsed = typeof stored === "string" ? JSON.parse(stored) : stored;
        if (
          Array.isArray(parsed) &&
          uniqueFn(parsed) &&
          parsed.every(validatorFn)
        ) {
          parsedStored = parsed;
          // Alfabeto apagado ou incompleto: a cópia guardada é refeita abaixo a partir do padrão,
          // que devolve a lição sem descartar os capítulos, as edições e as favoritas do aluno
          hasAlphabet = this.hasAlphabetChapter(parsed, language, grammar);
        }
      } catch (e) {
        console.warn("Dados corrompidos no storage. Recarregando padrão...", e);
      }
    }

    // Nas embutidas, garante que frases estruturadas possuem tokens de análise morfológica
    // (migração estrita de dados); nas importadas a análise é opcional
    const hasMorphologyTokens = Array.isArray(parsedStored) && (grammar.imported || parsedStored.every((c) =>
      !Array.isArray(c.sentences) || c.sentences.every((s) => Array.isArray(s.tokens) && s.tokens.length > 0)));

    if (parsedStored && hasAlphabet && storedVersion === version && hasMorphologyTokens) {
      return parsedStored;
    }

    // Carrega dados padrão atualizados preservando customizações do usuário (Overlay Pattern)
    try {
      const defaults = await this.fetchDefaultChapters(language, grammar);
      let chapters = JSON.parse(JSON.stringify(defaults));

      if (parsedStored) {
        const storedMap = new Map(parsedStored.map((c) => [c && c.id, c]));

        // 1. Preserva capítulos padrão modificados pelo usuário
        chapters = chapters.map((defChap) => {
          const storedChap = storedMap.get(defChap.id);
          if (storedChap && (storedChap._userModified === true || storedChap._custom === true)) {
            console.info(`Migração de versão: preservada customização do usuário no capítulo padrão ${defChap.id}.`);
            return this.syncItemClassification(storedChap, defChap);
          }
          return this.carryFavorites(defChap, storedChap);
        });

        // 2. Preserva capítulos novos adicionados pelo usuário
        const defaultIds = new Set(defaults.map((c) => c && c.id));
        // Lições de sistema temporárias ("special", como a antiga "Prova de amanhã") saem quando deixam o padrão
        // Num pacote trocado por outro, a lição que saiu só fica se o aluno a criou ou editou
        const customChapters = parsedStored.filter((c) => c && !defaultIds.has(c.id) && !c.special
          && (!grammar.imported || c._userModified === true || c._custom === true));
        if (customChapters.length > 0) {
          chapters = [...chapters, ...customChapters];
          console.info(`Migração de versão: ${customChapters.length} capítulo(s) customizado(s) preservado(s).`);
        }
      }

      await this.saveChapters(language, chapters, version, grammar);
      return chapters;
    } catch (err) {
      console.error("Erro ao carregar capítulos:", err);
      // Se houver dados válidos já em memória/storage, usa como fallback emergencial
      if (parsedStored) {
        return parsedStored;
      }
      throw err;
    }
  },

  /**
   * Leva as favoritas do capítulo guardado para o capítulo padrão atualizado
   * (palavras pelo termo, frases pelo id)
   */
  carryFavorites(defChap, storedChap) {
    if (!storedChap) return defChap;
    const keyOf = (item) => DataLoader.termKey(item);
    const favTerms = new Set((storedChap.items || []).filter((i) => i && i.favorite).map(keyOf));
    const favSentences = new Set((storedChap.sentences || []).filter((s) => s && s.favorite).map((s) => s.id));
    (defChap.items || []).forEach((item) => {
      if (favTerms.has(keyOf(item))) item.favorite = true;
    });
    (defChap.sentences || []).forEach((s) => {
      if (favSentences.has(s.id)) s.favorite = true;
    });
    return defChap;
  },
};

if (typeof window !== "undefined") {
  window.DataLoader = DataLoader;
  window.GamidaStorage = DataLoader.storage;
}
if (typeof module !== "undefined" && module.exports) {
  module.exports = DataLoader;
}
