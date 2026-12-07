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
  down: `${CHROME}/chevron-down.svg`, trash: `${OWN}/trash.svg`, undo: `${OWN}/undo.svg`, retry: `${OWN}/refresh.svg` };
// An icon alone, or before a word. The button around it carries the name for screen readers and the tooltip.
const ico = (name, size, color, text) => {
  const i = svg(ICON[name]).size(size).flex_none().text_color(color);
  return text ? h_flex().gap(5).items_center().child(i).child(text) : i;
};
export const CHANGED = "goat-herdr.models-changed";   // the limits block reads herdr-uso again when this changes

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

// A pause near a model's limit (herdr-uso pendentes): who waits, why, and the two choices.
export function pauseCard(p, uso, roles) {
  const name = (n) => uso?.[n]?.rotulo || n[0].toUpperCase() + n.slice(1);
  const m = /^(.+)-([a-z][a-z0-9]{1,10})$/.exec(p.terminal);
  return {
    who: m ? `${roles?.[m[2]] ?? m[2]} · ${m[1]}` : p.terminal,
    question: `${name(p.modelo)} está em ${p.motivo}. A tarefa só começa quando você escolher.`,
    keep: `Continuar com ${name(p.modelo)}`,
    next: p.proximo ? `Passar para ${name(p.proximo)}` : `Pular ${name(p.modelo)}`,
  };
}

// The pause percentage, in steps of 5 between 5% and 95%.
export const stepPct = (v, d) => Math.max(5, Math.min(95, v + d));

const tool = (args) => exec("python", [`${home()}/.local/bin/herdr-models`, ...args], { timeout: 30000 });
const ok = (r) => r.code === 0 || r.exit_code === 0;

