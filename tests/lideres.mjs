// Testes do team.js do painel (o arquivo vivo em ~/.config/herdr-app/mods/orquestracao): líderes (CTO, CMO) e fases.
// Rode: node tests/lideres.mjs
import { readFileSync } from "node:fs";
import assert from "node:assert";

const src = readFileSync(process.env.USERPROFILE + "/.config/herdr-app/mods/orquestracao/team.js", "utf8");
const m = await import("data:text/javascript," + encodeURIComponent(
  "const shared=()=>null,setShared=()=>{},hc=async()=>({});\n" + src.replace(/^import .*$/gm, "")));

assert.equal(m.leaderKind({ template: "cmo" }), "CMO");
assert.equal(m.leaderKind({ name: "cmo-padaria" }), "CMO", "voltou sem template depois de reiniciar");
assert.equal(m.leaderKind({ name: "cto-loja" }), "CTO");
assert.equal(m.leaderKind({ template: "claude-dev", name: "x-redator-claude" }), null);
assert.ok(m.isCto({ template: "cmo" }));
assert.deepEqual(m.phases([{ role: "revisor", phase: "Revisão" }, { role: "redator", phase: "Criação" }, { role: "estrategia", phase: "Estratégia" }]).map((p) => p[0]),
  ["Estratégia", "Criação", "Revisão"]);
const s = m.leaderStart("cmo", "G:/Marcas/Padaria Ção", "");
assert.equal(s.template, "cmo");
assert.equal(s.stem, "cmo-padaria-o");
assert.match(s.prompt, /CMO da marca em G:\/Marcas\/Padaria Ção/);
assert.match(s.prompt, /Sua marca/);
assert.match(m.leaderStart("cto", "C:/p", "fazer X").prompt, /CTO do projeto em C:\/p.*fazer X/);
console.log("lideres ok");
