/*! Gamida — Copyright (c) 2026 Felipe Pereira Medeiros. Todos os direitos reservados. Software proprietário: uso, cópia, modificação e distribuição sujeitos ao arquivo LICENSE. */
/**
 * Gramáticas de estudo.
 *
 * Cada idioma pode ter várias gramáticas (pacotes de lições). O aluno escolhe
 * uma por idioma, e as lições, o progresso e as preferências ficam separados
 * por gramática.
 *
 * Integridade com os dados que os alunos já têm no aparelho: as gramáticas
 * marcadas como "legacy" (Kelley e Bergmann, as primeiras) continuam usando as
 * chaves de sempre ("gamida_hebrew_srs", "gamida_greek_chapters"...). As
 * gramáticas novas usam chaves com o id ("gamida_greek_machen_srs"). Assim
 * nenhuma migração é necessária.
 *
 * Para acrescentar uma gramática: um item novo em GRAMMARS e o arquivo de dados
 * em data/. Recursos que dependem das lições de uma gramática específica (as
 * Crônicas do Escriba, por exemplo) ficam em "features".
 */

const GRAMMARS = [
  {
    id: "kelley",
    language: "hebrew",
    short: "Kelley",
    title: "Hebraico Bíblico: uma gramática introdutória",
    author: "Page H. Kelley",
    publisher: "Editora Sinodal",
    dataFile: "hebrew_chapters.json",
    alphabetChapterId: "kelley_01",
    alphabetSize: 22,
    legacy: true,
    features: { chronicles: true },
  },
  {
    id: "bergmann",
    language: "greek",
    short: "Bergmann",
    title: "Introdução ao Grego Bíblico",
    author: "Johannes Bergmann",
    publisher: "Editora Thomas Nelson Brasil",
    dataFile: "greek_chapters.json",
    alphabetChapterId: "bergmann_01",
    alphabetSize: 24,
    legacy: true,
    features: { chronicles: true },
  },
];

const LANGUAGE_NAMES = { hebrew: "Hebraico", greek: "Grego" };

/** Chave onde fica a gramática escolhida para cada idioma (vai junto com o perfil) */
const grammarChoiceKey = (language) => `gamida_grammar_${language}`;

function readChoice(language) {
  try {
    return typeof localStorage !== "undefined" ? localStorage.getItem(grammarChoiceKey(language)) : null;
  } catch (e) {
    return null;
  }
}

function currentLanguage() {
  const state = typeof AppState !== "undefined" ? AppState : (typeof window !== "undefined" ? window.AppState : null);
  return (state && state.language) || "hebrew";
}

function listGrammars(language) {
  return GRAMMARS.filter((g) => g.language === language);
}

function getGrammar(id) {
  return GRAMMARS.find((g) => g.id === id) || null;
}

function defaultGrammar(language) {
  return listGrammars(language)[0] || null;
}

/**
 * Qual gramática vale para o idioma, e se há algo a avisar ao aluno:
 * - "none": o idioma não tem nenhuma gramática disponível;
 * - "unavailable": a gramática escolhida não existe mais (ou é de outro idioma); voltou para a padrão;
 * - "unselected": há mais de uma gramática e o aluno ainda não escolheu; usa a padrão;
 * - null: tudo certo.
 */
function resolveGrammar(language = currentLanguage()) {
  const options = listGrammars(language);
  if (options.length === 0) return { grammar: null, notice: "none", requested: null };
  const requested = readChoice(language);
  if (requested) {
    const chosen = options.find((g) => g.id === requested);
    if (chosen) return { grammar: chosen, notice: null, requested };
    return { grammar: options[0], notice: "unavailable", requested };
  }
  return { grammar: options[0], notice: options.length > 1 ? "unselected" : null, requested: null };
}

function currentGrammar(language = currentLanguage()) {
  return resolveGrammar(language).grammar;
}

/**
 * Parte da chave de armazenamento: o próprio idioma para as gramáticas antigas
 * (chaves de sempre) e "idioma_id" para as novas.
 */
function dataScope(language = currentLanguage()) {
  const grammar = currentGrammar(language);
  if (!grammar || grammar.legacy) return language;
  return `${language}_${grammar.id}`;
}

