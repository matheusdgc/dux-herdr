// "Modelos do time" (props.role "models"): the models the team can use, from herdr-models. Lists each one with its
// state (herdr-uso) and the roles that have it in their chain; removes one after a confirmation; adds one from a
// provider (the model list comes from `opencode models`) or another program. API keys are never typed here: the
// provider's login opens `opencode auth login` in a tab, where the person types it.
import { div, svg } from "gpui-kit";
import { v_flex, h_flex, InputState, Input, Button, Switch } from "gpui-base";
import { exec, home, run, props, closeOverlay, shared, setShared } from "herdr";
import { prefs, stateColors } from "./prefs.js";

export const PROVIDERS = [["openrouter", "OpenRouter"], ["openai", "OpenAI"], ["anthropic", "Anthropic"], ["google", "Google"],
  ["groq", "Groq"], ["mistral", "Mistral"], ["xai", "xAI"], ["deepseek", "DeepSeek API"], ["ollama", "Ollama"],
  ["opencode", "OpenCode Zen"], ["programa", "Outro programa"]];
const NO_LOGIN = new Set(["ollama", "opencode", "programa"]);
const CHROME = "mods/workspace-chrome", OWN = "mods/orquestracao/icons";
const ICON = { x: `${CHROME}/x.svg`, plus: `${CHROME}/plus.svg`, minus: `${CHROME}/minus.svg`, left: `${CHROME}/chevron-left.svg`,
  down: `${CHROME}/chevron-down.svg`, right: `${CHROME}/chevron-right.svg`, edit: `${CHROME}/square-pen.svg`,
  sliders: `${OWN}/sliders.svg`, copy: `${OWN}/copy.svg`, trash: `${OWN}/trash.svg`, undo: `${OWN}/undo.svg`, retry: `${OWN}/refresh.svg` };
// An icon alone, or before a word. The button around it carries the name for screen readers and the tooltip.
const ico = (name, size, color, text) => {
  const i = svg(ICON[name]).size(size).flex_none().text_color(color);
  return text ? h_flex().gap(5).items_center().child(i).child(text) : i;
};
export const CHANGED = "dux-herdr.models-changed";   // the limits block reads herdr-uso again when this changes

// The short name of a model, as configurar.ps1 suggests it: "openrouter/qwen/qwen3-coder" -> "qwen3coder".
export function shortName(model) {
  let s = (model ?? "").split("/").pop().toLowerCase().replace(/[^a-z0-9]/g, "");
  if (s && !/^[a-z]/.test(s)) s = `m${s}`;
  return s.slice(0, 11);
}

// The chain of a role (Papéis tab): one model up in the order; the templates not in it yet; a template's short name
// (the limits block's, else the registered label; "-pro-" adds " Pro").
export function moveEarlier(chain, i) {
  if (i <= 0) return [...chain];
  const c = [...chain];
  [c[i - 1], c[i]] = [c[i], c[i - 1]];
  return c;
}

export function moveLater(chain, i) {
  return i >= chain.length - 1 ? [...chain] : moveEarlier(chain, i + 1);
}

// The usage windows herdr-uso reads for a model ("5 horas", "semana"), with a short name for the row.
export const windowsOf = (janelas) => (janelas ?? []).filter((j) => typeof j.usado === "number")
  .map((j) => ({ key: j.nome, short: j.nome === "5 horas" ? "5 h" : j.nome, usado: j.usado }));

// What one save of the edit form runs (herdr-models): a new model or command re-registers it with the name;
// only the name changed is a rename (a ready-made model has only the name). null: nothing changed.
export function editArgs(m, label, value) {
  const was = m.comando ?? m.model ?? "", name = label.trim(), val = value.trim();
  if (!m.builtin && val && val !== was) return ["add", m.name, ...(m.comando ? ["--comando", val] : [val]), "--label", name || m.name];
  return name === m.label ? null : ["rename", m.name, name];
}

export function addable(templates, chain) {
  return templates.filter((x) => !chain.includes(x));
}

// A role's model and effort for one agent ("gpt-6.2-sol:high", herdr-models model) in the person's words:
// "GPT-6.2-Sol high"; nothing chosen is the agent's own default.
const EFFORT = { minimal: "mínimo", low: "baixo", medium: "médio", high: "alto", xhigh: "muito alto", max: "máximo" };
export const effortLabel = (e) => EFFORT[e] ?? e;

// A Claude alias ("opus") is its newest model: the plain id, not the 1M-context one.
export const findOpt = (id, opts) => !id ? undefined
  : opts.find((x) => x.id === id) ?? opts.find((x) => x.id.startsWith(`claude-${id}-`) && !x.id.includes("["));

export function specLabel(spec, opts) {
  if (!spec) return "padrão";
  const [id, effort] = spec.split(":");
  return [findOpt(id, opts)?.label ?? id, effort && effortLabel(effort)].filter(Boolean).join(" ");
}

