#!/usr/bin/env node
// AI answers -> snapshot.ai
//  (a) From a CSV you filled in by hand:
//      node scripts/ai-answers.mjs --brand my-business --from answers.csv
//      columns: question,engine,named,position,brands     (named: yes/no, brands separated by |)
//  (b) Ask the assistants yourself. THIS COSTS MONEY on your own OpenAI / Anthropic account:
//      node scripts/ai-answers.mjs --brand my-business --questions questions.txt --openai --anthropic [--dry-run]
//      Needs OPENAI_API_KEY and/or ANTHROPIC_API_KEY. OPENAI_MODEL sets the OpenAI model (default gpt-6.2-sol).
//      --name "<business name>" (defaults to the brand name), --alias "<other name>" (repeatable).
//  You can combine (a) and (b); rows are merged by question and engine.
import { readFileSync } from "node:fs";
import { parseArgs, loadBrand, saveSection, secret, die, getJson, parseCsv } from "./lib.mjs";

const args = parseArgs(process.argv.slice(2), { multi: ["question", "alias"] });
const brand = loadBrand(args);
const myName = args.name || brand.data.brand?.name || die('give --name "<business name>"');
const names = [myName, ...(args.alias || [])];
const norm = (s) => String(s || "").toLowerCase().replace(/&/g, " and ").replace(/\b(limited|ltd)\b/g, " ").replace(/[^a-z0-9]+/g, " ").trim();
const mentions = (text) => names.some((n) => norm(text).includes(norm(n)));
const yes = (v) => /^(1|y|yes|true|named)$/i.test(String(v).trim());

const rows = []; // {q, engine, named, position, brands}

if (args.from) {
  for (const r of parseCsv(readFileSync(args.from, "utf8"))) {
    if (!r.question || !r.engine) continue;
    const named = yes(r.named);
    rows.push({ q: r.question, engine: r.engine.toLowerCase(), named, position: named && r.position !== "" ? Number(r.position) : null, brands: (r.brands || "").split("|").map((s) => s.trim()).filter(Boolean) });
  }
}

const wantOpenAI = !!args.openai, wantClaude = !!args.anthropic;
if (wantOpenAI || wantClaude) {
  const questions = [...(args.question || []), ...(args.questions ? readFileSync(args.questions, "utf8").split(/\r?\n/).map((s) => s.trim()).filter(Boolean) : [])];
  if (!questions.length) die("give --questions questions.txt (one per line) or --question \"...\"");
  const calls = questions.length * (wantOpenAI + wantClaude);
  if (args["dry-run"]) { console.log(`Dry run: ${calls} call(s) to the assistants, each with web search on. Each one is billed to your own account. Nothing was sent.`); process.exit(0); }
  const prompt = (q) => `${q}\n\nAnswer as you would for a person in the UK. Then end with a section that starts with the line BUSINESSES and lists, one per line as "1. Name", every local business you recommend, most recommended first. Names only.`;
  // Pull the numbered list after BUSINESSES; position = where you appear in it.
  const parse = (text) => {
    const tail = text.split(/^\W*BUSINESSES\W*$/im).pop() || "";
    const brands = [...tail.matchAll(/^\s*\d+[.)]\s*(.+?)\s*$/gm)].map((m) => m[1].replace(/[*_`]/g, "").replace(/\s+[-–—:(].*$/, "").trim()).filter(Boolean).slice(0, 10);
    const named = mentions(text);
    const idx = brands.findIndex(mentions);
    return { named, position: named && idx >= 0 ? idx + 1 : null, brands };
  };

  const openai = async (q) => {
    const key = secret("OPENAI_API_KEY", true);
    const r = await getJson(`${secret("OPENAI_BASE_URL") || "https://api.openai.com/v1"}/responses`, {
      method: "POST", headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({ model: secret("OPENAI_MODEL") || "gpt-6.2-sol", tools: [{ type: "web_search" }], input: prompt(q) }),
    });
    return (r.output || []).flatMap((o) => o.content || []).filter((c) => c.type === "output_text").map((c) => c.text).join("\n");
  };
  const claude = async (q) => {
    const key = secret("ANTHROPIC_API_KEY", true);
    const r = await getJson(`${secret("ANTHROPIC_BASE_URL") || "https://api.anthropic.com"}/v1/messages`, {
      method: "POST", headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: secret("ANTHROPIC_MODEL") || "claude-sonnet-5-5", max_tokens: 2000, tools: [{ type: "web_search_20250305", name: "web_search", max_uses: 3 }], messages: [{ role: "user", content: prompt(q) }] }),
    });
    return (r.content || []).filter((b) => b.type === "text").map((b) => b.text).join("\n");
  };
  for (const q of questions) {
    for (const [on, engine, ask] of [[wantOpenAI, "chatgpt", openai], [wantClaude, "claude", claude]]) {
      if (!on) continue;
      try { rows.push({ q, engine, ...parse(await ask(q)) }); console.log(`${engine}: ${q}`); }
      catch (e) { console.error(`${engine} failed for "${q}": ${e.message}`); }
    }
  }
}

if (!rows.length) die("no answers. Use --from answers.csv and/or --openai / --anthropic with --questions.");

// Merge: later rows replace earlier ones for the same question and engine.
const qs = new Map(), engines = [];
for (const r of rows) {
  if (!engines.includes(r.engine)) engines.push(r.engine);
  if (!qs.has(r.q)) qs.set(r.q, {});
  qs.get(r.q)[r.engine] = { named: r.named, position: r.position, brands: r.brands };
}
const questions = [...qs].map(([q, results]) => ({ q, results }));
const all = questions.flatMap((x) => Object.values(x.results));
saveSection(brand, "ai", {
  status: "ok", asOf: null, engines,
  source: "Each question asked once per assistant, web search on.",
  answers: all.length, named: all.filter((r) => r.named).length, questions,
});
