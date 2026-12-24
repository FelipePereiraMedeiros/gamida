/*! Gamida — Copyright (c) 2026 Felipe Pereira Medeiros. Todos os direitos reservados. Software proprietário: uso, cópia, modificação e distribuição sujeitos ao arquivo LICENSE. */
/**
 * ==========================================================================
 * Gamida - Editor de gramática em formulário
 * ==========================================================================
 * Criar ou editar uma gramática própria sem escrever JSON: dados, lições, palavras e
 * frases. As regras (o que falta, rascunho, mudança de grafia) estão em
 * js/modules/grammar-draft.js; a conferência final é a da importação (grammar-packs.js).
 *
 * Tudo o que se escreve vai para o rascunho no aparelho; a gramática em uso só muda em
 * "Salvar gramática". Script comum (sem módulo), carregado antes do js/app.js.
 */

const GRAMMAR_WORD_TYPES = ["Substantivo", "Substantivo (m)", "Substantivo (f)", "Verbo", "Adjetivo", "Preposição", "Pronome", "Advérbio", "Conjunção", "Artigo", "Partícula", "Numeral", "Nome próprio", "Interjeição"];
const GRAMMAR_KINDS = {
  items: { one: "palavra", many: "palavras", tab: "Palavras", add: "Acrescentar palavra", edit: "Editar palavra", fresh: "Nova palavra" },
  sentences: { one: "frase", many: "frases", tab: "Frases", add: "Acrescentar frase", edit: "Editar frase", fresh: "Nova frase" },
};

/** Rascunho aberto no editor (GrammarDraft) */
let grammarDraft = null;
let grammarDraftTimer = 0;
// Erros do formulário de palavra (por "new" ou "edit"), problemas ao concluir e palavras que mudaram de grafia
let grammarFormErrors = {};
let grammarProblems = [];
let grammarRenames = null;

const countOf = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const missingText = (n) => `${n === 1 ? "Falta" : "Faltam"} ${countOf(n, "acerto", "acertos")} antes de concluir`;
const openLesson = () => grammarDraft.pack.chapters.find((c) => c.id === grammarDraft.open) || null;

/* ---------------- abrir, guardar e descartar o rascunho ---------------- */

/** Aviso do rascunho guardado, em Gerenciar conteúdo */
async function renderGrammarDraftNotice() {
  const box = document.getElementById("grammar-draft-notice");
  if (!box) return;
  const draft = grammarDraft && grammarDraft.changedAt ? grammarDraft : await GrammarDraft.load();
  box.classList.toggle("hidden", !draft);
  box.innerHTML = draft ? `<div class="grammar-item__text">
      <b>Rascunho: ${escapeHTML(draft.pack.title || "gramática sem título")}</b>
      <span>${countOf(draft.pack.chapters.length, "lição", "lições")} · alterado em ${escapeHTML(new Date(draft.changedAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }))}</span>
    </div>
    <div class="grammar-item__actions">
      <button type="button" class="btn-secondary" data-on-click="continueGrammarDraft()">Continuar</button>
      <button type="button" class="btn-danger" data-on-click="discardGrammarDraft()">Descartar</button>
    </div>` : "";
}

/** Só há um rascunho por vez: abrir outro apaga o que não foi salvo, com aviso */
async function replaceGrammarDraft(next) {
  const current = grammarDraft && grammarDraft.changedAt ? grammarDraft : await GrammarDraft.load();
  if (current) {
    if (current.pack.id && current.pack.id === next.pack.id) return showGrammarEditor(current);
    if (!confirm(`Há um rascunho de “${current.pack.title || "gramática sem título"}” que ainda não foi salvo como gramática. Começar outro apaga esse rascunho. Continuar?`)) return false;
    await GrammarDraft.discard();
  }
  return showGrammarEditor(next);
}

function showGrammarEditor(draft) {
  grammarDraft = draft;
  grammarFormErrors = {};
  grammarProblems = [];
  grammarRenames = null;
  switchTab("grammar-editor");
  renderGrammarEditor();
  grammarEditorSay("");
  showGrammarDraftTime();
  return true;
}

function createGrammar() {
  return replaceGrammarDraft(GrammarDraft.create(AppState.language));
}

