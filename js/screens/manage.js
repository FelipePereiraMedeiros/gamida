/*! Gamida — Copyright (c) 2026 Felipe Pereira Medeiros. Todos os direitos reservados. Software proprietário: uso, cópia, modificação e distribuição sujeitos ao arquivo LICENSE. */
/**
 * ==========================================================================
 * Gamida - Gerenciar conteúdo: capítulos e backup
 * ==========================================================================
 * Restaurar o vocabulário original, importar e exportar, e o editor de
 * capítulos em JSON (aberto pelo Perfil).
 * 
 * Script comum (sem módulo), carregado antes do js/app.js: as funções e variáveis
 * daqui são globais e conversam com as do app.js. Ver a tabela de navegação em
 * docs/desenvolvimento.md.
 */

/* ================= DATA MANAGEMENT ================= */
async function resetDefaultChapters() {
  if (!confirm("Deseja restaurar as lições originais da gramática em uso? Quaisquer alterações locais serão perdidas.")) {
    return;
  }
  try {
    await DataLoader.resetChapters(AppState.language);
    const defaults = await DataLoader.fetchDefaultChapters(AppState.language);
    AppState.chapters = FavoritesModule.apply(AppState.language, JSON.parse(JSON.stringify(defaults)));
    AppState.selectedChapterIds = [];
    await DataLoader.saveChapters(AppState.language, AppState.chapters);
    buildDistractorCache();
    setupGlobalChapterDropdown();
    switchTab("practice");
    alert("Capítulos padrão restaurados com sucesso!");
  } catch (e) {
    alert("Erro ao carregar capítulos padrão do arquivo JSON: " + e.message);
  }
}

function exportChaptersJSON() {
  const pathModule = typeof window !== "undefined" ? window.MasteryPathModule : null;
  const grammar = GamidaGrammars.active(AppState.language);
  const backupData = {
    version: APP_VERSION,
    language: AppState.language,
    grammar: grammar.id,
    // A importada vai junto: no outro aparelho ela pode não existir
    grammarPack: grammar.imported ? GrammarPacks.forProfile().find((p) => p.id === grammar.id) : undefined,
    favorites: FavoritesModule.load(AppState.language),
    exportedAt: new Date().toISOString(),
    chapters: AppState.chapters,
    srs: AppState.srs,
    mastery: AppState.mastery,
    masteryPath: pathModule ? pathModule.loadCompleted(AppState.language) : [],
    survivalHighScore: AppState.survivalHighScore,
    activity: typeof window !== "undefined" && window.ActivityModule ? window.ActivityModule.exportActivity() : {},
    dailyGoal: typeof window !== "undefined" && window.ActivityModule ? window.ActivityModule.getDailyGoal() : undefined,
    scribe: typeof window !== "undefined" && window.ScribeModule ? window.ScribeModule.loadProgress(AppState.language) : undefined,
  };
  const languageName = AppState.language === "hebrew" ? "hebraico" : "grego";
  downloadTextFile(JSON.stringify(backupData, null, 2), `gamida_${languageName}${grammar.imported ? `_${grammar.id}` : ""}_capitulos.json`);
}

/** Baixa um texto JSON como arquivo */
function downloadTextFile(content, fileName) {
  const url = URL.createObjectURL(new Blob([content], { type: "application/json;charset=utf-8" }));
  const downloadAnchor = document.createElement("a");
  downloadAnchor.setAttribute("href", url);
  downloadAnchor.setAttribute("download", fileName);
  document.body.appendChild(downloadAnchor);
  downloadAnchor.click();
  setTimeout(() => {
    downloadAnchor.remove();
    URL.revokeObjectURL(url);
  }, 100);
}


/* ================= EDITOR VISUAL & GERENCIADOR DE CAPÍTULOS ================= */

function loadCurrentChapterIntoEditor() {
  const inputEl = document.getElementById("json-input");
  const statusEl = document.getElementById("json-status");
  if (!inputEl) return;

  if (!AppState.currentChapter) {
    if (statusEl) {
      statusEl.textContent = "⚠️ Nenhum capítulo selecionado atualmente.";
      statusEl.className = "text-xs font-mono text-amber-400";
    }
    return;
  }

  // Clona o capítulo atual omitindo propriedades internas transitórias
  const chapData = JSON.parse(JSON.stringify(AppState.currentChapter));
  delete chapData._userModified;

  inputEl.value = JSON.stringify(chapData, null, 2);
  validateChapterJSONInput();

  if (statusEl) {
    statusEl.textContent = `📝 Capítulo "${chapData.title || chapData.id}" carregado!`;
    statusEl.className = "text-xs font-mono text-brand-400";
  }
}