// Another model for the role, keeping the effort when the new model has it.
export function withModel(spec, id, opts) {
  const effort = (spec ?? "").split(":")[1];
  return effort && opts.find((o) => o.id === id)?.efforts.includes(effort) ? `${id}:${effort}` : id;
}

export function tplLabel(tpl, uso, models) {
  const n = tpl.replace(/(-pro)?-dev$/, "");
  const base = uso[n]?.rotulo ?? models.find((m) => m.name === n)?.label ?? n;
  return /-pro-dev$/.test(tpl) ? `${base} Pro` : base;
}

// herdr-uso states in the person's words: "pulado" alone does not say why the failover skipped it.
export const STATE_WORD = { "sem-login": "sem login", limite: "sem cota" };

// The tightest limit of a model (herdr-uso entry): the window most used, else the balance, else its state.
// text: the whole line ("5 h: 33% usado · sem cota"); short: what fits beside the name ("33% usado", "sem cota").
// bad (red) only when the model can't take a task now: used up, or a state like no quota or no login.
export function tightest(e) {
  const w = (e.limites?.janelas ?? []).reduce((a, b) => (b.usado > (a?.usado ?? -1) ? b : a), null);
  const warn = e.estado && e.estado.tipo !== "ok";
  // A state like "pulado às 15:01: sem cota": the short word; the reason goes on the line below.
  const word = warn ? STATE_WORD[e.estado.tipo] ?? e.estado.texto.split(/[\s:]/)[0] : null;
  if (w) {
    const used = w.usado >= 100 ? "esgotado" : `${w.usado}% usado`;
    return { pct: w.usado, text: `${w.nome}: ${used}${word ? ` · ${word}` : ""}`, short: word ?? used, bad: w.usado >= 100 || !!warn, w };
  }
  if (e.saldo?.usado != null) return { pct: Math.round(e.saldo.usado * 100), text: `saldo ${e.saldo.texto}`, short: word ?? `saldo ${e.saldo.texto}`, bad: e.saldo.usado >= 1 || !!warn };
  return { pct: null, text: word ?? "disponível", short: word ?? "disponível", bad: !!warn };
}

// "13:30" today, "09/12 07:05" another day: when a limit resets (epoch seconds).
export function whenLabel(sec, now = Date.now()) {
  const d = new Date(sec * 1000), n = new Date(now), p2 = (v) => String(v).padStart(2, "0");
  const hm = `${p2(d.getHours())}:${p2(d.getMinutes())}`;
  return d.toDateString() === n.toDateString() ? hm : `${p2(d.getDate())}/${p2(d.getMonth() + 1)} ${hm}`;
}

// A pause near a model's limit (herdr-uso pendentes): who waits, why, and the choices: go on with it, wait for its
// limit to reset (the task then starts by itself), pass to the next one (or skip it) or use another model for this task.
export function pauseCard(p, uso, roles, now = Date.now()) {
  const name = (n) => uso?.[n]?.rotulo || n[0].toUpperCase() + n.slice(1);
  const m = /^(.+)-([a-z][a-z0-9]{1,10})$/.exec(p.terminal);
  const who = m ? `${roles?.[m[2]] ?? m[2]} · ${m[1]}` : p.terminal;
  // No model left (herdr-uso pedir-modelo): the task stops until the person picks one for it.
  if (p.tipo === "sem-modelo") return { who, keep: null, next: null, pick: "Continuar",
    question: `Nenhum modelo sobrou para esta tarefa (${p.motivo}). Ela fica parada até você continuar.` };
  const at = p.volta ? ` (${whenLabel(p.volta, now)})` : "";
  if (p.escolha === "esperar") return { who, question: `Esperando o limite do ${name(p.modelo)} zerar${at}. A tarefa começa sozinha.`,
    keep: "Continuar agora", next: null, wait: null, other: "Usar outro modelo…", waiting: true };
  return {
    who,
    question: `${name(p.modelo)} está em ${p.motivo}. A tarefa espera você escolher.`,
    keep: `Continuar com ${name(p.modelo)}`,
    next: p.proximo ? `Passar para ${name(p.proximo)}` : `Pular ${name(p.modelo)}`,
    wait: p.volta ? `Esperar até ${whenLabel(p.volta, now)}` : "Esperar o limite baixar",
    other: "Usar outro modelo…",
  };
}

// "Fazer o mesmo nas outras": the other pauses of the same model still without a choice (or, after a pick on a
// stopped task, the other stopped tasks).
export const sameTargets = (pauses, last) => !last ? [] : (pauses ?? []).filter((y) => y.terminal !== last.terminal && !y.escolha
  && (last.tipo === "sem-modelo" ? y.tipo === "sem-modelo" : y.tipo !== "sem-modelo" && y.modelo === last.modelo));