async function editGrammar(id) {
  const grammar = GamidaGrammars.get(id);
  const pack = grammar && await GrammarPacks.getContent(id);
  if (!pack) {
    showGrammarStatus("❌ O conteúdo desta gramática não está neste aparelho. Importe o arquivo de novo.", "rose-400");
    return false;
  }
  // Como o aluno a vê: com as lições que ele editou em JSON
  return replaceGrammarDraft(GrammarDraft.fromPack(pack, await DataLoader.loadChapters(grammar.language, grammar)));
}

async function continueGrammarDraft() {
  const draft = grammarDraft && grammarDraft.changedAt ? grammarDraft : await GrammarDraft.load();
  return draft ? showGrammarEditor(draft) : false;
}

async function discardGrammarDraft() {
  if (!confirm("Descartar o rascunho? O que você escreveu nele e não salvou como gramática será apagado.")) return;
  await forgetGrammarDraft();
  switchTab("manage");
  showGrammarStatus("Rascunho descartado.");
}

async function forgetGrammarDraft() {
  clearTimeout(grammarDraftTimer);
  grammarDraftTimer = 0;
  grammarDraft = null;
  await GrammarDraft.discard();
}

/** Marca a mudança; a gravação espera uma pausa na digitação */
function touchGrammarDraft(delay = 300) {
  grammarDraft.changedAt = Date.now();
  clearTimeout(grammarDraftTimer);
  grammarDraftTimer = setTimeout(saveGrammarDraftNow, delay);
}

async function saveGrammarDraftNow() {
  if (!grammarDraftTimer || !grammarDraft) return;
  clearTimeout(grammarDraftTimer);
  grammarDraftTimer = 0;
  const saved = await GrammarDraft.save(grammarDraft);
  if (saved) showGrammarDraftTime();
  else grammarEditorSay("Não há espaço neste aparelho para guardar o rascunho. Exporte o arquivo antes de sair desta página.", true);
}

function showGrammarDraftTime() {
  const node = document.getElementById("grammar-editor-saved");
  if (!node) return;
  node.textContent = grammarDraft && grammarDraft.changedAt
    ? `Rascunho guardado neste aparelho às ${new Date(grammarDraft.changedAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}.`
    : "O que você escrever fica guardado neste aparelho como rascunho.";
}

/** Mensagem lida pelos leitores de tela */
function grammarEditorSay(text, bad = false) {
  const node = document.getElementById("grammar-editor-status");
  if (!node) return;
  node.textContent = text;
  node.className = `profile-note${bad ? " is-bad" : ""}`;
}

if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", saveGrammarDraftNow);
  window.addEventListener("pagehide", saveGrammarDraftNow);
}

/* ---------------- desenho ---------------- */

const termAttrs = () => (grammarDraft.pack.language === "greek" ? 'lang="grc" dir="ltr" class="greek-text"' : 'lang="he" dir="rtl" class="hebrew-text"');

function grammarField({ id, label, value, help = "", error = "", attrs = "", area = 0, max = 160 }) {
  const described = [help && `${id}-help`, error && `${id}-error`].filter(Boolean).join(" ");
  const common = `id="${id}" maxlength="${max}" autocomplete="off" ${attrs.includes("class=") ? attrs.replace('class="', 'class="control-select ge-input ') : `class="control-select ge-input" ${attrs}`}${described ? ` aria-describedby="${described}"` : ""}${error ? ' aria-invalid="true"' : ""}`;
  return `<div class="ge-field">
    <label class="field-label" for="${id}">${label}</label>
    ${area ? `<textarea ${common} rows="${area}">${escapeHTML(value)}</textarea>` : `<input type="text" ${common} value="${escapeHTML(value)}" />`}
    ${help ? `<p class="profile-note" id="${id}-help">${help}</p>` : ""}
    ${error ? `<p class="profile-note is-bad" id="${id}-error">${escapeHTML(error)}</p>` : ""}
  </div>`;
}