function validateChapterJSONInput() {
  const inputEl = document.getElementById("json-input");
  const statusEl = document.getElementById("json-status");
  const feedbackEl = document.getElementById("json-schema-feedback");
  if (!inputEl) return;

  const raw = inputEl.value.trim();
  if (!raw) {
    if (statusEl) {
      statusEl.textContent = "Pronto";
      statusEl.className = "text-xs font-mono text-slate-500";
    }
    if (feedbackEl) {
      feedbackEl.classList.add("hidden");
      feedbackEl.innerHTML = "";
    }
    return;
  }

  try {
    const parsed = JSON.parse(raw);

    // 1. Caso seja backup completo estruturado
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed) && Array.isArray(parsed.chapters)) {
      if (statusEl) {
        statusEl.textContent = "Backup Estruturado";
        statusEl.className = "text-xs font-mono text-indigo-400";
      }
      if (feedbackEl) {
        feedbackEl.className = "px-3.5 py-2.5 rounded-xl border text-xs font-mono flex items-center justify-between gap-2 bg-indigo-950/40 border-indigo-700/50 text-indigo-300";
        feedbackEl.innerHTML = `
          <span>📦 <strong>Backup Completo</strong> (${parsed.chapters.length} capítulos)</span>
          <span class="text-[11px] text-indigo-400 font-sans">Idioma: ${escapeHTML(parsed.language || "Todos")}</span>
        `;
      }
      return;
    }

    // 2. Caso seja array de capítulos
    if (Array.isArray(parsed)) {
      if (parsed.length === 0) {
        throw new Error("O array JSON de capítulos está vazio.");
      }
      const invalidIdx = parsed.findIndex((c) => !isValidChapter(c));
      if (invalidIdx >= 0) {
        throw new Error(`Capítulo na posição [${invalidIdx}] possui schema incompleto ou inválido.`);
      }
      if (statusEl) {
        statusEl.textContent = `${parsed.length} capítulos válidos`;
        statusEl.className = "text-xs font-mono text-emerald-400";
      }
      if (feedbackEl) {
        feedbackEl.className = "px-3.5 py-2.5 rounded-xl border text-xs font-mono flex items-center justify-between gap-2 bg-emerald-950/40 border-emerald-700/50 text-emerald-300";
        feedbackEl.innerHTML = `
          <span>✅ <strong>Coleção Válida</strong> (${parsed.length} capítulos)</span>
          <span class="text-[11px] text-emerald-400 font-sans">IDs únicos confirmados</span>
        `;
      }
      return;
    }

    // 3. Caso seja um único capítulo
    if (parsed && typeof parsed === "object") {
      if (!parsed.id || typeof parsed.id !== "string" || !parsed.id.trim()) {
        throw new Error("Campo obrigatório 'id' ausente ou vazio.");
      }
      if (!parsed.title || typeof parsed.title !== "string" || !parsed.title.trim()) {
        throw new Error("Campo obrigatório 'title' ausente ou vazio.");
      }
      const items = Array.isArray(parsed.items) ? parsed.items : null;
      if (!items && !Array.isArray(parsed.sentences)) {
        throw new Error("O capítulo precisa conter a coleção 'items' ou 'sentences'.");
      }
      if (items && items.length > 0) {
        const itemInvalid = items.find((it) => {
          const t = it && (it.hebrew || it.term);
          return !t || !Array.isArray(it.translations) || it.translations.length === 0;
        });
        if (itemInvalid) {
          throw new Error("Um ou mais vocábulos não possuem termo principal ou traduções válidas.");
        }
      }
      // A mesma regra que o botão Salvar aplica: "válido" aqui não pode virar "formato inválido" lá
      if (!isValidChapter(parsed)) {
        throw new Error("Cada palavra ou frase precisa de 'hebrew' ou 'term' e de 'translations' em texto.");
      }

      const totalItems = (items || []).length;
      const totalSents = (parsed.sentences || []).length;

      if (statusEl) {
        statusEl.textContent = "Schema Válido";
        statusEl.className = "text-xs font-mono text-emerald-400";
      }
      if (feedbackEl) {
        feedbackEl.className = "px-3.5 py-2.5 rounded-xl border text-xs font-mono flex items-center justify-between gap-2 bg-emerald-950/40 border-emerald-700/50 text-emerald-300";
        feedbackEl.innerHTML = `
          <span>✅ <strong>${escapeHTML(parsed.title)}</strong> (<code>${escapeHTML(parsed.id)}</code>)</span>
          <span class="text-[11px] text-emerald-400 font-sans">${totalItems} vocábulo(s) • ${totalSents} frase(s)</span>
        `;
      }
      return;
    }

    throw new Error("O formato JSON deve ser um objeto de capítulo, array de capítulos ou backup estruturado.");
  } catch (err) {
    if (statusEl) {
      statusEl.textContent = "Schema Inválido";
      statusEl.className = "text-xs font-mono text-rose-400";
    }
    if (feedbackEl) {
      feedbackEl.className = "px-3.5 py-2.5 rounded-xl border text-xs font-mono flex items-center justify-between gap-2 bg-rose-950/40 border-rose-700/50 text-rose-300";
      feedbackEl.innerHTML = `
        <span>⚠️ <strong>Atenção:</strong></span>
        <span class="text-[11px] text-rose-300 font-sans truncate">${escapeHTML(err.message)}</span>
      `;
    }
  }
}

