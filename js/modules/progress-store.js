/*! Gamida — Copyright (c) 2026 Felipe Pereira Medeiros. Todos os direitos reservados. Software proprietário: uso, cópia, modificação e distribuição sujeitos ao arquivo LICENSE. */
/**
 * ==========================================================================
 * Gamida - Gravação do progresso
 * ==========================================================================
 * O progresso (revisão, domínio, recordes, Caminho do domínio, Crônicas, favoritas,
 * dias de estudo) passa por aqui em vez de ir direto ao localStorage. Quando o navegador
 * não consegue gravar (armazenamento cheio ou com falha), o valor fica na memória e
 * continua valendo para quem o lê, inclusive para o arquivo de perfil. Um aviso fica na
 * tela até tudo estar gravado, e cada gravação seguinte tenta de novo as que faltam.
 */

(function () {
/** O que não coube no aparelho: chave → valor */
let unsaved = new Map();
const BANNER_ID = "gamida-unsaved";

const hasStorage = () => typeof localStorage !== "undefined";

/** O valor mais novo da chave, gravado ou não */
function getItem(key) {
  if (unsaved.has(key)) return unsaved.get(key);
  return hasStorage() ? localStorage.getItem(key) : null;
}

function write(key, value) {
  try {
    localStorage.setItem(key, value);
    unsaved.delete(key);
  } catch (err) {
    if (!unsaved.has(key)) console.warn(`Aviso: ${key} não pôde ser gravado e ficou na memória:`, err);
    unsaved.set(key, value);
  }
}

/**
 * Grava e aproveita para tentar de novo o que estava faltando. Nunca lança erro.
 * @returns {boolean} false quando o valor ficou só na memória
 */
function setItem(key, value) {
  if (!hasStorage()) return false;
  write(key, String(value));
  retry();
  return !unsaved.has(key);
}

/** Tenta gravar o que falta. Devolve true quando não falta nada. */
function retry() {
  const had = unsaved.size > 0;
  Array.from(unsaved).forEach(([key, value]) => write(key, value));
  render(had && !unsaved.size);
  return !unsaved.size;
}

/** Troca a lista do que falta gravar (ao substituir os dados do perfil, ela deixa de valer) */
function reset(entries = []) {
  unsaved = new Map(entries);
  render(false);
}

/* ---------------- aviso ---------------- */

function askBeforeLeaving(event) {
  if (retry()) return;
  event.preventDefault();
  event.returnValue = "";
}

function render(savedAgain) {
  if (typeof document === "undefined" || !document.body) return;
  const shown = document.getElementById(BANNER_ID);
  if (!unsaved.size) {
    window.removeEventListener("beforeunload", askBeforeLeaving);
    if (!shown) return;
    if (!savedAgain) {
      shown.remove();
      return;
    }
    shown.id = "";
    shown.className = "unsaved-warning is-saved";
    shown.textContent = "O progresso voltou a ser salvo neste aparelho.";
    setTimeout(() => shown.remove(), 6000);
    return;
  }
  if (shown) return;
  window.addEventListener("beforeunload", askBeforeLeaving);
  const box = document.createElement("section");
  box.id = BANNER_ID;
  box.className = "unsaved-warning";
  box.setAttribute("role", "alert");
  // Recolhe para uma linha, para não cobrir a prática, mas não some enquanto houver o que gravar
  box.innerHTML = `<details open>
      <summary><b>O progresso não está sendo salvo</b></summary>
      <p>O armazenamento deste navegador está cheio ou com falha. O que você estudou há pouco está só nesta tela: baixe o arquivo de perfil antes de fechar ou recarregar a página.</p>
      <p>Para abrir espaço, exclua em Perfil um perfil ou uma gramática que você não usa. O Gamida tenta salvar de novo a cada resposta.</p>
      <div class="unsaved-warning__row">
        <button type="button" class="answer-btn" data-unsaved="export">Baixar arquivo de perfil</button>
        <button type="button" class="btn-secondary" data-unsaved="retry">Tentar de novo</button>
      </div>
      <p class="unsaved-warning__status" role="status"></p>
    </details>`;
  const status = (text) => { box.querySelector(".unsaved-warning__status").textContent = text; };
  const time = () => new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  box.querySelector('[data-unsaved="export"]').addEventListener("click", () => {
    window.ProfilesModule.downloadProfileFile().then(() => status(`Arquivo baixado às ${time()}. Se continuar estudando, baixe outro antes de sair.`));
  });
  box.querySelector('[data-unsaved="retry"]').addEventListener("click", () => {
    if (!retry()) status(`Ainda não coube (${time()}).`);
  });
  document.body.insertBefore(box, document.body.firstChild);
}

const ProgressStore = { getItem, setItem, retry, reset, unsaved: () => new Map(unsaved) };

// Suporte universal (Browser Global / Node CommonJS)
if (typeof window !== "undefined") window.ProgressStore = ProgressStore;
if (typeof module !== "undefined" && module.exports) module.exports = ProgressStore;
})();
