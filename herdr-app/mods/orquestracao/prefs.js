// Preferências da visualização da orquestração: um objeto salvo em shared("orquestracao.prefs"),
// lido pelo painel e pelo canvas. setShared redesenha os dois na hora. A cópia em
// mods/orquestracao-canvas/prefs.js tem de ficar igual a esta.
import { shared, setShared } from "herdr";

export const KEY = "orquestracao.prefs";
export const DEFAULTS = {
  text: 1,            // escala do texto: 0.9, 1, 1.15
  card: 1,            // escala do card no canvas: 0.85, 1, 1.2
  density: "comfy",   // "comfy" | "compact"
  screen: true,       // prévia da tela no card
  lines: 9,           // linhas da prévia: 4, 9, 14
  model: true,        // tag do modelo
  rounds: true,       // "refeito N×"
  verdict: true,      // veredito de QA e segurança
  note: true,         // nota de decisões no canvas
  grid: true,         // grade de pontos no canvas
  anim: true,         // pulso e spinner
  usageStyle: "compacta",  // limites na barra lateral: "simples" | "compacta" | "completa"
  activeOnly: false,  // só runs com alguém trabalhando ou esperando
  runs: 5,            // runs no painel: 3, 5, 8
  canvasFollow: true, // o canvas mostra o CTO da aba em foco (escolher um CTO no menu fixa o canvas nele)
  fit: "fit",         // ao abrir o canvas: "fit" (ajustar à tela) | "keep" (último zoom do run)
  palette: "herdr",   // cores de estado: "herdr" | "vivid" | "calm"
  canvasOpen: "window", // o botão "canvas" abre: "window" (janela) | "split" (tela dividida) | "tab" (aba na área principal)
  splitDir: "right",  // tela dividida: "right" | "down"
  zoomMin: 0.75,      // zoom mínimo do ajuste: 0.5 | 0.75 (abaixo dele o canvas rola)
  hideRoles: [],      // papéis escondidos no painel e no canvas: "po", "uiux", "back", ...
  showWaiting: true,  // "Esperando você": as perguntas pendentes no topo do painel
  groupByCto: true,   // painel em árvore: cada CTO com os seus runs
  showCtos: true,     // seção de CTOs no topo do painel
  runOrder: "recent", // ordem dos runs: "recent" | "active" (ativos primeiro) | "name"
  buttons: "icons",   // botões do painel, do canvas e da barra de abas: "icons" | "text"
  showUsage: true,    // seção "Modelos" no painel: plano, consumo e saldo de cada modelo
};

// Abre o canvas do jeito escolhido em "Onde o canvas abre".
export function openCanvas(run, p = prefs()) {
  if (p.canvasOpen === "split") return splitCanvas(run, p);
  if (p.canvasOpen === "tab") return run("tab.new", { mod: "orquestracao-canvas", name: "Goat Herdr" });
  return run("mod.open", { name: "orquestracao-canvas" });
}

// Runs na ordem escolhida. isActive(r) diz se alguém trabalha ou espera a pessoa nele.
export function orderRuns(runs, isActive, p = prefs()) {
  const list = [...runs];
  if (p.runOrder === "name") list.sort((a, b) => a.run.localeCompare(b.run));
  else if (p.runOrder === "active") list.sort((a, b) => (isActive(b) ? 1 : 0) - (isActive(a) ? 1 : 0) || b.mtime - a.mtime);
  return list;
}

export function toggleRole(role, p = prefs()) {
  const hidden = new Set(p.hideRoles);
  hidden.has(role) ? hidden.delete(role) : hidden.add(role);
  setPref("hideRoles", [...hidden]);
}

// Divide a tela com o canvas e dá ao pane um nome legível (sem nome, ele mostra o id do mod).
// pane.split deixa o foco no pane novo, então o pane.rename sem "pane" acerta ele.
export function splitCanvas(run, p = prefs()) {
  run("pane.split", splitArgs(p));
  run("pane.rename", { name: "Canvas do time" });
}

// Abre o canvas ao lado do painel focado, dividindo a tela.
export function splitArgs(p = prefs()) {
  return { direction: p.splitDir, mod: "orquestracao-canvas" };
}

export function prefs() {
  const p = shared(KEY);
  return { ...DEFAULTS, ...(p && typeof p === "object" ? p : {}) };
}

export function setPref(key, value) {
  setShared(KEY, { ...prefs(), [key]: value });
}

export function resetPrefs() {
  setShared(KEY, { ...DEFAULTS });
}

// Cores de estado: as do tema, ou duas paletas fixas que funcionam no tema escuro e no claro.
const PALETTES = {
  vivid: { working: "#4f8bff", blocked: "#ff4d5e", done: "#3ccf8e" },
  calm: { working: "#8ea6d8", blocked: "#d98c8c", done: "#9aa7bd" },
};
export function stateColors(t, p = prefs()) {
  return PALETTES[p.palette] ?? { working: t.working, blocked: t.blocked, done: t.done };
}