async function deleteCurrentCustomChapter() {
  if (!AppState.currentChapter) {
    alert("Nenhum capítulo selecionado para exclusão.");
    return;
  }
  if (!AppState.chapters || AppState.chapters.length <= 1) {
    alert("Não é possível excluir o único capítulo restante da coleção.");
    return;
  }

  const target = AppState.currentChapter;
  const isConfirmed = confirm(
    `Deseja realmente excluir o capítulo:\n"${target.title}" (ID: ${target.id})?\nEsta ação removerá o capítulo desta sessão local.`
  );
  if (!isConfirmed) return;

  AppState.chapters = AppState.chapters.filter((c) => c.id !== target.id);
  if (Array.isArray(AppState.selectedChapterIds)) {
    AppState.selectedChapterIds = AppState.selectedChapterIds.filter((id) => id !== target.id);
  }

  saveChaptersToStorage();
  buildDistractorCache();
  setupGlobalChapterDropdown();

  if (AppState.chapters.length > 0) {
    changeGlobalChapter(AppState.chapters[0].id);
  }

  const inputEl = document.getElementById("json-input");
  if (inputEl) inputEl.value = "";
  const statusEl = document.getElementById("json-status");
  if (statusEl) {
    statusEl.textContent = `Capítulo "${target.title}" excluído`;
    statusEl.className = "text-xs font-mono text-amber-400";
  }
  const feedbackEl = document.getElementById("json-schema-feedback");
  if (feedbackEl) {
    feedbackEl.classList.add("hidden");
    feedbackEl.innerHTML = "";
  }
}

/**
 * Progresso de um backup unido ao deste aparelho, já calculado mas ainda não gravado.
 * Palavra por palavra vale o registro mais recente ou mais avançado (SRSModule.mergeRetention).
 */
function applyBackupProgress(backup) {
  const language = AppState.language;
  const favorites = [...(Array.isArray(backup.favorites) ? backup.favorites.filter((t) => typeof t === "string") : []),
    ...FavoritesModule.inChapters(backup.chapters)];
  FavoritesModule.save(language, [...FavoritesModule.load(language), ...favorites]);

  // Backup de versão antiga pode trazer a mesma palavra com outro apóstrofo na chave
  const merged = SRSModule.mergeRetention({ srs: AppState.srs, mastery: AppState.mastery }, SRSModule.migrateRetention(backup.srs, backup.mastery));
  AppState.srs = merged.srs;
  AppState.mastery = merged.mastery;
  SRSModule.saveSRS();
  SRSModule.saveMastery();
  if (Number.isFinite(backup.survivalHighScore) && backup.survivalHighScore > (AppState.survivalHighScore || 0)) {
    AppState.survivalHighScore = Math.floor(backup.survivalHighScore);
    ProgressStore.setItem(`gamida_${language}_survival_high`, AppState.survivalHighScore);
  }
  if (backup.activity) ActivityModule.mergeActivity(backup.activity);
  if (backup.dailyGoal !== undefined) ActivityModule.adoptDailyGoal(backup.dailyGoal);
  if (backup.scribe) {
    ScribeModule.mergeProgress(language, backup.scribe);
    ScribeModule.updateScribeCardStat();
  }
  const pathAdded = Array.isArray(backup.masteryPath) ? MasteryPathModule.mergeCompleted(language, backup.masteryPath) : 0;
  MasteryPathModule.updatePathDashboardStat();
  // Sem espaço, o progresso fica só na memória; aqui a restauração precisa ser inteira ou nenhuma
  if (ProgressStore.unsaved().size) {
    throw new Error("Não há espaço neste aparelho para guardar o backup. Nada foi alterado.");
  }
  return pathAdded;
}

