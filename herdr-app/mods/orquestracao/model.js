// The model tag shared by the panel and the canvas: a discreet pill with the model's icon and name.
import { div, svg } from "gpui-kit";
import { h_flex } from "gpui-base";

// deepseek.svg: LobeHub icons (MIT), @lobehub/icons-static-svg.
const ICON = { claude: "icons/claude.svg", antigravity: "icons/gemini.svg", deepseek: "mods/orquestracao/deepseek.svg" };
const GENERIC = "mods/orquestracao/model.svg";
const SCREEN = /Gemini [0-9][0-9.]*(?: [A-Z][a-zA-Z]+){0,2}|DeepSeek V[0-9][0-9.]*(?: (?:Flash|Free|Pro|Chat|Reasoner|Lite|Max))*|(?:Opus|Sonnet|Haiku|Fable) [0-9][0-9.]*/g;

// The model in use: what the agent's screen says, else what herdr-delegate recorded, else the
// agent's configured default (herdr-runs reads the CLIs' settings).
export function modelOf(agent, { screen, info, defaults } = {}) {
  const seen = (screen ?? []).join(" ").match(SCREEN);
  return (seen && seen.pop().trim()) || info?.model || (agent && defaults?.[agent]) || null;
}

export function modelTag(t, agent, model, z = 1) {
  if (!model) return null;
  return h_flex().gap(4 * z).px(6 * z).py(1 * z).rounded(9 * z).border(1).border_color(t.border)
    .flex_shrink(1).min_w(0).max_w(170 * z).items_center()
    .child(svg(ICON[agent] ?? GENERIC).size(10 * z).flex_none().text_color(t.dim))
    .child(div().min_w(0).truncate().text_size(10.5 * z).text_color(t.muted).child(model));
}
