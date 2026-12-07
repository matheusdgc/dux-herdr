// goat-abas: a copy of Herdr's "tabs" mod (Apache-2.0, mod.clone) where the + follows the last tab
// (inside the tab strip). Everything else is unchanged.
import { View, div, svg, image } from "gpui-kit";
import { h_flex, ScrollHandle } from "gpui-base";
import { spaces, panes, terminals, run, openOverlay, theme, window, shared, layout, settings, hc } from "herdr";

// goat-abas: a team tab named <run>-<role>-<agent> (herdr-role) shows its role, as "Segurança", and the agent
// only when the role repeats in the team ("Front · DeepSeek"); "(saiu)" when only a shell is left, "(encerrada)"
// when the terminal itself is gone.
const ROLE = { po: "PO", uiux: "UI/UX", back: "Back", front: "Front", qa: "QA", security: "Segurança", devops: "DevOps" };
const AGENT = { claude: "Claude", deepseek: "DeepSeek", antigravity: "Antigravity" };
const parseRole = (name) => /^([a-z0-9-]+)-([a-z][a-z0-9]{1,10})-([a-z][a-z0-9]*)$/.exec(name ?? "");
// A team's tabs in state order: waiting for you, working, the rest, then "saiu" (only a shell left) and "encerrada"
// (no terminal). Returns [{ c: tab, gone: "saiu" | "encerrada" | null }]; the sort keeps the tab order within a state.
export function teamOrder(kids, paneList) {
  const rank = { blocked: 0, working: 1 };
  return kids.map((c) => {
    const lead = paneList.find((p) => p.tab === c.id && p.terminal);
    const gone = !lead ? "encerrada" : !lead.program?.agent ? "saiu" : null;
    return { c, gone, r: gone === "encerrada" ? 4 : gone ? 3 : rank[lead.status] ?? 2 };
  }).sort((a, b) => a.r - b.r).map(({ c, gone }) => ({ c, gone }));
}

// A team's tabs split by task (the run in <run>-<role>-<agent>), tasks in tab order, the tabs outside a task
// last as "Outros agentes"; each task in teamOrder. A task is named by its objective (tasks: run -> objective,
// from the panel), else by its run id. Returns [{ run, label, title, items: teamOrder(...) }].
export function taskOrder(kids, paneList, tasks = {}) {
  const groups = [];
  for (const c of kids) {
    const run = parseRole(c.name)?.[1] ?? null;
    let g = groups.find((x) => x.run === run);
    if (!g) groups.push((g = { run, kids: [] }));
    g.kids.push(c);
  }
  groups.sort((a, b) => (a.run === null) - (b.run === null));
  return groups.map(({ run, kids: ks }) => ({
    run,
    label: run ? tasks?.[run] || run[0].toUpperCase() + run.slice(1) : groups.length > 1 ? "Outros agentes" : null,
    title: run ? `${tasks?.[run] ? `${tasks[run]}\n` : ""}tarefa ${run}` : null,
    items: teamOrder(ks, paneList),
  }));
}

// The panel's report and verdict for a role terminal (goat-herdr.reports), as an extra tooltip line.
const reportHint = (addr) => { const r = (shared("goat-herdr.reports") ?? {})[addr]; return r ? `\nRelatório: ${r.report}${r.verdict ? ` · ${r.verdict}` : ""}` : ""; };

export function teamLabel(name, siblings, labels = {}, gone = null) {
  const m = parseRole(name);
  if (!m) return null;
  // A repeated role says what tells them apart: the agent within one run, the run across runs.
  const same = siblings.map(parseRole).filter((x) => x?.[2] === m[2]);
  const tell = same.length < 2 ? "" : same.every((x) => x[1] === m[1]) ? AGENT[m[3]] ?? m[3] : m[1];
  const role = labels?.[m[2]] || ROLE[m[2]] || m[2];
  return `${role}${tell ? ` · ${tell}` : ""}${gone ? ` (${gone})` : ""}`;
}