/** Devolve as chaves do perfil a como estavam e relê o progresso delas */
function undoBackupProgress(before) {
  ProfilesModule.applySnapshot(before, { keepUnsaved: true });
  loadSRS();
}

function saveChapterFromJSON() {
  const jsonText = document.getElementById("json-input").value.trim();
  const statusEl = document.getElementById("json-status");
  const isBrowser = typeof window !== "undefined";
  const showStatus = (text, tone) => {
    statusEl.textContent = text;
    statusEl.className = `text-xs font-mono text-${tone}`;
  };
  const showError = (err) => showStatus(`❌ Erro: ${err.message}`, "rose-400");
  const languageName = (language) => (language === "greek" ? "Grego" : "Hebraico");
  if (!jsonText) {
    showStatus("⚠️ O campo JSON está vazio.", "amber-400");
    return undefined;
  }
  try {
    const parsed = JSON.parse(jsonText);
    const isObject = !!parsed && typeof parsed === "object" && !Array.isArray(parsed);
    if (isObject && isBrowser && parsed.format === GrammarPacks.FORMAT) {
      return importGrammarText(jsonText, showStatus);
    }

    // Backup completo: { chapters: [...], srs: {...}, language: "hebrew"|"greek", grammar: id... }
    const backup = isObject && Array.isArray(parsed.chapters) ? parsed : null;
    if (backup && backup.language && backup.language !== AppState.language) {
      throw new Error(`Este backup pertence ao idioma '${languageName(backup.language)}', mas o sistema está atualmente em '${languageName(AppState.language)}'. Alterne o idioma antes de importar.`);
    }

    let incoming = backup ? backup.chapters : Array.isArray(parsed) ? parsed : [parsed];
    if (!incoming.length && !backup) throw new Error("O array JSON está vazio.");
    if (isBrowser) {
      const current = GamidaGrammars.active(AppState.language);
      // Backup de versão antiga não diz a gramática: era a única do idioma
      const backupGrammar = backup ? String(backup.grammar || GamidaGrammars.defaultOf(AppState.language).id) : null;
      if (backupGrammar && backupGrammar !== current.id) {
        const known = GamidaGrammars.get(backupGrammar);
        const { title } = known || backup.grammarPack || { title: backupGrammar };
        throw new Error(known
          ? `Este backup é da gramática “${title}”, e a que está em uso é “${current.title}”. Escolha “${title}” no seletor de gramática antes de importar.`
          : `Este backup é da gramática “${title}”, que não está neste aparelho. ${backup.grammarPack ? "Use o botão “Importar gramática” com este mesmo arquivo e depois restaure o backup." : "Importe a gramática primeiro."}`);
      }
      const owners = incoming.map((c) => GamidaGrammars.ownerOf(c && c.id));
      const [owner] = owners;
      if (owner && owner.id !== current.id && owners.every((g) => g === owner)) {
        throw new Error(owner.language !== AppState.language
          ? `Estes capítulos pertencem ao curso de ${languageName(owner.language)} (${owner.shortName}). Alterne o idioma para ${languageName(owner.language)} antes de importar.`
          : `Estes capítulos são da gramática “${owner.title}”. Escolha-a no seletor de gramática antes de importar.`);
      }
    }
    if (backup) {
      // Capítulos padrão não editados seguem a versão atual do app; importá-los os congelaria
      const knownIds = new Set(AppState.chapters.map((c) => c && c.id));
      incoming = incoming.filter((c) => !c || c._userModified === true || c._custom === true || !knownIds.has(c.id));
    }
    // Tudo é conferido antes de qualquer gravação: um capítulo ruim não deixa o progresso pela metade
    if (!incoming.every(isValidChapter)) {
      throw new Error(incoming.length > 1 ? "Um ou mais capítulos no array possuem formato inválido." : "Formato inválido.");
    }
    if (!hasUniqueChapterIds(incoming)) {
      throw new Error("Existem capítulos com IDs duplicados no arquivo informado.");
    }
    incoming.forEach((chapter) => { chapter._userModified = true; });
    const byId = new Map(incoming.map((c) => [c.id, c]));
    const updatedChapters = [
      ...AppState.chapters.map((c) => byId.get(c.id) || c),
      ...incoming.filter((c) => !AppState.chapters.some((x) => x.id === c.id)),
    ];

    const previousChapters = AppState.chapters;
    const before = backup && isBrowser ? ProfilesModule.snapshot() : null;
    let pathAdded = 0;
    if (before) {
      try {
        pathAdded = applyBackupProgress(backup);
      } catch (err) {
        undoBackupProgress(before);
        throw err;
      }
    }
    AppState.chapters = isBrowser ? FavoritesModule.apply(AppState.language, updatedChapters) : updatedChapters;
    const openId = incoming.length ? incoming[0].id : AppState.currentChapter && AppState.currentChapter.id;
    const refresh = (id) => {
      buildDistractorCache();
      setupGlobalChapterDropdown();
      if (id) changeGlobalChapter(id);
    };
    const saving = incoming.length ? saveChaptersToStorage() : null;
    refresh(openId);

    const pathNote = pathAdded > 0 ? ` Caminho do domínio: +${pathAdded} capítulo(s).` : "";
    showStatus(!incoming.length
      ? `✅ Progresso importado. Os capítulos padrão seguem atualizados.${pathNote}`
      : incoming.length > 1 || backup || Array.isArray(parsed)
        ? `✅ ${incoming.length} capítulo(s) importado(s) com sucesso!${pathNote}`
        : "✅ Salvo com sucesso!", "emerald-400");
    if (!saving) return undefined;
    // A gravação dos capítulos termina depois; se não couberem, o progresso também volta atrás
    return saving.then((saved) => {
      if (saved !== false) return;
      if (before) undoBackupProgress(before);
      AppState.chapters = previousChapters;
      saveChaptersToStorage();
      refresh((previousChapters[0] || {}).id);
      showError(new Error("Não há espaço neste aparelho para guardar os capítulos. Nada foi alterado."));
    });
  } catch (err) {
    showError(err);
    return undefined;
  }
}