/** Formulário de palavra ou frase: "new" (no alto da lista) ou "edit" (no lugar do item) */
function grammarEntryForm(which, kind, values, hasAnalysis = false) {
  const words = GRAMMAR_KINDS[kind];
  const errors = grammarFormErrors[which] || {};
  const language = grammarDraft.pack.language === "greek" ? "grego" : "hebraico";
  const types = kind === "items" ? GRAMMAR_WORD_TYPES : ["Frase", "Expressão"];
  const options = values.type && !types.includes(values.type) ? [...types, values.type] : types;
  const id = (field) => `ge-${which}-${field}`;
  return `<form class="ge-form" data-form="${which}" aria-label="${which === "new" ? words.fresh : words.edit}" novalidate>
    ${grammarField({ id: id("term"), label: `${words.tab.slice(0, -1)} em ${language}`, value: values.term, error: errors.term, attrs: `${termAttrs()} spellcheck="false" autocapitalize="off" data-entry="${which}" data-field="term"`, max: 2000,
    help: hasAnalysis ? "Mudar o texto desta frase apaga a análise palavra por palavra que ela tem." : "" })}
    ${grammarField({ id: id("translations"), label: "Traduções", value: values.translations, error: errors.translations, attrs: `data-entry="${which}" data-field="translations"`, area: 2, max: 20000, help: "Uma por linha. A primeira aparece nas alternativas; as outras também valem como certas." })}
    <div class="ge-row">
      ${grammarField({ id: id("transliteration"), label: "Transliteração (opcional)", value: values.transliteration, attrs: `spellcheck="false" autocapitalize="off" data-entry="${which}" data-field="transliteration"`, max: 2000 })}
      <div class="ge-field">
        <label class="field-label" for="${id("type")}">${kind === "items" ? "Classe (opcional)" : "Tipo"}</label>
        <select id="${id("type")}" class="control-select ge-input" data-entry="${which}" data-field="type">
          ${kind === "items" ? '<option value="">Não informar</option>' : ""}
          ${options.map((t) => `<option value="${escapeHTML(t)}"${t === values.type ? " selected" : ""}>${escapeHTML(t)}</option>`).join("")}
        </select>
      </div>
    </div>
    <div class="ge-actions">
      <button type="submit" class="${which === "new" ? "answer-btn" : "btn-secondary"}">${which === "new" ? words.add : "Guardar mudança"}</button>
      ${which === "edit" ? '<button type="button" class="btn-secondary" data-act="cancel-edit">Cancelar</button>' : ""}
    </div>
  </form>`;
}

/** Subir, descer, abrir e excluir: os mesmos botões para lições, palavras e frases */
function grammarRowButtons(index, total, name, openAct, openLabel) {
  const label = escapeHTML(name);
  return `<div class="ge-item__actions">
    <button type="button" class="btn-secondary ge-icon" data-act="up" data-index="${index}" aria-label="Subir ${label}"${index === 0 ? " disabled" : ""}>↑</button>
    <button type="button" class="btn-secondary ge-icon" data-act="down" data-index="${index}" aria-label="Descer ${label}"${index === total - 1 ? " disabled" : ""}>↓</button>
    <button type="button" class="btn-secondary" data-act="${openAct}" data-index="${index}" aria-label="${openLabel} ${label}">${openLabel}</button>
    <button type="button" class="btn-danger" data-act="remove" data-index="${index}" aria-label="Excluir ${label}">Excluir</button>
  </div>`;
}