// goat-abas: a tab whose terminal was started by a terminal in another tab of this space (the CTO starts
// each role) joins that tab's group. Returns { child tab id: root tab id }.
export function groupTabs(tabs, paneList, termList) {
  const parent = new Map(termList.map((x) => [x.address, x.parent]));
  const tabOf = new Map(paneList.filter((p) => p.terminal).map((p) => [p.terminal, p.tab]));
  const ids = new Set(tabs.map((c) => c.id)), up = {};
  for (const c of tabs) {
    const term = paneList.find((p) => p.tab === c.id && p.terminal)?.terminal;
    const pt = term && tabOf.get(parent.get(term));
    if (pt && pt !== c.id && ids.has(pt)) up[c.id] = pt;
  }
  // A tab whose terminal is gone keeps only its name: it joins the tab of the same run that has a parent.
  for (const c of tabs) {
    const run = parseRole(c.name)?.[1];
    if (up[c.id] || !run || paneList.some((p) => p.tab === c.id && p.terminal)) continue;
    const mate = tabs.find((x) => up[x.id] && parseRole(x.name)?.[1] === run);
    if (mate) up[c.id] = up[mate.id];
  }
  const root = (id, seen = new Set()) => (up[id] && !seen.has(id) ? root(up[id], seen.add(id)) : id);
  return Object.fromEntries(Object.keys(up).map((id) => [id, root(id)]).filter(([id, r]) => id !== r));
}

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

// Same as the agents mod: drops a status glyph, keeps a leading bracket or quote.
const clean = (s) => (s ?? "").replace(/^[^\p{L}\p{N}\p{Ps}\p{Pi}]+/u, "").replace(/^\[ [!.] \] /, "").trim();

// A tab Herdr named (unnamed, or after its program) follows its agent's live
// title, as the agents list does; a name the person gave stays.
function label(tab, lead) {
  const prog = lead?.program?.name;
  const base = tab.named ? tab.name : prog ?? "Terminal";
  if (!lead?.program?.agent) return base;
  const live = clean(lead.title);
  // clean() would strip a path's leading ~ or /: test the title with only its status glyph gone.
  const path = /^[~/]|^[A-Za-z]:\\/.test((lead.title ?? "").replace(/^[^\p{L}\p{N}~/]+/u, ""));
  const telling = live && live !== lead.terminal && live !== prog && !path && !live.includes("@") && live.toLowerCase() !== lead.program.key;
  return (tab.name === prog || !tab.named) && telling ? live : base;
}

// goat-abas: "Atualizar" opens a tab running herdr-atualizar (it checks, installs the new version or says it is
// up to date). The orquestracao panel keeps shared("goat-herdr.update") current: with a new version the
// button shows its name and the accent border; otherwise it is a quiet icon.
function updateButton(t, stop) {
  const u = shared("goat-herdr.update"), novo = u?.codigo === 0;
  const tip = novo
    ? `Goat Herdr: atualização disponível (${u.mudancas} ${u.mudancas === 1 ? "mudança" : "mudanças"}). Abre uma aba que baixa e instala.`
    : "Atualizar o Goat Herdr: abre uma aba que confere e instala a versão nova, se houver.";
  return h_flex().id("goat-update").h(26).px(novo ? 8 : 6).gap(5).flex_none().items_center().rounded(6).text_size(12)
    .border(1).border_color(novo ? t.accent : t.chrome).text_color(novo ? t.foreground : t.dim)
    .hover(s => s.bg(t.hover).text_color(t.foreground)).on_mouse_down("left", stop)
    .tooltip(tip).accessibility_label("Atualizar o Goat Herdr")
    .on_click(() => run("tab.new", { name: "Atualizando Goat Herdr", argv: ["C:\\Program Files\\Git\\bin\\bash.exe", "-lc", "herdr-atualizar"], focus: true }))
    .child(svg("mods/goat-abas/download.svg").size(14))
    .when(novo, el => el.child("Atualizar"));
}

export default class Tabs extends View {
  init() {
    this.pressed = null;
    this.widths = [];   // goat-abas: each slot's width in the strip, for wheel()
    this.scroll = ScrollHandle.new();
    try { this.panels = JSON.parse(localStorage.getItem("panels") ?? "{}"); } catch { this.panels = {}; }
    if (!this.panels || typeof this.panels !== "object" || Array.isArray(this.panels)) this.panels = {};
    try { this.open = new Set(JSON.parse(localStorage.getItem("groups-open") ?? "[]")); } catch { this.open = new Set(); }
  }

