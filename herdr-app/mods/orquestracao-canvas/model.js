// The model tag shared by the panel and the canvas: a discreet pill with the model's icon and name.
// The copy in mods/orquestracao-canvas/model.js must stay equal to this one.
import { div, svg } from "gpui-kit";
import { h_flex } from "gpui-base";

// deepseek.svg: LobeHub icons (MIT), @lobehub/icons-static-svg.
const ICON = { claude: "icons/claude.svg", antigravity: "icons/gemini.svg", deepseek: "mods/orquestracao/deepseek.svg" };
const GENERIC = "mods/orquestracao/model.svg";
// Other agents (herdr-models): the icon by the model's family, from Herdr's own icons.
const BY_NAME = [[/claude|opus|sonnet|haiku|fable|anthropic/i, "icons/claude.svg"], [/gemini|google/i, "icons/gemini.svg"],
  [/deepseek/i, "mods/orquestracao/deepseek.svg"], [/gpt|openai|codex/i, "icons/codex.svg"], [/grok|xai/i, "icons/grok.svg"],
  [/kimi|moonshot/i, "icons/kimi.svg"], [/ollama|llama/i, "icons/ollama.svg"], [/opencode|qwen|glm|mistral|openrouter/i, "icons/opencode.svg"]];
const iconOf = (agent, model) => ICON[agent] ?? BY_NAME.find(([re]) => re.test(`${agent} ${model ?? ""}`))?.[1] ?? GENERIC;
// Each agent's own model names: a Claude screen can quote "DeepSeek V4.1" from a file it read.
const FAMILY = {
  claude: /(?:Opus|Sonnet|Haiku|Fable) [0-9][0-9.]*/g,
  deepseek: /DeepSeek V[0-9][0-9.]*(?: (?:Flash|Free|Pro|Chat|Reasoner|Lite|Max))*/g,
  antigravity: /Gemini [0-9][0-9.]*(?: [A-Z][a-zA-Z]+){0,2}/g,
  codex: /GPT-[0-9][0-9.]*(?:-[A-Za-z0-9]+)*(?: (?:minimal|low|medium|high|xhigh))?/g,
};
const ofFamily = (agent, text) => {
  const re = FAMILY[agent];
  const seen = re && (text ?? "").match(re);
  return seen ? seen.pop().trim() : null;
};

// The model in use: what the agent's screen says, else what herdr-delegate recorded, else the
// agent's configured default (herdr-runs reads the CLIs' settings). Only names of the agent's family;
// an agent registered with herdr-models has no family here, so its recorded name counts as is.
export function modelOf(agent, { screen, info, defaults } = {}) {
  const text = (screen ?? []).join(" ");
  const recorded = FAMILY[agent] ? ofFamily(agent, info?.model) : info?.model;
  const model = ofFamily(agent, text) || recorded || (agent && defaults?.[agent]) || null;
  if (agent !== "claude" || !model || EFFORT_AT_END.test(model)) return model;
  // Claude's effort: its screen ("thinking with high effort"), else the folder's newest session (herdr-runs).
  const effort = [...text.matchAll(/with (low|medium|high|xhigh|max) effort/g)].pop()?.[1]
    ?? defaults?.claude?.match(EFFORT_AT_END)?.[1];
  return effort ? `${model} ${effort}` : model;
}
const EFFORT_AT_END = / (low|medium|high|xhigh|max)$/;

// guess: the run is older than the record of who did the work, so this is the role's first agent.
export function modelTag(t, agent, model, z = 1, guess = false) {
  if (!model) return null;
  return h_flex().gap(4 * z).px(6 * z).py(1 * z).rounded(9 * z).border(1).border_color(t.border)
    .flex_shrink(1).min_w(0).max_w(170 * z).items_center().when(guess, (el) => el.opacity(0.6))
    .child(svg(iconOf(agent, model)).size(10 * z).flex_none().text_color(t.dim))
    .child(div().min_w(0).truncate().text_size(10.5 * z).text_color(t.muted).child(guess ? `${model}?` : model));
}