/** Guarda a gramática escolhida; recusa id desconhecido ou de outro idioma */
function setGrammar(language, id) {
  const grammar = getGrammar(id);
  if (!grammar || grammar.language !== language) return false;
  try {
    if (typeof localStorage !== "undefined") localStorage.setItem(grammarChoiceKey(language), id);
  } catch (e) {
    return false;
  }
  return true;
}

function hasFeature(feature, language = currentLanguage()) {
  const grammar = currentGrammar(language);
  return !!(grammar && grammar.features && grammar.features[feature]);
}

/** Lição de alfabeto de qualquer gramática registrada */
function isAlphabetChapterId(id) {
  return GRAMMARS.some((g) => g.alphabetChapterId && g.alphabetChapterId === id);
}

/** Texto do aviso para o aluno, ou "" quando não há o que avisar */
function noticeText(language = currentLanguage()) {
  const { grammar, notice, requested } = resolveGrammar(language);
  const lang = LANGUAGE_NAMES[language] || language;
  if (notice === "none") {
    return `Ainda não há nenhuma gramática de ${lang} disponível. Escolha outro idioma para estudar.`;
  }
  if (notice === "unavailable") {
    return `A gramática que você escolheu para ${lang} (${requested}) não está mais disponível. Você está estudando por ${grammar.short}; para trocar, vá em Perfil → Gramática de estudo.`;
  }
  if (notice === "unselected") {
    return `Você ainda não escolheu a gramática de ${lang}. Por enquanto, as lições seguem ${grammar.short}; para escolher, vá em Perfil → Gramática de estudo.`;
  }
  return "";
}

/** Rótulo curto para listas: "Kelley: Hebraico Bíblico..." */
function grammarLabel(grammar) {
  return grammar ? `${grammar.short}: ${grammar.title} (${grammar.author})` : "";
}

const GrammarModule = {
  GRAMMARS,
  LANGUAGE_NAMES,
  grammarChoiceKey,
  listGrammars,
  getGrammar,
  defaultGrammar,
  resolveGrammar,
  currentGrammar,
  dataScope,
  setGrammar,
  hasFeature,
  isAlphabetChapterId,
  noticeText,
  grammarLabel,
};

if (typeof window !== "undefined") {
  window.GrammarModule = GrammarModule;
  window.dataScope = dataScope;
}
if (typeof module !== "undefined" && module.exports) {
  module.exports = GrammarModule;
}

/** Atalho global usado na montagem das chaves de armazenamento */
function gamidaScope(language) {
  return dataScope(language || currentLanguage());
}
if (typeof window !== "undefined") window.gamidaScope = gamidaScope;
if (typeof global !== "undefined") global.gamidaScope = gamidaScope;

/* ---------------- tela: aviso no topo e escolha no Perfil ---------------- */

/** Mensagem avulsa (ex.: recurso indisponível na gramática); some na próxima troca */
let adHocMessage = "";

/**
 * Mostra o aviso da gramática no topo do app (#grammar-notice). Ordem de prioridade:
 * mensagem avulsa, falha ao carregar as lições, e os avisos de escolha (noticeText).
 */
function renderGrammarNotice() {
  if (typeof document === "undefined") return;
  const box = document.getElementById("grammar-notice");
  const textEl = document.getElementById("grammar-notice-text");
  const action = document.getElementById("grammar-notice-action");
  if (!box || !textEl) return;
  const language = currentLanguage();
  const state = typeof AppState !== "undefined" ? AppState : null;
  const grammar = currentGrammar(language);
  let text = adHocMessage;
  let showAction = false;
  if (!text && state && state.grammarLoadError && grammar) {
    text = `Não foi possível carregar as lições de ${grammar.short}. Confira a internet e recarregue a página; se continuar, escolha outra gramática em Perfil → Gramática de estudo.`;
    showAction = true;
  }
  if (!text) {
    text = noticeText(language);
    showAction = !!text && resolveGrammar(language).notice !== "none";
  }
  textEl.textContent = text;
  box.classList.toggle("hidden", !text);
  if (action) action.classList.toggle("hidden", !showAction);
}

function showGrammarMessage(text) {
  adHocMessage = text || "";
  renderGrammarNotice();
}