  // goat-abas: the button right after a group's first tab: "+6 abas" shows the team's tabs, a fold icon («) hides them.
  // It stays in the same place either way, so the same click undoes it.
  groupChip(t, root, kids, open, stop) {
    const hidden = kids.filter((k) => !k.active);
    const busy = hidden.some((k) => k.status === "working"), waiting = hidden.some((k) => k.status === "blocked");
    const names = kids.map((k) => k.name).join(", ");
    return h_flex().id(`group-${root.id}`).h(26).px(open ? 5 : 8).gap(5).rounded(6).items_center().flex_none().text_size(12)
      .border(1).border_color(t.border).text_color(waiting ? t.blocked : t.muted).hover((s) => s.bg(t.hover).text_color(t.foreground))
      .tooltip(`${open ? `Esconder as abas do time de ${root.name}` : `Abas do time de ${root.name}: ${names}. Clique para mostrar.`}\nBotão direito: fechar as abas de quem já entregou.`)
      .accessibility_label(open ? "Esconder as abas do time" : "Mostrar as abas do time")
      .on_mouse_down("left", stop)
      .on_mouse_down("right", (_e, cx) => { cx.stop_propagation(); this.closing = root.id; cx.notify(); })
      .on_click((_e, cx) => {
        cx.stop_propagation();
        if (open) this.open.delete(root.id); else this.open.add(root.id);
        localStorage.setItem("groups-open", JSON.stringify([...this.open]));
        cx.notify();
      })
      .child(open ? svg("mods/goat-abas/fold.svg").size(14) : `+${hidden.length} ${hidden.length === 1 ? "aba" : "abas"}`)
      .when(!open && busy, (el) => el.child(svg("mods/workspace-chrome/spinner.svg").size(12).flex_none().text_color(t.working).spin(900)))
      .when(!open && waiting, (el) => el.child(div().size(6).rounded(3).bg(t.blocked)));
  }

  // goat-abas: right click on a group's button: "Fechar N abas de quem entregou?" with Fechar / Cancelar, beside it.
  // The panel publishes who already delivered (goat-herdr.leftovers); the close re-reads it, so one back at work stays.
  closeAsk(t, root, kids, stop) {
    const done = new Set(shared("goat-herdr.leftovers") ?? []);
    const termOf = (k) => panes().find((p) => p.tab === k.id && p.terminal)?.terminal;
    const list = kids.filter((k) => !termOf(k) || done.has(termOf(k)));   // finished, or the tab is empty
    const btn = (id, text, fn, strong) => div().id(id).h(24).px(8).flex().items_center().rounded(6).flex_none().text_size(12)
      .border(1).border_color(strong ? t.blocked : t.border).text_color(strong ? t.blocked : t.foreground)
      .hover((s) => s.bg(t.hover)).on_mouse_down("left", stop).on_click((_e, cx) => { cx.stop_propagation(); fn(cx); }).child(text);
    const cancel = (cx) => { this.closing = null; cx.notify(); };
    return h_flex().id(`close-ask-${root.id}`).h(29).px(6).gap(6).items_center().flex_none().text_size(12).text_color(t.foreground)
      .tooltip(list.map((k) => k.name).join("\n") || "Ninguém deste time terminou ainda.")
      .child(list.length ? `Fechar ${list.length} ${list.length === 1 ? "aba" : "abas"} de quem entregou?` : "Ninguém deste time terminou ainda.")
      .when(list.length > 0, (el) => el.child(btn(`close-yes-${root.id}`, "Fechar", (cx) => {
        const now = new Set(shared("goat-herdr.leftovers") ?? []);
        const addrs = list.map(termOf).filter((a) => now.has(a));
        for (const k of list) if (!termOf(k)) run("tab.close", { id: k.id });
        this.closing = null; cx.notify();
        cx.spawn(async () => { for (const a of addrs) { try { await hc(["kill", a]); await hc(["rm", a]); } catch { /* already gone */ } } });
      }, true)))
      .child(btn(`close-no-${root.id}`, list.length ? "Cancelar" : "Ok", cancel));
  }