function grammarHomeView() {
  const { pack } = grammarDraft;
  const locked = GrammarDraft.hasEntries(grammarDraft) || !!GamidaGrammars.get(pack.id);
  const problems = grammarProblems.slice(0, 8);
  return `<div class="profile-card">
      <h3 class="profile-card__title">Dados da gramática</h3>
      <div class="ge-field">
        <label class="field-label" for="ge-language">Idioma</label>
        <select id="ge-language" class="control-select ge-input" data-meta="language"${locked ? ' disabled aria-describedby="ge-language-help"' : ""}>
          <option value="hebrew"${pack.language === "hebrew" ? " selected" : ""}>Hebraico</option>
          <option value="greek"${pack.language === "greek" ? " selected" : ""}>Grego</option>
        </select>
        ${locked ? '<p class="profile-note" id="ge-language-help">O idioma não muda depois que há palavras.</p>' : ""}
      </div>
      ${grammarField({ id: "ge-title", label: "Título", value: pack.title, attrs: 'data-meta="title"' })}
      ${grammarField({ id: "ge-author", label: "Autor", value: pack.author, attrs: 'data-meta="author"' })}
      ${grammarField({ id: "ge-source", label: "Origem do conteúdo", value: pack.source, attrs: 'data-meta="source"', area: 2, max: 400, help: "De onde vêm as palavras e as frases, e com que direito você as usa. Por exemplo: “Lista própria, escrita para a turma de 2027”. Aparece no rodapé." })}
      <p class="profile-note"><b>Use só conteúdo seu ou que você tenha autorização para usar.</b> As listas, as frases e as explicações de um livro pertencem a quem o escreveu.</p>
    </div>
    <div class="profile-card">
      <h3 class="profile-card__title">Lições (${pack.chapters.length})</h3>
      ${pack.chapters.length ? `<ol class="ge-list" aria-label="Lições, na ordem de estudo">${pack.chapters.map((c, i) => `<li class="ge-item">
        <div class="ge-item__text"><b>${escapeHTML(c.title || "Lição sem título")}</b><span>${countOf(c.items.length, "palavra", "palavras")}${c.sentences.length ? ` · ${countOf(c.sentences.length, "frase", "frases")}` : ""}</span></div>
        ${grammarRowButtons(i, pack.chapters.length, c.title || "lição sem título", "open", "Abrir")}
      </li>`).join("")}</ol>` : '<p class="profile-note">Nenhuma lição ainda. Comece pela primeira.</p>'}
      <form class="ge-form ge-form--line" data-form="lesson" novalidate>
        ${grammarField({ id: "ge-new-lesson", label: "Título da nova lição", value: "", error: (grammarFormErrors.lesson || {}).title, attrs: 'placeholder="Lição 1 - Primeiras palavras"' })}
        <button type="submit" class="btn-secondary">Acrescentar lição</button>
      </form>
    </div>
    <div class="profile-card">
      <h3 class="profile-card__title">Concluir</h3>
      <p class="profile-note">Ao salvar, a gramática fica neste aparelho, pronta para estudar. O arquivo exportado serve para outros alunos importarem.</p>
      ${problems.length ? `<div class="ge-problems" id="ge-problems" tabindex="-1" role="group" aria-label="O que falta">
        <p class="profile-note is-bad">${missingText(grammarProblems.length)}:</p>
        <ul>${problems.map((p, i) => `<li>${p.field ? `<button type="button" class="link-btn" data-act="fix" data-index="${i}">${escapeHTML(p.text)}</button>` : escapeHTML(p.text)}</li>`).join("")}</ul>
        ${grammarProblems.length > problems.length ? `<p class="profile-note">E mais ${grammarProblems.length - problems.length}.</p>` : ""}
      </div>` : ""}
      ${grammarRenames ? grammarRenamePanel() : `<div class="ge-actions">
        <button type="button" class="answer-btn" data-act="save">Salvar gramática</button>
        <button type="button" class="btn-secondary" data-act="export">Exportar arquivo</button>
        <button type="button" class="btn-danger" data-on-click="discardGrammarDraft()">Descartar rascunho</button>
      </div>`}
    </div>`;
}

/** Pergunta, antes de salvar, o que fazer com o progresso das palavras que mudaram de grafia */
function grammarRenamePanel() {
  const attrs = termAttrs();
  return `<div class="ge-problems" id="ge-renames" tabindex="-1" role="group" aria-labelledby="ge-renames-title">
    <p id="ge-renames-title"><b>${grammarRenames.length === 1 ? "Uma palavra que você já estuda mudou de grafia." : `${grammarRenames.length} palavras que você já estuda mudaram de grafia.`}</b></p>
    <p class="profile-note">Para o Gamida, a grafia nova é outra palavra. Marcada, ela recebe a revisão, o domínio e a estrela que a antiga tem neste perfil; desmarcada, começa do zero. Em outros perfis e aparelhos, ela começa do zero.</p>
    <ul class="ge-renames">${grammarRenames.map((r, i) => `<li><label><input type="checkbox" data-rename="${i}"${r.keep ? " checked" : ""} /> <span><bdi ${attrs}>${escapeHTML(r.from)}</bdi> agora é <bdi ${attrs}>${escapeHTML(r.to)}</bdi></span></label></li>`).join("")}</ul>
    <div class="ge-actions">
      <button type="button" class="answer-btn" data-act="save">Salvar gramática</button>
      <button type="button" class="btn-secondary" data-act="back-to-edit">Voltar a editar</button>
    </div>
  </div>`;
}