/* ================= GRAMÁTICAS IMPORTADAS ================= */

/** Lista das gramáticas do aparelho, com o botão de excluir nas importadas */
function renderGrammarList() {
  const root = document.getElementById("grammar-list");
  if (!root) return;
  root.innerHTML = GamidaGrammars.LANGUAGES.flatMap((language) => GamidaGrammars.list(language)).map((g) => {
    const inUse = g.id === GamidaGrammars.active(g.language).id;
    const count = g.imported ? `${g.lessons} ${g.lessons === 1 ? "lição" : "lições"} · ${g.words} ${g.words === 1 ? "palavra" : "palavras"} · importada` : "do Gamida";
    return `<li class="grammar-item">
      <div class="grammar-item__text">
        <b>${escapeHTML(g.title)}</b>
        <span>${escapeHTML(g.author)} · ${g.language === "greek" ? "grego" : "hebraico"} · ${count}${inUse ? " · <em>em uso</em>" : ""}</span>
        ${g.imported ? `<span>Origem: ${escapeHTML(g.source)}</span>` : ""}
      </div>
      ${g.imported || !inUse ? `<div class="grammar-item__actions">
        ${inUse ? "" : `<button type="button" class="btn-secondary" data-grammar-open="${escapeHTML(g.id)}" aria-label="Estudar por ${escapeHTML(g.title)}">Estudar</button>`}
        ${g.imported ? `<button type="button" class="btn-secondary" data-grammar-edit="${escapeHTML(g.id)}" aria-label="Editar ${escapeHTML(g.title)}">Editar</button>
        <button type="button" class="btn-danger" data-grammar-remove="${escapeHTML(g.id)}" aria-label="Excluir ${escapeHTML(g.title)}">Excluir</button>` : ""}
      </div>` : ""}
    </li>`;
  }).join("");
  root.querySelectorAll("[data-grammar-open]").forEach((btn) => {
    btn.onclick = () => selectGrammar(btn.dataset.grammarOpen);
  });
  root.querySelectorAll("[data-grammar-edit]").forEach((btn) => {
    btn.onclick = () => editGrammar(btn.dataset.grammarEdit);
  });
  root.querySelectorAll("[data-grammar-remove]").forEach((btn) => {
    btn.onclick = () => removeGrammar(btn.dataset.grammarRemove);
  });
}