// The models the person can give a task to (herdr-models list --json, minus the removed ones and the paused one),
// with what they know of each: its usage now ("5 h 84%"), or else why it was last skipped ("sem login").
// The role's chain comes first, in its order; a model out of limit now goes last, marked, with when it is back.
export function pickOptions(models, uso = {}, cadeia = [], exclude = null, now = Date.now()) {
  const list = (models ?? []).filter((x) => !x.removed && x.name !== exclude).map((x, i) => {
    const jan = uso[x.name]?.janelas ?? [], full = jan.filter((j) => j.usado >= 100);
    const back = full.map((j) => j.volta).filter(Boolean).sort((a, b) => b - a)[0];
    const hint = windowsOf(jan).map((w) => `${w.short} ${w.usado}%`).join(" · ") || uso[x.name]?.why || "";
    const at = cadeia.indexOf(x.name);
    return { o: { template: x.template, label: uso[x.name]?.rotulo || x.label, hint: back ? `${hint} · volta ${whenLabel(back, now)}` : hint, bad: full.length > 0 },
      key: [full.length ? 2 : at >= 0 ? 0 : 1, at >= 0 ? at : i] };
  });
  return list.sort((a, b) => a.key[0] - b.key[0] || a.key[1] - b.key[1]).map((x) => x.o);
}

// The pause percentage, in steps of 5 between 5% and 95%.
export const stepPct = (v, d) => Math.max(5, Math.min(95, v + d));

const tool = (args) => exec("python", [`${home()}/.local/bin/herdr-models`, ...args], { timeout: 30000 });
const ok = (r) => r.code === 0 || r.exit_code === 0;

export function initModels(v, cx) {
  v.models = null; v.chains = null; v.mTab = "modelos"; v.addTo = null; v.pickModel = null; v.mMsg = null; v.removing = null; v.adding = false; v.prov = "openrouter"; v.catalog = null;
  v.mModel = InputState.new({ placeholder: "provedor/modelo, ex.: openrouter/qwen/qwen3-coder" });
  v.mCmd = InputState.new({ placeholder: "ex.: aider --no-auto-commits" });
  v.mLabel = InputState.new({ placeholder: "ex.: Qwen3 Coder" });
  v.mName = InputState.new({ placeholder: "ex.: qwen3coder" });
  v.eLabel = InputState.new({ placeholder: "Nome na tela" });
  v.eValue = InputState.new({ placeholder: "" });
  v.editing = null; v.pzOpen = null; v.canUndo = false;
  v.mModel.on("change", (_e, cx) => cx.notify());
  loadModels(v, cx);
}

function loadModels(v, cx) {
  v.loadErr = null;
  cx.spawn(async (cx) => {
    try {
      const r = await tool(["list", "--json"]);
      v.models = JSON.parse(r.stdout || "[]");
      v.chains = JSON.parse((await tool(["chain", "--json"])).stdout || "null");
      v.pauses = JSON.parse((await exec("python", [`${home()}/.local/bin/herdr-uso`, "pausas"], { timeout: 30000 })).stdout || "{}");
    } catch (e) { v.loadErr = `Não deu para ler os modelos (${e?.message ?? e}). Confira se o Python está instalado e tente de novo.`; }
    cx.notify();
  });
}

// `opencode models` once: every "provider/model" the OpenCode can reach (a provider without login is missing).
function loadCatalog(v, cx) {
  if (v.catalog) return;
  v.catalog = "lendo";
  cx.spawn(async (cx) => {
    try {
      const r = await exec("opencode", ["models"], { timeout: 60000 });
      v.catalog = (r.stdout || "").split(/\r?\n/).map((l) => l.trim()).filter((l) => /^[\w.-]+\/\S+$/.test(l));
    } catch { v.catalog = "erro"; }
    cx.notify();
  });
}

const failMsg = (r) => `Não deu para gravar (${(r.stderr || r.stdout || "sem resposta").trim().split("\n").pop()}). Tente de novo.`;

// undoable: the message gets a Desfazer (herdr-models keeps one step back of every change).
function act(v, cx, args, done, undoable = true) {
  v.mMsg = "Gravando…"; v.canUndo = false; cx.notify();
  cx.spawn(async (cx) => {
    const r = await tool(args);
    v.mMsg = ok(r) ? done : failMsg(r);
    v.canUndo = ok(r) && undoable;
    if (ok(r)) { v.removing = null; v.adding = false; v.editing = null; setShared(CHANGED, Date.now()); for (const i of [v.mModel, v.mCmd, v.mLabel, v.mName]) i.set_value(""); }
    loadModels(v, cx);
  });
}

// The pause switch and percentages of a model (herdr-uso pausa): every click saves at once.
function setPause(v, cx, args) {
  cx.spawn(async (cx) => {
    const r = await exec("python", [`${home()}/.local/bin/herdr-uso`, "pausa", ...args], { timeout: 30000 });
    v.mMsg = ok(r) ? "Pausa gravada. Vale a partir da próxima tarefa." : failMsg(r);
    v.canUndo = false;
    loadModels(v, cx);
  });
}