function grammarLessonView(chapter) {
  const { kind, edit, entries } = grammarDraft;
  const words = GRAMMAR_KINDS[kind];
  const list = chapter[kind];
  const attrs = termAttrs();
  const tables = (chapter.paradigms || []).length;
  const fresh = entries[GrammarDraft.entryKey(chapter.id, kind)] || { ...GrammarDraft.EMPTY_ENTRY, type: kind === "sentences" ? "Frase" : "" };
  return `<div class="profile-card">
      <button type="button" class="back-link" data-act="close-lesson">← Todas as lições</button>
      ${grammarField({ id: "ge-lesson-title", label: "Título da lição", value: chapter.title, attrs: "data-lesson-title", help: "“Lição 3 - Assunto” dá o nome curto usado nos jogos." })}
      ${tables ? `<p class="profile-note">Esta lição tem também ${countOf(tables, "tabela ou grafo, que não se edita", "tabelas ou grafos, que não se editam")} aqui e continua${tables === 1 ? "" : "m"} como está${tables === 1 ? "" : "o"}.</p>` : ""}
    </div>
    <div class="ge-kinds" role="group" aria-label="O que editar">
      ${Object.keys(GRAMMAR_KINDS).map((k) => `<button type="button" class="btn-secondary${k === kind ? " is-active" : ""}" data-act="kind" data-kind="${k}" aria-pressed="${k === kind}">${GRAMMAR_KINDS[k].tab} (${chapter[k].length})</button>`).join("")}
    </div>
    <div class="profile-card">
      <h3 class="profile-card__title">${words.fresh}</h3>
      ${grammarEntryForm("new", kind, fresh)}
    </div>
    <div class="profile-card">
      <h3 class="profile-card__title">${words.tab} da lição (${list.length})</h3>
      ${list.length ? `<ol class="ge-list">${list.map((item, i) => (edit && edit.index === i
    ? `<li class="ge-item ge-item--edit">${grammarEntryForm("edit", kind, edit.values, !!item.tokens)}</li>`
    : `<li class="ge-item">
          <div class="ge-item__text">
            <b><bdi ${attrs}>${escapeHTML(item.term)}</bdi>${item.transliteration ? ` <small>${escapeHTML(item.transliteration)}</small>` : ""}</b>
            <span>${escapeHTML(glossText(item.translations, "; "))}${item.type && kind === "items" ? ` · ${escapeHTML(item.type)}` : ""}</span>
          </div>
          ${grammarRowButtons(i, list.length, item.term, "edit", "Editar")}
        </li>`)).join("")}</ol>` : `<p class="profile-note">Nenhuma ${words.one} nesta lição ainda.</p>`}
    </div>`;
}

/** Redesenha o editor; focus é um seletor dentro dele */
function renderGrammarEditor(focus = "") {
  const root = document.getElementById("grammar-editor");
  if (!root || !grammarDraft) return;
  const chapter = openLesson();
  root.innerHTML = chapter ? grammarLessonView(chapter) : grammarHomeView();
  if (!focus) return;
  const target = root.querySelector(focus);
  if (target) target.focus();
}

/* ---------------- ações ---------------- */

/** Texto digitado: vai direto para o rascunho, sem redesenhar (o cursor fica onde está) */
function onGrammarEditorInput(event) {
  const el = event.target;
  const { meta, entry, field, rename } = el.dataset;
  if (rename !== undefined) {
    grammarRenames[Number(rename)].keep = el.checked;
    return;
  }
  if (meta === "language") {
    grammarDraft.pack.language = el.value;
  } else if (meta) {
    grammarDraft.pack[meta] = el.value;
  } else if (el.hasAttribute("data-lesson-title")) {
    openLesson().title = el.value;
  } else if (entry === "edit") {
    grammarDraft.edit.values[field] = el.value;
  } else if (entry === "new") {
    const key = GrammarDraft.entryKey(grammarDraft.open, grammarDraft.kind);
    const values = grammarDraft.entries[key] || { ...GrammarDraft.EMPTY_ENTRY, type: grammarDraft.kind === "sentences" ? "Frase" : "" };
    grammarDraft.entries[key] = { ...values, [field]: el.value };
  } else {
    return;
  }
  grammarRenames = null;
  clearFieldError(el);
  touchGrammarDraft();
}