function showGrammarStatus(text, tone = "") {
  const status = document.getElementById("grammar-status");
  if (!status) return;
  status.textContent = text;
  status.className = `profile-note${tone === "emerald-400" ? " is-ok" : tone === "rose-400" ? " is-bad" : ""}`;
}

/** Arquivo escolhido em "Importar gramática" */
async function importGrammarFile(input) {
  const file = input.files && input.files[0];
  if (!file) return;
  if (file.size > GrammarPacks.MAX_BYTES) showGrammarStatus("❌ O arquivo passa de 5 MB.", "rose-400");
  else await importGrammarText(await file.text(), showGrammarStatus);
  input.value = "";
}

/**
 * Confere e guarda uma gramática. Aceita o pacote ou um backup que traga a gramática dentro.
 * @param {string} content
 * @param {(text: string, tone: string) => void} report
 */
async function importGrammarText(content, report) {
  try {
    let text = content;
    try {
      const backup = JSON.parse(content);
      if (backup && !backup.format && backup.grammarPack) text = JSON.stringify(backup.grammarPack);
    } catch (_) {
      // JSON inválido: parse() explica
    }
    const { pack, ignored } = GrammarPacks.parse(text);
    const existing = GamidaGrammars.get(pack.id);
    if (existing && !confirm(`Já existe uma gramática com o id "${pack.id}" neste aparelho: "${existing.title}", de ${existing.author}.\n\nSubstituir por "${pack.title}", de ${pack.author}? O progresso e as lições que você editou continuam.`)) {
      report("Importação cancelada. Nada mudou.", "slate-400");
      return false;
    }
    if (!confirm(`Importar "${pack.title}", de ${pack.author} (${pack.chapters.length} ${pack.chapters.length === 1 ? "lição" : "lições"})?\n\nOrigem declarada: ${pack.source}\n\nImporte só conteúdo seu ou que você tenha autorização para usar. Ele fica neste aparelho e no seu arquivo de perfil.`)) {
      report("Importação cancelada. Nada mudou.", "slate-400");
      return false;
    }
    const grammar = await GrammarPacks.install({ ...pack, importedAt: Date.now() });
    GamidaGrammars.markUsed(grammar.id);
    // Já estava aberta: mostra o conteúdo novo
    if (existing && existing.language === AppState.language && GamidaGrammars.active(AppState.language).id === grammar.id) {
      await openGrammar(grammar);
      switchTab("manage");
    }
    applyLanguageUI();
    renderGrammarList();
    const skipped = ignored.length ? ` Campos que o Gamida não conhece ficaram de fora: ${ignored.slice(0, 5).join(", ")}.` : "";
    report(`✅ “${grammar.title}” importada. Para estudar por ela, toque em Estudar ou escolha-a no seletor de gramática, junto do idioma.${skipped}`, "emerald-400");
    return true;
  } catch (err) {
    report(`❌ ${err.message}`, "rose-400");
    return false;
  }
}

async function removeGrammar(id) {
  const grammar = GamidaGrammars.get(id);
  if (!grammar || !grammar.imported) return;
  const others = ProfilesModule.listProfiles().length > 1 ? " Ela sai também dos outros perfis deste aparelho." : "";
  if (!confirm(`Excluir a gramática "${grammar.title}" deste aparelho?${others}\n\nAs lições que você editou nela são apagadas. O que você aprendeu (revisão, domínio e erros, por palavra) continua.`)) return;
  const wasOpen = AppState.language === grammar.language && GamidaGrammars.active(grammar.language).id === id;
  if (wasOpen && !(await openGrammar(GamidaGrammars.defaultOf(grammar.language)))) return;
  // Escolhida num idioma que não está aberto: volta à padrão dele
  if (GamidaGrammars.active(grammar.language).id === id) GamidaGrammars.select(GamidaGrammars.defaultOf(grammar.language).id);
  await GrammarPacks.remove(id);
  applyLanguageUI();
  if (wasOpen) switchTab("manage");
  renderGrammarList();
  showGrammarStatus(`“${grammar.title}” excluída deste aparelho.`);
}
