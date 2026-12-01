// The model tag shared by the panel and the canvas: a discreet pill with the model's icon and name.
// The copy in mods/orquestracao-canvas/model.js must stay equal to this one.
import { div, svg } from "gpui-kit";
import { h_flex } from "gpui-base";

// deepseek.svg: LobeHub icons (MIT), @lobehub/icons-static-svg.
const ICON = { claude: "icons/claude.svg", antigravity: "icons/gemini.svg", deepseek: "mods/orquestracao/deepseek.svg" };
const GENERIC = "mods/orquestracao/model.svg";
// Each agent's own model names: a Claude screen can quote "DeepSeek V4.1" from a file it read.
const FAMILY = {
  claude: /(?:Opus|Sonnet|Haiku|Fable) [0-9][0-9.]*/g,
  deepseek: /DeepSeek V[0-9][0-9.]*(?: (?:Flash|Free|Pro|Chat|Reasoner|Lite|Max))*/g,
  antigravity: /Gemini [0-9][0-9.]*(?: [A-Z][a-zA-Z]+){0,2}/g,
};
const ofFamily = (agent, text) => {
  const re = FAMILY[agent];
  const seen = re && (text ?? "").match(re);
  return seen ? seen.pop().trim() : null;
};

// The model in use: what the agent's screen says, else what herdr-delegate recorded, else the
// agent's configured default (herdr-runs reads the CLIs' settings). Only names of the agent's family.
export function modelOf(agent, { screen, info, defaults } = {}) {
  return ofFamily(agent, (screen ?? []).join(" ")) || ofFamily(agent, info?.model) || (agent && defaults?.[agent]) || null;
}

// guess: the run is older than the record of who did the work, so this is the role's first agent.
export function modelTag(t, agent, model, z = 1, guess = false) {
  if (!model) return null;
  return h_flex().gap(4 * z).px(6 * z).py(1 * z).rounded(9 * z).border(1).border_color(t.border)
    .flex_shrink(1).min_w(0).max_w(170 * z).items_center().when(guess, (el) => el.opacity(0.6))
    .child(svg(ICON[agent] ?? GENERIC).size(10 * z).flex_none().text_color(t.dim))
    .child(div().min_w(0).truncate().text_size(10.5 * z).text_color(t.muted).child(guess ? `${model}?` : model));
}