/** O campo voltou a ser editado: o erro dele não vale mais */
function clearFieldError(el) {
  if (!el.hasAttribute("aria-invalid")) return;
  el.removeAttribute("aria-invalid");
  document.getElementById(`${el.id}-error`).remove();
  Object.values(grammarFormErrors).forEach((errors) => { delete errors[el.dataset.field || "title"]; });
  grammarEditorSay("");
}

/** Mostra os erros do formulário e leva o foco ao primeiro campo com problema */
function showGrammarFormErrors(which, errors) {
  grammarFormErrors = { [which]: errors };
  const [field] = Object.keys(errors);
  renderGrammarEditor(`#ge-${which === "lesson" ? "new-lesson" : `${which}-${field}`}`);
  grammarEditorSay(Object.values(errors).join(" "), true);
}

/**
 * Fecha a edição em andamento, guardando o que foi escrito
 * @returns {boolean} false quando há erro (mostrado no formulário) ou o professor desistiu
 */
function commitGrammarEdit() {
  const { edit, kind } = grammarDraft;
  const chapter = openLesson();
  if (!edit || !chapter) return true;
  const item = chapter[kind][edit.index];
  const errors = GrammarDraft.entryErrors(grammarDraft, { chapter, kind, index: edit.index }, edit.values);
  if (Object.keys(errors).length) {
    showGrammarFormErrors("edit", errors);
    return false;
  }
  const next = GrammarDraft.applyEntry(item, edit.values, kind);
  if (item.tokens && !next.tokens && !confirm("O texto da frase mudou. A análise palavra por palavra que ela tinha não serve mais e será apagada. Continuar?")) return false;
  chapter[kind][edit.index] = next;
  grammarDraft.edit = null;
  grammarFormErrors = {};
  touchGrammarDraft();
  return true;
}

function addGrammarEntry() {
  if (!commitGrammarEdit()) return;
  const { kind } = grammarDraft;
  const chapter = openLesson();
  const key = GrammarDraft.entryKey(chapter.id, kind);
  const values = grammarDraft.entries[key] || GrammarDraft.EMPTY_ENTRY;
  const errors = GrammarDraft.entryErrors(grammarDraft, { chapter, kind, index: null }, values);
  if (Object.keys(errors).length) {
    showGrammarFormErrors("new", errors);
    return;
  }
  const item = GrammarDraft.applyEntry({}, { ...values, type: values.type || (kind === "sentences" ? "Frase" : "") }, kind);
  chapter[kind].push(item);
  // A classe fica para a próxima: as listas costumam vir agrupadas por ela
  grammarDraft.entries[key] = { ...GrammarDraft.EMPTY_ENTRY, type: values.type };
  grammarFormErrors = {};
  touchGrammarDraft();
  renderGrammarEditor("#ge-new-term");
  grammarEditorSay(`${item.term} acrescentada. A lição tem ${countOf(chapter[kind].length, GRAMMAR_KINDS[kind].one, GRAMMAR_KINDS[kind].many)}.`);
}

function addGrammarLesson() {
  const input = document.getElementById("ge-new-lesson");
  if (!input.value.trim()) {
    showGrammarFormErrors("lesson", { title: "Escreva o título da lição." });
    return;
  }
  const chapter = GrammarDraft.newChapter(grammarDraft, input.value);
  goToGrammarLesson(chapter.id);
  touchGrammarDraft();
  grammarEditorSay(`Lição “${chapter.title}” criada. Acrescente a primeira palavra.`);
}

/** Abre uma lição (ou volta à lista, com id null) */
function goToGrammarLesson(id, { kind = "items", focus = "#ge-new-term" } = {}) {
  grammarEditorSay("");
  grammarFormErrors = {};
  grammarProblems = [];
  grammarDraft.open = id;
  grammarDraft.kind = kind;
  grammarDraft.edit = null;
  renderGrammarEditor(focus);
  window.scrollTo(0, 0);
}

/** Do problema apontado ao concluir para o campo que o resolve */
function fixGrammarProblem({ chapter, kind, index, field }) {
  if (chapter === undefined) {
    renderGrammarEditor(field === "new-lesson" ? "#ge-new-lesson" : `#ge-${field}`);
    return;
  }
  const lesson = grammarDraft.pack.chapters[chapter];
  goToGrammarLesson(lesson.id, { kind: kind || "items", focus: `#ge-${index === null ? "new-" : ""}${field}` });
  if (Number.isInteger(index)) startGrammarEdit(index, field);
}