export function initModels(v, cx) {
  v.models = null; v.chains = null; v.mTab = "modelos"; v.addTo = null; v.pickModel = null; v.mMsg = null; v.removing = null; v.adding = false; v.prov = "openrouter"; v.catalog = null;
  v.mModel = InputState.new({ placeholder: "provedor/modelo, ex.: openrouter/qwen/qwen3-coder" });
  v.mCmd = InputState.new({ placeholder: "ex.: codex --no-daemon" });
  v.mLabel = InputState.new({ placeholder: "ex.: Qwen3 Coder" });
  v.mName = InputState.new({ placeholder: "ex.: qwen3coder" });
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

function act(v, cx, args, done) {
  v.mMsg = "Gravando…"; cx.notify();
  cx.spawn(async (cx) => {
    const r = await tool(args);
    v.mMsg = ok(r) ? done : failMsg(r);
    if (ok(r)) { v.removing = null; v.adding = false; setShared(CHANGED, Date.now()); for (const i of [v.mModel, v.mCmd, v.mLabel, v.mName]) i.set_value(""); }
    loadModels(v, cx);
  });
}

// The pause switch and percentages of a model (herdr-uso pausa): every click saves at once.
function setPause(v, cx, args) {
  cx.spawn(async (cx) => {
    const r = await exec("python", [`${home()}/.local/bin/herdr-uso`, "pausa", ...args], { timeout: 30000 });
    v.mMsg = ok(r) ? "Pausa gravada. Vale a partir da próxima tarefa." : failMsg(r);
    loadModels(v, cx);
  });
}

function add(v, cx) {
  const model = v.mModel.value().trim(), cmd = v.mCmd.value().trim(), label = v.mLabel.value().trim();
  const program = v.prov === "programa";
  if (program ? !cmd : !model) { v.formErr = program ? "Escreva o comando do programa, ex.: codex --no-daemon." : "Escreva o modelo, ex.: openrouter/qwen/qwen3-coder."; return cx.notify(); }
  v.formErr = null;
  const name = v.mName.value().trim() || shortName(program ? cmd.split(" ")[0] : model);
  const args = ["add", name, ...(program ? ["--comando", cmd] : [model]), ...(label ? ["--label", label] : [])];
  act(v, cx, args, `${label || name} adicionado. Ele entra na cadeia de um papel pelo configurar.ps1 (passo 7) ou no "chain:" do papel.`);
}

export function modelsView(v, t) {
  const uso = shared("goat-herdr.uso") ?? {};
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
  const row = (m) => {
    const why = uso[m.name]?.why, confirm = v.removing === m.name, pz = v.pauses?.[m.name];
    // The number moves at once; the click saves in the background (two quick clicks count twice).
    const step = (key, arg, d) => (cx) => { pz[key] = stepPct(pz[key], d); cx.notify(); setPause(v, cx, [m.name, arg, String(pz[key])]); };
    return v_flex().id(`m-${m.name}`).px(10).py(7).gap(4).rounded(7).hover((s) => s.bg(t.hover))
      .child(h_flex().gap(8).items_center()
        .child(div().size(7).flex_none().rounded(4).bg(why ? c.blocked : c.done))
        .child(div().flex_1().min_w(0).truncate().text_size(13 * k).tooltip(m.label).child(m.label))
        .child(div().flex_none().text_size(11.5 * k).text_color(why ? c.blocked : t.muted).child(why ?? "disponível"))
        .children(confirm ? [] : [btn(`rm-${m.name}`, icon("trash"), (cx) => { v.removing = m.name; v.mMsg = null; cx.notify(); }, false, `Remover ${m.label}`)]))
      .child(div().text_size(11.5 * k).text_color(t.muted).child(m.roles.length ? `Usado por ${m.roles.join(", ")}` : "Nenhum papel usa"))
      .children(pz ? [h_flex().gap(6).items_center().flex_wrap().pt(2)
        .child(div().text_size(11.5 * k).text_color(t.muted).child("Pausar perto do limite"))
        .child(Switch.new(`pz-on-${m.name}`).checked(pz.on).accessibility_label(`Pausar o ${m.label} perto do limite`)
          .on_change((on, cx) => { pz.on = on; cx.notify(); setPause(v, cx, [m.name, on ? "on" : "off"]); })
          .flex_none().w(30).h(18).p(2).rounded(9).border(1).flex().items_center().cursor_pointer()
          .border_color(pz.on ? c.done : t.border).bg(pz.on ? c.done : t.surface).when(pz.on, (el) => el.justify_end())
          .focus((s) => s.border_color(t.foreground)).child(div().size(12).rounded(6).bg(pz.on ? t.background : t.muted)))
        .child(div().text_size(11.5 * k).text_color(t.muted).child(pz.on ? "ligada" : "desligada"))
        .children(pz.on ? [["5h", "5 horas", "5 h"], ["semana", "semana", "semana"]].map(([arg, key, label]) => h_flex().gap(3).items_center().pl(4)
          .child(div().text_size(11.5 * k).text_color(t.muted).child(label))
          .child(btn(`pz-${arg}-down-${m.name}`, icon("minus"), step(key, arg, -5), false, `Baixar a pausa de ${label} do ${m.label} (agora ${pz[key]}%)`))
          .child(div().w(34).text_size(12 * k).flex().justify_center().child(`${pz[key]}%`))
          .child(btn(`pz-${arg}-up-${m.name}`, icon("plus"), step(key, arg, 5), false, `Subir a pausa de ${label} do ${m.label} (agora ${pz[key]}%)`))) : [])] : [])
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
    .child(div().id("m-msg").role("status").when(Boolean(v.mMsg), (el) => el.px(14).py(8).border_t(1).border_color(t.border))
      .text_size(12 * k).text_color(t.muted).child(v.mMsg ?? ""));
}

// Papéis: each global role with its chain in order. ← moves a model up, × takes it out (the last one stays),
// "+ modelo" lists the others. Every click saves at once (herdr-models chain).
function chainsView(v, t, btn, k, c) {
  if (!v.chains) return [div().px(10).text_size(12 * k).text_color(t.muted).child("Lendo os papéis…")];
  const uso = shared("goat-herdr.uso") ?? {}, models = v.models ?? [];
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
  return v.chains.roles.map((r) => {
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
              .children(r.chain.length > 1 ? [mini(`rm-${r.role}-${x}`, ico("x", 11 * k, t.muted), `Tirar ${name} da cadeia de ${r.label}`, (cx) => save(cx, r.role, r.chain.filter((_y, j) => j !== i), r.label))] : []);
          }))
          .children(r.chain.length ? [] : [div().pt(3).text_size(11.5 * k).text_color(t.muted).child("Sem modelo próprio: usa a ordem padrão do time.")])
          .children(rest.length ? [mini(`add-${r.role}`, open ? ico("x", 11 * k, t.muted) : ico("plus", 11 * k, t.muted, "Modelo"),
            open ? `Fechar a lista de modelos de ${r.label}` : `Pôr outro modelo no fim da cadeia de ${r.label}`, (cx) => { v.addTo = open ? null : r.role; cx.notify(); })] : [])))
      .children(open ? [h_flex().pl(80).flex_wrap().gap(4)
        .children(rest.map((x) => btn(`pick-${r.role}-${x}`, tplLabel(x, uso, models), (cx) => save(cx, r.role, [...r.chain, x], r.label))))] : [])
      .children(picking ? [picker(r, picking)] : []);
  });
}