  // goat-abas: the wheel scrolls the strip without switching tabs (GPUI does not turn a vertical wheel into a
  // sideways scroll here): each notch, or 40 px of a touchpad, reveals the next tab hidden on that side.
  wheel(e, cx, count) {
    this.acc = (this.acc ?? 0) + (e.delta_lines ? e.delta_lines.x || e.delta_lines.y : (e.delta.x || e.delta.y) / 40);
    let steps = Math.trunc(this.acc);
    if (!steps) return;
    this.acc -= steps;
    // The offset moves only after layout: notches that come before it start from the last target.
    const now = Date.now(), vw = this.scroll.viewport_size().width;
    let off = this.virt && now - this.virt.at < 300 ? this.virt.off : this.scroll.offset().x, target = -1;
    for (; steps; steps -= Math.sign(steps)) {
      const left = steps > 0, pos = [];
      let x = 0, k = -1;
      for (let j = 0; j < count; j++) { pos.push(x); x += this.widths[j] ?? 0; }
      if (left) for (let j = 0; j < count; j++) { if (pos[j] < off - 1) k = j; }
      else for (let j = 0; j < count; j++) if (pos[j] + (this.widths[j] ?? 0) > off + vw + 1) { k = j; break; }
      if (k < 0) break;
      target = k;
      off = left ? pos[k] : pos[k] + (this.widths[k] ?? 0) - vw;
    }
    if (target < 0) return;
    this.virt = { off, at: now };
    this.scroll.scroll_to_item(target);
    cx.notify();
  }

  // The side panel is remembered per space: switching shows that space's choice
  // (closed if it never had one), and opening or closing it records it.
  syncPanel(space, panel, body, enabled) {
    if (!space || !panel) return;
    const now = panel.hidden ? null : body?.active ?? null;
    if (space.id !== this.space) {
      const first = this.space === undefined;
      this.space = space.id; this.pending = null;
      if (!(first && !(space.id in this.panels))) {
        const stored = this.panels[space.id] ?? null, want = enabled.includes(stored) ? stored : null;
        if (want !== now) {
          this.pending = { want, until: Date.now() + 1000 };
          if (want) { run("layout.select", { stack: "panel-body", child: want }); run("layout.show", { id: "panel" }); }
          else run("layout.hide", { id: "panel" });
          return;
        }
      }
    }
    // Until the restore lands (or something else won), the old state isn't a choice.
    if (this.pending) {
      if (this.pending.want !== now && Date.now() < this.pending.until) return;
      this.pending = null;
    }
    if (this.panels[space.id] === now) return;
    this.panels[space.id] = now;
    localStorage.setItem("panels", JSON.stringify(this.panels));
  }