function add(v, cx) {
  const model = v.mModel.value().trim(), cmd = v.mCmd.value().trim(), label = v.mLabel.value().trim();
  const program = v.prov === "programa";
  if (program ? !cmd : !model) { v.formErr = program ? "Escreva o comando do programa, ex.: aider --no-auto-commits." : "Escreva o modelo, ex.: openrouter/qwen/qwen3-coder."; return cx.notify(); }
  v.formErr = null;
  const name = v.mName.value().trim() || shortName(program ? cmd.split(" ")[0] : model);
  const args = ["add", name, ...(program ? ["--comando", cmd] : [model]), ...(label ? ["--label", label] : [])];
  act(v, cx, args, `${label || name} adicionado. Ponha-o na cadeia dos papéis, na aba Papéis.`);
}

export function modelsView(v, t) {
  const uso = shared("dux-herdr.uso") ?? {};
  const p = prefs(), k = p.text, c = stateColors(t, p);
  // A real button: Tab reaches it, Enter/Space press it, the focus ring shows. name: what a screen reader says.
  const btn = (id, label, onClick, strong = false, name = label, selected) => Button.new(id).when(selected !== undefined, (el) => el.selected(selected)).flex_none().min_h(24).px(9).py(3).flex().items_center().justify_center().rounded(6).cursor_pointer().text_size(12 * k)
    .border(1).border_color(t.border).bg(strong ? t.selected : t.surface).text_color(strong ? t.foreground : t.muted)
    .hover((s) => s.bg(t.hover).text_color(t.foreground)).focus((s) => s.border_color(t.foreground))
    .accessibility_label(name).when(name !== label, (el) => el.tooltip(name))
    .on_click((_e, cx) => { cx.stop_propagation(); onClick(cx); }).child(label);
  const icon = (name, text) => ico(name, 12 * k, t.muted, text);
  const field = (label, state, help) => v_flex().gap(3)
    .child(div().text_size(11.5 * k).text_color(t.muted).child(label))
    .child(Input.new(state).h(32).px(10).rounded(8).border_1().border_color(t.input ?? t.border).bg(t.background).text_size(12.5 * k).text_color(t.foreground).accessibility_label(label))
    .children(help ? [div().text_size(11.5 * k).text_color(t.muted).child(help)] : []);
  // A usage window as a thin bar, with a tick where the pause starts; past the pause it turns red.
  const bar = (m, w, pz) => {
    const stop = pz?.on ? pz[w.key] : null, hot = w.usado >= (stop ?? 90), col = hot ? c.blocked : t.muted, W = 52;
    return h_flex().gap(5).items_center().flex_none()
      .tooltip(`${w.short}: ${w.usado}% do limite usado${stop ? ` · pausa em ${stop}%` : ""}`)
      .child(div().text_size(11.5 * k).text_color(t.muted).child(w.short))
      .child(div().relative().w(W).h(4).rounded(2).bg(t.border)
        .child(div().h(4).rounded(2).bg(col).w((W * Math.min(w.usado, 100)) / 100))
        .children(stop ? [div().absolute().top(-2).left((W * stop) / 100).w(1).h(8).bg(t.foreground)] : []))
      .child(div().text_size(11.5 * k).text_color(hot ? c.blocked : t.muted).child(`${w.usado}%`));
  };
  const row = (m) => {
    const u = uso[m.name], why = u?.why, wins = windowsOf(u?.janelas), confirm = v.removing === m.name;
    const editing = v.editing === m.name, pz = v.pauses?.[m.name], tuning = pz?.on && v.pzOpen === m.name;
    // The number moves at once; the click saves in the background (two quick clicks count twice).
    const step = (key, arg, d) => (cx) => { pz[key] = stepPct(pz[key], d); cx.notify(); setPause(v, cx, [m.name, arg, String(pz[key])]); };
    const edit = (cx) => {
      v.editing = editing ? null : m.name; v.removing = null; v.mMsg = null;
      v.eLabel.set_value(m.label); v.eValue.set_value(m.comando ?? m.model ?? ""); cx.notify();
    };
    return v_flex().id(`m-${m.name}`).px(10).py(7).gap(4).rounded(7).hover((s) => s.bg(t.hover))
      .child(h_flex().gap(6).items_center()
        .child(div().size(7).flex_none().rounded(4).bg(why ? c.blocked : c.done))
        .child(div().flex_1().min_w(0).truncate().text_size(13 * k).tooltip(m.label).child(m.label))
        // The reason when it is skipped; with usage bars below, "disponível" says nothing more.
        .children(why || !wins.length ? [div().flex_none().text_size(11.5 * k).text_color(why ? c.blocked : t.muted).child(why ?? "disponível")] : [])
        .child(btn(`ed-${m.name}`, icon("edit"), edit, false, editing ? `Fechar a edição de ${m.label}` : `Editar ${m.label}`))
        .children(confirm ? [] : [btn(`rm-${m.name}`, icon("trash"), (cx) => { v.removing = m.name; v.editing = null; v.mMsg = null; cx.notify(); }, false, `Remover ${m.label}`)]))
      .child(div().text_size(11.5 * k).text_color(t.muted).child(m.roles.length ? `Usado por ${m.roles.join(", ")}` : "Nenhum papel usa"))
      .children(wins.length || pz ? [h_flex().gap(10).items_center().flex_wrap().pt(2)
        .children(wins.map((w) => bar(m, w, pz)))
        .child(div().flex_1())
        .children(pz ? [h_flex().gap(6).items_center()
          .child(div().text_size(11.5 * k).text_color(t.muted).child(pz.on ? `Pausa em ${pz["5 horas"]}% · ${pz.semana}%` : "Sem pausa"))
          .child(Switch.new(`pz-on-${m.name}`).checked(pz.on).accessibility_label(`Pausar o ${m.label} perto do limite`)
            .tooltip(pz.on ? "Pausa perto do limite: ligada" : "Pausa perto do limite: desligada")
            .on_change((on, cx) => { pz.on = on; cx.notify(); setPause(v, cx, [m.name, on ? "on" : "off"]); })
            .flex_none().w(30).h(18).p(2).rounded(9).border(1).flex().items_center().cursor_pointer()
            .border_color(pz.on ? c.done : t.border).bg(pz.on ? c.done : t.surface).when(pz.on, (el) => el.justify_end())
            .focus((s) => s.border_color(t.foreground)).child(div().size(12).rounded(6).bg(pz.on ? t.background : t.muted)))
          .children(pz.on ? [btn(`pz-tune-${m.name}`, icon("sliders"), (cx) => { v.pzOpen = tuning ? null : m.name; cx.notify(); }, tuning,
            tuning ? "Fechar os ajustes da pausa" : `Ajustar em quanto o ${m.label} pausa`)] : [])] : [])] : [])
      .children(tuning ? [h_flex().gap(10).items_center().flex_wrap().justify_end()
        .children([["5h", "5 horas", "5 h"], ["semana", "semana", "semana"]].map(([arg, key, label]) => h_flex().gap(3).items_center()
          .child(div().text_size(11.5 * k).text_color(t.muted).child(`Pausar ${label} em`))
          .child(btn(`pz-${arg}-down-${m.name}`, icon("minus"), step(key, arg, -5), false, `Baixar a pausa de ${label} do ${m.label} (agora ${pz[key]}%)`))
          .child(div().w(34).text_size(12 * k).flex().justify_center().child(`${pz[key]}%`))
          .child(btn(`pz-${arg}-up-${m.name}`, icon("plus"), step(key, arg, 5), false, `Subir a pausa de ${label} do ${m.label} (agora ${pz[key]}%)`))))] : [])
      .children(editing ? [v_flex().gap(8).mt(4).p(10).rounded(8).border(1).border_color(t.border)
        .child(field("Nome na tela", v.eLabel, m.builtin ? "Vazio: volta ao nome original." : null))
        .children(m.builtin ? [] : [field(m.comando ? "Comando do programa" : "Modelo", v.eValue,
          m.comando ? null : "provedor/modelo, como o OpenCode lista (opencode models).")])
        .child(h_flex().gap(6).justify_end()
          .child(btn(`ed-no-${m.name}`, "Cancelar", (cx) => { v.editing = null; cx.notify(); }))
          .child(btn(`ed-yes-${m.name}`, "Salvar", (cx) => {
            const args = editArgs(m, v.eLabel.value(), v.eValue.value());
            if (!args) { v.editing = null; return cx.notify(); }
            act(v, cx, args, `${v.eLabel.value().trim() || m.label} salvo.`);
          }, true)))] : [])
      .children(confirm ? [v_flex().gap(6).pt(2)
        .child(div().text_size(11.5 * k).text_color(c.blocked)
          .child(`Remover ${m.label}?${m.roles.length ? ` ${m.roles.join(", ")} passam para o próximo da cadeia.` : ""}${m.builtin ? " Dá para pôr de volta depois, embaixo da lista." : " Para usar de novo, adicione outra vez."}`))
        .child(h_flex().gap(6).justify_end()
          .child(btn(`rm-no-${m.name}`, "Cancelar", (cx) => { v.removing = null; cx.notify(); }))
          // Destructive: its own color, not the filled look of the main action.
          .child(btn(`rm-yes-${m.name}`, "Remover", (cx) => act(v, cx, ["remove", m.name], `${m.label} removido.`), false, `Remover ${m.label}`)
            .border_color(c.blocked).text_color(c.blocked)))] : []);
  };
  const program = v.prov === "programa";
  const typed = v.mModel.value().trim().toLowerCase();
  const hints = Array.isArray(v.catalog) ? v.catalog.filter((x) => x.startsWith(`${v.prov}/`) && x.toLowerCase().includes(typed)).slice(0, 8) : [];
  const form = !v.adding ? [] : [v_flex().id("m-form").mx(10).my(6).p(10).gap(8).rounded(8).border(1).border_color(t.border)
    .child(div().text_size(11.5 * k).text_color(t.muted).child("Provedor"))
    .child(h_flex().flex_wrap().gap(4).children(PROVIDERS.map(([id, name]) =>
      btn(`prov-${id}`, name, (cx) => { v.prov = id; if (id !== "programa") loadCatalog(v, cx); cx.notify(); }, v.prov === id, name, v.prov === id))))
    .children(program ? [field("Comando do programa", v.mCmd)] : [field("Modelo", v.mModel)])
    .children(program ? [] : v.catalog === "lendo" ? [div().text_size(11.5 * k).text_color(t.muted).child("Lendo os modelos do OpenCode…")]
      : v.catalog === "erro" ? [v_flex().gap(4).items_start()
        .child(div().text_size(11.5 * k).text_color(c.blocked).child("Não deu para abrir o OpenCode. Confira se ele está instalado e tente de novo."))
        .child(btn("catalog-retry", icon("retry", "Tentar de novo"), (cx) => { v.catalog = null; loadCatalog(v, cx); cx.notify(); }))]
      : Array.isArray(v.catalog) && !v.catalog.some((x) => x.startsWith(`${v.prov}/`)) && !NO_LOGIN.has(v.prov)
        ? [v_flex().gap(4).items_start()
          .child(div().text_size(11.5 * k).text_color(c.blocked).child("O OpenCode não lista modelos deste provedor: falta o login (a chave você digita lá, não aqui)."))
          .child(btn("login", "Abrir login do provedor", () => run("tab.new", { name: "Login do provedor", argv: ["opencode", "auth", "login"] })))]
        : [v_flex().children(hints.map((x) => Button.new(`h-${x}`).px(6).py(2).rounded(5).cursor_pointer().text_size(11.5 * k).text_color(t.muted)
          .hover((s) => s.bg(t.hover).text_color(t.foreground)).focus((s) => s.bg(t.hover).text_color(t.foreground))
          .accessibility_label(`Usar ${x}`).on_click((_e, cx) => { v.mModel.set_value(x); cx.notify(); }).child(x)))])
    .children(v.formErr ? [div().text_size(11.5 * k).text_color(c.blocked).child(v.formErr)] : [])
    .child(field("Nome na tela", v.mLabel, "Se ficar vazio, o nome sai do modelo."))
    .child(field("Nome curto", v.mName, "Usado nos comandos e nas cadeias. Se ficar vazio, é criado sozinho."))
    .child(h_flex().gap(6).justify_end()
      .child(btn("m-cancel", "Cancelar", (cx) => { v.adding = false; v.mMsg = null; v.formErr = null; cx.notify(); }))
      .child(btn("m-add", "Adicionar", (cx) => add(v, cx), true)))];
  const roles = v.mTab === "papeis", gone = (v.models ?? []).filter((m) => m.removed);
  return v_flex().id("models").size_full().bg(t.popover ?? t.surface).text_color(t.foreground)
    .child(h_flex().px(14).py(10).gap(8).items_center().border_b(1).border_color(t.border)
      .child(div().flex_1().text_size(14 * k).font_semibold().child("Modelos do time"))
      .children(v.adding || roles ? [] : [btn("m-new", icon("plus", "Adicionar"), (cx) => { v.adding = true; v.mMsg = null; loadCatalog(v, cx); cx.notify(); }, true, "Adicionar um modelo")])
      .child(btn("close", icon("x"), () => closeOverlay(props().overlay), false, "Fechar (Esc)")))
    .child(h_flex().px(14).pt(8).gap(4)
      .child(btn("tab-modelos", "Modelos", (cx) => { v.mTab = "modelos"; v.mMsg = null; cx.notify(); }, !roles, "Aba Modelos", !roles))
      .child(btn("tab-papeis", "Papéis", (cx) => { v.mTab = "papeis"; v.adding = false; v.mMsg = null; cx.notify(); }, roles, "Aba Papéis", roles)))
    .child(div().px(14).pt(8).text_size(12 * k).text_color(t.muted)
      .child(roles
        ? "A ordem é a cadeia: o papel começa pelo 1º; sem cota ou sem login, passa ao próximo. Vale para os papéis globais; um projeto com papel próprio (.herdr/roles) segue o dele."
        : "Cada modelo vira um agente que os papéis usam na ordem da cadeia. Um modelo sem cota ou sem login é pulado, e o próximo assume."))
    .child(div().id("m-list").flex_1().min_h(0).overflow_y_scrollbar().px(4).py(6)
      .children(v.loadErr ? [v_flex().px(10).gap(6).items_start()
        .child(div().text_size(12 * k).text_color(c.blocked).child(v.loadErr))
        .child(btn("m-retry", icon("retry", "Tentar de novo"), (cx) => { loadModels(v, cx); cx.notify(); }))]
        : roles ? chainsView(v, t, btn, k, c) : form)
      .children(roles || v.loadErr ? [] : v.models ? v.models.filter((m) => !m.removed).map(row) : [div().px(10).text_size(12 * k).text_color(t.muted).child("Lendo os modelos…")])
      .children(roles || v.loadErr || !gone.length ? [] : [v_flex().mx(10).mt(6).pt(10).gap(6).border_t(1).border_color(t.border)
        .child(div().text_size(11.5 * k).text_color(t.muted).child("Removidos"))
        .children(gone.map((m) => h_flex().gap(8).items_center()
          .child(div().flex_1().min_w(0).truncate().text_size(12.5 * k).text_color(t.muted).tooltip(m.label).child(m.label))
          .child(btn(`back-${m.name}`, icon("undo", "Pôr de volta"), (cx) => act(v, cx, ["restore", m.name], `${m.label} de volta. Ponha-o na cadeia dos papéis, na aba Papéis.`),
            false, `Pôr ${m.label} de volta`))))]))
    // Always there, so a new message is announced; empty, it takes no room.
    .child(h_flex().id("m-msg").role("status").gap(8).items_center().when(Boolean(v.mMsg), (el) => el.px(14).py(6).border_t(1).border_color(t.border))
      .child(div().flex_1().min_w(0).text_size(12 * k).text_color(t.muted).child(v.mMsg ?? ""))
      .children(v.mMsg && v.canUndo ? [btn("m-undo", icon("undo", "Desfazer"), (cx) => act(v, cx, ["undo"], "Desfeito: voltou como estava.", false), false, "Desfazer a última mudança")] : []));
}