function startGrammarEdit(index, field = "term") {
  if (!commitGrammarEdit()) return;
  grammarFormErrors = {};
  grammarEditorSay("");
  grammarDraft.edit = { index, values: GrammarDraft.entryValues(openLesson()[grammarDraft.kind][index]) };
  renderGrammarEditor(`#ge-edit-${field}`);
}

function moveGrammarRow(index, step) {
  if (!commitGrammarEdit()) return;
  const chapter = openLesson();
  const list = chapter ? chapter[grammarDraft.kind] : grammarDraft.pack.chapters;
  const to = GrammarDraft.move(list, index, step);
  touchGrammarDraft();
  // O foco acompanha o item; na ponta da lista, passa para o botão que ainda serve
  const act = to === 0 ? "down" : to === list.length - 1 ? "up" : step < 0 ? "up" : "down";
  renderGrammarEditor(`[data-act="${act}"][data-index="${to}"]`);
  grammarEditorSay(`${chapter ? list[to].term : list[to].title} agora é a ${to + 1}ª de ${list.length}.`);
}

function removeGrammarRow(index) {
  if (!commitGrammarEdit()) return;
  const chapter = openLesson();
  const { kind } = grammarDraft;
  const list = chapter ? chapter[kind] : grammarDraft.pack.chapters;
  const target = list[index];
  const text = chapter
    ? `Excluir a ${GRAMMAR_KINDS[kind].one} “${target.term}” desta lição?\n\nO que você já aprendeu dela continua guardado.`
    : `Excluir a lição “${target.title}”, com ${countOf(target.items.length, "palavra", "palavras")} e ${countOf(target.sentences.length, "frase", "frases")}?\n\nO que você já aprendeu dessas palavras continua guardado.`;
  if (!confirm(text)) return;
  if (chapter) list.splice(index, 1);
  else GrammarDraft.removeChapter(grammarDraft, index);
  touchGrammarDraft();
  renderGrammarEditor(list.length ? `[data-act="remove"][data-index="${Math.min(index, list.length - 1)}"]` : chapter ? "#ge-new-term" : "#ge-new-lesson");
  grammarEditorSay(`${chapter ? target.term : `Lição “${target.title}”`} excluída.`);
}

/** Confere o rascunho; com problemas, mostra a lista e devolve null */
function finishedGrammarPack() {
  if (!commitGrammarEdit()) return null;
  grammarProblems = GrammarDraft.problems(grammarDraft);
  if (!grammarProblems.length) return GrammarDraft.toPack(grammarDraft);
  grammarRenames = null;
  renderGrammarEditor("#ge-problems");
  grammarEditorSay(`${missingText(grammarProblems.length)}.`, true);
  return null;
}

function exportGrammarDraft() {
  const pack = finishedGrammarPack();
  if (!pack) return;
  touchGrammarDraft(); // o identificador, criado agora, precisa ser o mesmo ao salvar
  renderGrammarEditor('[data-act="export"]');
  downloadTextFile(GrammarDraft.toFile(pack), `gamida-gramatica-${pack.id}.json`);
  grammarEditorSay("Arquivo exportado. Quem o receber importa em Perfil › Gerenciar conteúdo.");
}

/** Mudou de grafia e tem progresso ou estrela neste perfil */
function studiedRenames() {
  const { language } = grammarDraft.pack;
  const { srs, mastery } = SRSModule.retentionOf(language);
  const favorites = FavoritesModule.load(language);
  return GrammarDraft.renamed(grammarDraft).filter(({ from }) => srs[from] || mastery[from] || favorites.includes(from));
}

let grammarSaving = false;

/** Dois toques seguidos em "Salvar" salvam uma vez só */
async function saveGrammarFromEditor() {
  if (grammarSaving) return;
  grammarSaving = true;
  try {
    await installGrammarDraft();
  } finally {
    grammarSaving = false;
  }
}