  render() {
    const t = theme();
    const space = spaces().find(p => p.active);
    const shown = space?.tabs ?? [];
    const active = shown.findIndex(tab => tab.active);
    const selected = shown[active]?.id;
    // goat-abas: a team's tabs follow its first tab; then its button; a closed group shows only the active one of the rest.
    const rootOf = groupTabs(shown, panes(), terminals());
    const kidsOf = {};
    for (const c of shown) if (rootOf[c.id]) (kidsOf[rootOf[c.id]] ??= []).push(c);
    // A slot is a tab, a group's button or its close question; g is the group's root id, for the shared background.
    const slots = [];
    // The team canvas tabs come first, apart from the teams' tabs.
    const isCanvas = (c) => { const ps = panes().filter((p) => p.tab === c.id); return ps.length > 0 && ps.every((p) => !p.terminal) && ps.some((p) => p.mod === "orquestracao-canvas"); };
    [...shown.filter(isCanvas), ...shown.filter((c) => !isCanvas(c))].forEach((c) => {
      const i = shown.indexOf(c);
      if (rootOf[c.id]) return;
      const kids = kidsOf[c.id], g = kids ? c.id : null;
      slots.push({ c, i, g });
      if (!kids) return;
      const open = this.open.has(c.id);
      slots.push({ c, i, g, kids, open });
      if (this.closing === c.id) slots.push({ c, i, g, kids, ask: true });
      // Open, each task starts with its name; a role then only says its role ("QA"), not its task.
      const labels = shared("orquestracao.roles");
      for (const task of taskOrder(kids, panes(), shared("goat-herdr.tasks"))) {
        const names = task.items.map((x) => x.c.name);
        if (open && task.label) slots.push({ c, g, task });
        for (const { c: k, gone } of task.items) if (open || k.active) {
          slots.push({ c: k, i: shown.indexOf(k), g, gone, short: teamLabel(k.name, names, labels, gone) });
        }
      }
    });
    if (this.closing && !kidsOf[this.closing]) this.closing = null;
    this.widths[slots.length] = 26;   // the + button
    const activeSlot = slots.findIndex((x) => !x.kids && !x.task && x.c.active);
    if (selected !== this.selected || activeSlot !== this.selectedIndex) {
      this.selected = selected;
      this.selectedIndex = activeSlot;
      if (activeSlot >= 0) this.scroll.scroll_to_item(activeSlot);
    }
    const stop = (_e, cx) => cx.stop_propagation();
    const button = (id, label, action) => div().id(id).size(26).flex_none().flex().items_center().justify_center().rounded(6).text_color(t.dim).hover(s => s.bg(t.hover).text_color(t.foreground))
      .on_mouse_down("left", stop).on_click(action).child(label);
    const groupBg = t.surface;
    const item = (c, i, short, inGroup, gone) => {
      const lead = panes().find(p => p.tab === c.id && p.program?.agent) ?? panes().find(p => p.tab === c.id);
      const program = lead?.program, canvas = lead?.mod === "orquestracao-canvas";
      const name = short ?? label(c, lead);
      return h_flex().id(`tab-${c.id}`).h(29).px(10).gap(7).rounded(7).items_center().flex_none().text_size(12.8)
        // A rename or status dot on this or an earlier tab can push the active one out.
        .when(i <= active, el => el.on_size_change((_size, cx) => { this.scroll.scroll_to_item(activeSlot); cx.notify(); }))
        .border(1).border_color(c.active ? t.border : inGroup ? groupBg : t.chrome).bg(c.active ? t.raised : inGroup ? groupBg : t.chrome).text_color(c.active ? t.foreground : gone ? t.dim : t.muted)
        .hover(s => s.bg(t.hover)).when(Boolean(short), el => el.tooltip(c.name + reportHint(lead?.terminal)))
        .on_mouse_down("left", (e, cx) => { cx.stop_propagation(); this.pressed = i; if (e.click_count === 2) run("tab.rename", { id: c.id }); })
        .on_mouse_up("left", () => {
          const from = this.pressed; this.pressed = null;
          if (from !== null && from !== i) run("tab.move", { id: shown[from].id, index: space.tabs.findIndex(x => x.id === c.id) + 1 });
          else run("tab.select", { id: c.id });
        })
        .on_mouse_down("right", (_e, cx) => { cx.stop_propagation(); openOverlay({ mod: "menu", kind: "popup", width: 200, props: { tab: "tab", target: { id: c.id, space: space.id } } }); })
        .when(canvas, el => el.child(svg("mods/orquestracao/icons/workflow.svg").size(14).text_color(t.muted)))
        .when(Boolean(program?.icon), el => el.child(program.tint ? svg(program.icon).size(14).text_color(t.muted) : image(program.icon).size(14)))
        .child(div().max_w(170).truncate().child(c.zoomed ? `${name} Z` : name))
        .when(c.status === "working", el => el.child(svg("mods/workspace-chrome/spinner.svg").size(12).flex_none().text_color(t.working).spin(900)))
        .when(c.status === "blocked" || c.status === "done", el => el.child(div().size(6).rounded(3).bg(t[c.status])))
        .when(c.active, el => el.child(div().id(`close-${c.id}`).text_color(t.dim).on_mouse_down("left", stop).on_click((_e, cx) => { cx.stop_propagation(); run("tab.close", { id: c.id }); }).child(svg("mods/pane/close.svg").size(12))));
    };
    const root = layout(), sidebar = find(root, "sidebar"), w = window();
    // Old saved rails and a dragged-narrow sidebar can be smaller than the window buttons.
    const lightsPadding = w?.platform === "macos" && w.titlebar === "none" && !w.fullscreen && root?.traffic_lights
      ? Math.max(10, (root.traffic_lights[0] + 64) / settings().zoom - (sidebar?.hidden ? 0 : sidebar?.size?.px ?? 0))
      : 10;
    const panel = find(root, "panel"), body = find(root, "panel-body");
    const enabled = shared("workspace.panels") ?? ["files", "changes"];
    this.syncPanel(space, panel, body, enabled);
    const panelButton = (id, label, icon) => {
      const on = panel && !panel.hidden && body?.active === id;
      return h_flex().id(`panel-${id}`).h(26).px(8).gap(5).flex_none().items_center().rounded(6)
        .text_size(12).bg(on ? t.selected : t.chrome).text_color(on ? t.foreground : t.muted)
        .hover(s => s.bg(t.hover)).on_mouse_down("left", stop)
        .on_click(() => {
          if (on) run("layout.hide", { id: "panel" });
          else { run("layout.select", { stack: "panel-body", child: id }); run("layout.show", { id: "panel" }); }
        }).child(svg(icon).size(14)).child(label);
    };
    return h_flex().size_full().min_w(0).px(10).pl(lightsPadding).gap(3).items_center().bg(t.chrome).border_b(1).border_color(t.border)
      .on_mouse_up("left", () => { this.pressed = null; })
      .child(h_flex().id("tab-scroll").flex_1().min_w(0).h_full().items_center().overflow_x_scrollbar().track_scroll(this.scroll)
        .on_size_change((_size, cx) => { if (activeSlot >= 0) { this.scroll.scroll_to_item(activeSlot); cx.notify(); } })
        .on_scroll_wheel((e, cx) => this.wheel(e, cx, slots.length + 1))
        .children(slots.map((x, n) => {
          // A group's slots touch, so their background reads as one block, rounded at its ends.
          const first = x.g && slots[n - 1]?.g !== x.g, last = x.g && slots[n + 1]?.g !== x.g;
          return h_flex().flex_none().h(33).items_center().px(1.5).when(Boolean(x.g), (el) => el.bg(groupBg))
            .when(first, (el) => el.rounded_l(9).pl(2)).when(last, (el) => el.rounded_r(9).pr(2).mr(3))
            .when(Boolean(x.g) && first && n > 0, (el) => el.ml(3))
            .on_size_change((size) => { this.widths[n] = size.width / settings().zoom; })
            .child(x.ask ? this.closeAsk(t, x.c, x.kids, stop) : x.kids ? this.groupChip(t, x.c, x.kids, x.open, stop)
              : x.task ? div().id(`task-${x.c.id}-${x.task.run ?? "outros"}`).ml(4).pl(6).pr(2).max_w(140).truncate().border_l(1).border_color(t.border)
                .text_size(11.5).font_semibold().text_color(t.dim).when(Boolean(x.task.title), (el) => el.tooltip(x.task.title)).child(x.task.label)
              : item(x.c, x.i, x.short, Boolean(x.g), x.gone));
        }))
        .child(button("tab-new", "+", () => openOverlay({ mod: "new-menu", kind: "popup", width: 250, height: 512 }))))   // goat-abas: the + right after the last tab
      .when(enabled.includes("files"), el => el.child(panelButton("files", "Files", "mods/files/file.svg")))
      .when(enabled.includes("changes"), el => el.child(panelButton("changes", "Changes", "mods/changes/changes.svg")))
      .child(updateButton(t, stop))   // goat-abas: atualizar o Goat Herdr
      .when(w?.buttons, el => el.child(button("minimize", w.platform === "windows" ? svg("mods/goat-abas/win-min.svg").size(16) : "−", () => run("window.minimize")))
        .child(button("maximize", w.platform === "windows" ? svg(`mods/goat-abas/${w.maximized ? "win-restore" : "win-max"}.svg`).size(16) : "□", () => run("window.maximize")))
        .child(button("close-window", w.platform === "windows" ? svg("mods/goat-abas/win-close.svg").size(16) : svg("mods/pane/close.svg").size(13), () => run("window.close"))));
  }
}