// The roles of one front (Desenvolvimento or Marketing) for the Papéis tab; a role without area: is dev.
export function rolesOf(roles, area) {
  return (roles ?? []).filter((r) => (r.area || "dev") === area);
}

// Papéis: each global role with its chain in order. ← moves a model up, × takes it out (the last one stays),
// "+ modelo" lists the others. Every click saves at once (herdr-models chain).
function chainsView(v, t, btn, k, c) {
  if (!v.chains) return [div().px(10).text_size(12 * k).text_color(t.muted).child("Lendo os papéis…")];
  const uso = shared("dux-herdr.uso") ?? {}, models = v.models ?? [];
  const save = (cx, role, chain, label) => { v.addTo = null; act(v, cx, ["chain", role, ...chain], `${label}: ${chain.map((x) => tplLabel(x, uso, models)).join(" → ")}`); };
  // Small chip buttons, at least 24x24 so ← and × are easy to hit apart.
  const mini = (id, label, tip, onClick) => Button.new(id).min_w(24).h(24).px(4).flex().items_center().justify_center().rounded(4).cursor_pointer()
    .text_size(11.5 * k).text_color(t.muted).hover((s) => s.bg(t.hover).text_color(t.foreground)).focus((s) => s.bg(t.hover).text_color(t.foreground))
    .tooltip(tip).accessibility_label(tip).on_click((_e, cx) => { cx.stop_propagation(); onClick(cx); }).child(label);
  const allOpts = v.chains.options ?? {};
  const setSpec = (cx, r, x, spec) => act(v, cx, ["model", r.role, x, spec || "padrão"], `${r.label}: ${tplLabel(x, uso, models)} com ${specLabel(spec, allOpts[x] ?? [])}`);
  // The model and effort picker of one agent in one role (Claude and Codex): two rows of choices, each saving at once.
  const picker = (r, x) => {
    const opts = allOpts[x] ?? [], spec = r.models?.[x] ?? "", [id, effort] = spec.split(":");
    const choice = (key, label, on, pick) => Button.new(key).px(7).py(2).rounded(6).cursor_pointer().text_size(11.5 * k).border(1)
      .border_color(on ? t.foreground : t.border).text_color(on ? t.foreground : t.muted).bg(on ? t.selected : t.surface)
      .hover((s) => s.bg(t.hover)).focus((s) => s.border_color(t.foreground)).accessibility_label(label).selected(on)
      .on_click((_e, cx) => pick(cx)).child(label);
    const row = (title, items) => h_flex().gap(6).items_start()
      .child(div().w(52).flex_none().pt(3).text_size(11.5 * k).text_color(t.muted).child(title))
      .child(h_flex().flex_1().min_w(0).flex_wrap().gap(4).children(items));
    const cur = findOpt(id, opts), efforts = cur?.efforts ?? [];
    return v_flex().ml(80).p(8).gap(6).rounded(7).border(1).border_color(t.border)
      .child(row("Modelo", [choice(`pm-${r.role}-${x}-def`, "padrão", !id, (cx) => setSpec(cx, r, x, "")),
        ...opts.map((o) => choice(`pm-${r.role}-${x}-${o.id}`, o.label, o === cur, (cx) => setSpec(cx, r, x, withModel(spec, o.id, opts))))]))
      .children(id && efforts.length ? [row("Esforço", [choice(`pe-${r.role}-${x}-def`, "padrão", !effort, (cx) => setSpec(cx, r, x, id)),
        ...efforts.map((e) => choice(`pe-${r.role}-${x}-${e}`, effortLabel(e), e === effort, (cx) => setSpec(cx, r, x, `${id}:${e}`)))])] : [])
      .child(div().text_size(11.5 * k).text_color(t.muted).child("Padrão: o modelo e o esforço da configuração do próprio agente."));
  };
  const area = v.area ?? "dev", list = rolesOf(v.chains.roles, area);
  const front = (id, label, a) => btn(id, label, (cx) => { v.area = a; v.addTo = null; cx.notify(); }, area === a, `Papéis de ${label}`, area === a);
  return [h_flex().px(10).pb(6).gap(4).child(front("area-dev", "Desenvolvimento", "dev")).child(front("area-mkt", "Marketing", "marketing")),
    ...list.map((r) => {
    const open = v.addTo === r.role, rest = addable(v.chains.templates, r.chain);
    const picking = r.chain.find((x) => v.pickModel === `${r.role}|${x}`);
    return v_flex().id(`c-${r.role}`).px(10).py(7).gap(6).rounded(7).hover((s) => s.bg(t.hover))
      .child(h_flex().gap(8).items_start()
        .child(div().w(72).flex_none().pt(3).text_size(13 * k).truncate().tooltip(r.label).child(r.label))
        .child(h_flex().flex_1().min_w(0).flex_wrap().gap(4).items_center()
          .children(r.chain.map((x, i) => {
            const name = tplLabel(x, uso, models), why = uso[x.replace(/(-pro)?-dev$/, "")]?.why;
            const opts = allOpts[x], key = `${r.role}|${x}`;
            // Without a choice the chip shows only ▾: "(padrão)" on every chip was noise.
            const spec = r.models?.[x], shown = spec ? `(${specLabel(spec, opts)})` : ico("down", 11 * k, t.muted);
            return h_flex().id(`c-${r.role}-${x}`).pl(7).pr(2).gap(3).rounded(6).items_center().border(1).border_color(t.border)
              .bg(t.surface).text_size(12 * k).tooltip(why ? `${name}: ${why}` : name)
              .child(div().text_color(t.muted).child(`${i + 1}.`))
              .child(div().text_color(why ? c.blocked : t.foreground).child(name))
              // The reason in words too, not only in red.
              .children(why ? [div().text_color(c.blocked).child(`· ${why}`)] : [])
              .children(opts ? [mini(`mdl-${r.role}-${x}`, shown, `${spec ? specLabel(spec, opts) : "Modelo padrão"}: escolher o modelo e o esforço de ${name} em ${r.label}`,
                (cx) => { v.pickModel = v.pickModel === key ? null : key; v.addTo = null; cx.notify(); })] : [])
              .children(i > 0 ? [mini(`up-${r.role}-${x}`, ico("left", 12 * k, t.muted), `Passar ${name} para antes`, (cx) => save(cx, r.role, moveEarlier(r.chain, i), r.label))] : [])
              .children(i < r.chain.length - 1 ? [mini(`dn-${r.role}-${x}`, ico("right", 12 * k, t.muted), `Passar ${name} para depois`, (cx) => save(cx, r.role, moveLater(r.chain, i), r.label))] : [])
              .children(r.chain.length > 1 ? [mini(`rm-${r.role}-${x}`, ico("x", 11 * k, t.muted), `Tirar ${name} da cadeia de ${r.label}`, (cx) => save(cx, r.role, r.chain.filter((_y, j) => j !== i), r.label))] : []);
          }))
          .children(r.chain.length ? [] : [div().pt(3).text_size(11.5 * k).text_color(t.muted).child("Sem modelo próprio: usa a ordem padrão do time.")])
          .children(rest.length ? [mini(`add-${r.role}`, open ? ico("x", 11 * k, t.muted) : ico("plus", 11 * k, t.muted, "Modelo"),
            open ? `Fechar a lista de modelos de ${r.label}` : `Pôr outro modelo no fim da cadeia de ${r.label}`, (cx) => { v.addTo = open ? null : r.role; cx.notify(); })] : [])
          .children(r.chain.length && list.length > 1 ? [mini(`all-${r.role}`, ico("copy", 11 * k, t.muted, "Em todos"), `Usar a ordem de ${r.label} em todos os papéis desta frente`,
            (cx) => act(v, cx, ["chain-all", ...r.chain, "--area", area], `Todos os papéis da frente com a ordem de ${r.label}: ${r.chain.map((x) => tplLabel(x, uso, models)).join(" → ")}`))] : [])))
      .children(open ? [h_flex().pl(80).flex_wrap().gap(4)
        .children(rest.map((x) => btn(`pick-${r.role}-${x}`, tplLabel(x, uso, models), (cx) => save(cx, r.role, [...r.chain, x], r.label))))] : [])
      .children(picking ? [picker(r, picking)] : []);
  })];
}