async function installGrammarDraft() {
  const pack = finishedGrammarPack();
  if (!pack) return;
  if (!grammarRenames) {
    const renames = studiedRenames();
    if (renames.length) {
      grammarRenames = renames.map((r) => ({ ...r, keep: true }));
      renderGrammarEditor("#ge-renames");
      return;
    }
  }
  const existing = GamidaGrammars.get(pack.id);
  if (existing) {
    const content = await GrammarPacks.getContent(pack.id);
    const now = content && GrammarDraft.fingerprint(content, await DataLoader.loadChapters(existing.language, existing));
    if (now !== grammarDraft.base && !confirm(`“${existing.title}” mudou neste aparelho depois que este rascunho foi aberto (outra importação ou uma lição editada em JSON). Salvar põe o rascunho no lugar dessas mudanças. Continuar?`)) return;
  } else if (!confirm(`Salvar "${pack.title}", de ${pack.author}, neste aparelho?\n\nOrigem declarada: ${pack.source}\n\nUse só conteúdo seu ou que você tenha autorização para usar.`)) {
    return;
  }
  try {
    const grammar = await GrammarPacks.install({ ...pack, importedAt: Date.now() }, { replaceEdits: true });
    GamidaGrammars.markUsed(grammar.id);
    const kept = (grammarRenames || []).filter((r) => r.keep);
    if (kept.length) {
      SRSModule.copyRetention(grammar.language, kept);
      const favorites = FavoritesModule.load(grammar.language);
      FavoritesModule.save(grammar.language, [...favorites, ...kept.filter((r) => favorites.includes(r.from)).map((r) => r.to)]);
    }
    await forgetGrammarDraft();
    // Já estava aberta: mostra o conteúdo novo
    if (grammar.language === AppState.language && GamidaGrammars.active(AppState.language).id === grammar.id) await openGrammar(grammar);
    applyLanguageUI();
    switchTab("manage");
    const inUse = GamidaGrammars.active(grammar.language).id === grammar.id;
    showGrammarStatus(`✅ “${grammar.title}” salva neste aparelho.${inUse ? "" : " Para estudar por ela, toque em Estudar."}`, "emerald-400");
  } catch (err) {
    grammarEditorSay(`${err.message} O rascunho continua aberto: exporte o arquivo para não perdê-lo.`, true);
  }
}

function onGrammarEditorClick(event) {
  const btn = event.target.closest("[data-act]");
  if (!btn || !grammarDraft) return;
  const index = Number(btn.dataset.index);
  ({
    open: () => goToGrammarLesson(grammarDraft.pack.chapters[index].id),
    "close-lesson": () => {
      if (!commitGrammarEdit()) return;
      const at = grammarDraft.pack.chapters.findIndex((c) => c.id === grammarDraft.open);
      goToGrammarLesson(null, { focus: `[data-act="open"][data-index="${at}"]` });
    },
    kind: () => { if (commitGrammarEdit()) goToGrammarLesson(grammarDraft.open, { kind: btn.dataset.kind, focus: `[data-kind="${btn.dataset.kind}"]` }); },
    up: () => moveGrammarRow(index, -1),
    down: () => moveGrammarRow(index, 1),
    edit: () => startGrammarEdit(index),
    "cancel-edit": () => {
      const { index: at } = grammarDraft.edit;
      grammarDraft.edit = null;
      grammarFormErrors = {};
      grammarEditorSay("");
      touchGrammarDraft();
      renderGrammarEditor(`[data-act="edit"][data-index="${at}"]`);
    },
    remove: () => removeGrammarRow(index),
    fix: () => fixGrammarProblem(grammarProblems[index]),
    save: () => saveGrammarFromEditor(),
    export: () => exportGrammarDraft(),
    "back-to-edit": () => {
      grammarRenames = null;
      renderGrammarEditor('[data-act="save"]');
    },
  })[btn.dataset.act]();
}

function onGrammarEditorSubmit(event) {
  event.preventDefault();
  const { form } = event.target.dataset;
  if (form === "lesson") addGrammarLesson();
  if (form === "new") addGrammarEntry();
  if (form === "edit") {
    const { index } = grammarDraft.edit;
    if (!commitGrammarEdit()) return;
    renderGrammarEditor(`[data-act="edit"][data-index="${index}"]`);
    grammarEditorSay("Mudança guardada no rascunho.");
  }
}

if (typeof document !== "undefined") {
  const root = document.getElementById("grammar-editor");
  if (root) {
    root.addEventListener("input", onGrammarEditorInput);
    root.addEventListener("click", onGrammarEditorClick);
    root.addEventListener("submit", onGrammarEditorSubmit);
  }
}