function clearGrammarMessage() {
  adHocMessage = "";
  renderGrammarNotice();
}

/** Abre o Perfil na escolha de gramática */
function openGrammarChoice() {
  clearGrammarMessage();
  if (typeof window !== "undefined" && typeof window.switchTab === "function") window.switchTab("profile");
  if (typeof document !== "undefined") {
    const card = document.getElementById("grammar-card");
    if (card && card.scrollIntoView) card.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

/** Cartão "Gramática de estudo" do Perfil: uma lista de opções por idioma */
function renderGrammarChoices() {
  if (typeof document === "undefined") return;
  const root = document.getElementById("grammar-choice-root");
  if (!root) return;
  const esc = typeof escapeHTML === "function" ? escapeHTML : (v) => String(v == null ? "" : v);
  root.innerHTML = ["hebrew", "greek"].map((language) => {
    const options = listGrammars(language);
    const lang = LANGUAGE_NAMES[language];
    if (options.length === 0) {
      return `<fieldset class="grammar-choice"><legend class="field-label">${esc(lang)}</legend><p class="text-sm text-slate-400">Nenhuma gramática disponível ainda.</p></fieldset>`;
    }
    const current = currentGrammar(language);
    const items = options.map((g) => {
      const checked = current && current.id === g.id;
      return `<label class="grammar-choice__option${checked ? " grammar-choice__option--on" : ""}">
          <input type="radio" name="grammar-${esc(language)}" value="${esc(g.id)}" ${checked ? "checked" : ""}
            data-on-change="chooseGrammar('${esc(language)}', this.value)" />
          <span><strong class="text-slate-100">${esc(g.short)}</strong>
          <span class="block text-xs text-slate-400">${esc(g.title)} · ${esc(g.author)}</span></span>
        </label>`;
    }).join("");
    const single = options.length === 1
      ? '<p class="text-xs text-slate-500">Por enquanto, esta é a única gramática deste idioma.</p>'
      : "";
    return `<fieldset class="grammar-choice"><legend class="field-label">${esc(lang)}</legend>${items}${single}</fieldset>`;
  }).join("");
}

/**
 * Troca a gramática de um idioma. Se for o idioma em estudo, recarrega as lições
 * e o progresso daquela gramática (o da outra fica guardado).
 */
async function chooseGrammar(language, id) {
  const status = typeof document !== "undefined" ? document.getElementById("grammar-choice-status") : null;
  const say = (msg) => { if (status) status.textContent = msg; };
  const previous = currentGrammar(language);
  if (previous && previous.id === id && readChoice(language) === id) {
    say("");
    return true;
  }
  const isCurrent = language === currentLanguage();
  if (isCurrent && typeof window !== "undefined" && typeof window.confirmLeaveActiveSession === "function" && !window.confirmLeaveActiveSession()) {
    renderGrammarChoices();
    return false;
  }
  if (!setGrammar(language, id)) {
    say("Não foi possível escolher esta gramática. Tente de novo.");
    renderGrammarChoices();
    return false;
  }
  adHocMessage = "";
  const grammar = getGrammar(id);
  if (isCurrent && typeof window !== "undefined" && typeof window.reloadStudyData === "function") {
    await window.reloadStudyData();
  }
  renderGrammarChoices();
  renderGrammarNotice();
  const lang = (LANGUAGE_NAMES[language] || language).toLowerCase();
  say(`Gramática de ${lang}: ${grammar.short}. O progresso de cada gramática fica guardado separadamente.`);
  return true;
}

GrammarModule.renderGrammarNotice = renderGrammarNotice;
GrammarModule.showGrammarMessage = showGrammarMessage;
GrammarModule.clearGrammarMessage = clearGrammarMessage;
GrammarModule.openGrammarChoice = openGrammarChoice;
GrammarModule.renderGrammarChoices = renderGrammarChoices;
GrammarModule.chooseGrammar = chooseGrammar;
GrammarModule.gamidaScope = gamidaScope;
if (typeof window !== "undefined") {
  window.chooseGrammar = chooseGrammar;
  window.openGrammarChoice = openGrammarChoice;
  window.clearGrammarMessage = clearGrammarMessage;
}
