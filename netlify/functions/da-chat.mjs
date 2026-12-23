import { LANGS, basePrompt, bump, cdn, clientIp, fairFast, getSetting, ipHash, json, later, llmChat, llmConf, llmStream, mentioned, needsRetrieval, proofread, retrieve, secretsFast, sectorList, settingsFast, slugOk, sweep, turnPrompt, understand } from "../lib/da.mjs";

// Answers a visitor.
//   POST {fair, lang, messages}             -> {reply, lang, cards}
//   POST {fair, lang, messages, stream: 1}  -> event stream: {"d":"text piece"} …, then {"reply","lang","cards"} or {"error"}
//   GET  ?fair&lang&ask=<suggested question> or &sector=<sector>  -> the same JSON, made once and kept on the CDN
//   GET  ?fair                              -> 204, called when the page is open: wakes the function up; with &n=1 it counts a question
// Errors before the first word keep their HTTP status: 400 empty · 404 unknown · 429 rate · 502 upstream · 503 busy / not_configured
const EVENTS = { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-store, no-transform", "x-robots-tag": "noindex, nofollow", "x-content-type-options": "nosniff" };
const ANSWER = { temp: 0.2, max: 900 };
const uiLang = (v) => (LANGS[String(v || "")] ? String(v) : "en");
const load = (slug) => Promise.all([fairFast(slug), settingsFast(), secretsFast()]);

function problem(e, slug) {
  const m = String(e?.message || "");
  console.error("da-chat", slug, m);
  if (m === "no_key") return [{ error: "not_configured" }, 503];
  // a short wait is announced to the page, which then tries again by itself; 0 = no point in waiting (e.g. the daily limit)
  if (m === "busy") return [{ error: "busy", retry: e.wait > 45 ? 0 : Math.max(3, Math.ceil(e.wait || 20)) }, 503];
  return [{ error: "upstream" }, 502];
}
// one request of this visitor and one of the day; returns [allowed, first request of the day]
async function count(req, ctx, settings) {
  const now = new Date().toISOString();
  const [s, ip, day] = await Promise.all([settings, bump(`ip:${ipHash(clientIp(req, ctx))}:${now.slice(0, 13)}`, 3600), bump(`day:${now.slice(0, 10)}`, 86400)]);
  return [ip <= s.rate_per_hour && day <= s.daily_cap, day === 1];
}
const stat = (slug) => bump(`stat:${slug}:${new Date().toISOString().slice(0, 10)}`, 31536000);

function history(messages, maxChars) {
  const out = [];
  for (const m of messages.slice(-6)) {
    const role = m?.role === "assistant" ? "assistant" : "user";
    const content = String(m?.content ?? "").slice(0, role === "assistant" ? 900 : maxChars).trim();
    if (content) out.push({ role, content });
  }
  return out;
}
function prompt(fair, talk, q, ui) {
  const exh = fair.exhibitors || [], fit = needsRetrieval(exh) ? retrieve(exh, q.terms, 14, q.sectors) : exh;
  return {
    msgs: [{ role: "system", content: basePrompt(fair) }, ...talk, { role: "system", content: turnPrompt(fair, fit, q, ui) }],
    result(text) {
      const reply = proofread(text, exh, q.lang);
      let cards = []; try { cards = mentioned(reply, fit.length < exh.length ? [...fit, ...exh] : exh); } catch { /* cards are optional */ }
      return { reply, lang: q.lang, cards };
    },
  };
}

// Suggested questions and sector buttons: everybody gets the same answer, so it is made once and kept on the CDN until the fair is saved.
// Only texts from the fair's own lists are accepted, never something a visitor has typed.
async function ready(req, ctx, slug, p) {
  const ui = uiLang(p.get("lang")), ask = p.get("ask"), sector = p.get("sector");
  const [fair, s, secrets] = await load(slug);
  if (!fair) return json({ error: "unknown_fair" }, 404);
  const known = sector ? sectorList(fair.exhibitors || []).some(([n]) => n === sector)
    : ((ui === "de" ? fair.questions : (await getSetting(`i18n:${slug}:${ui}`, null))?.q) || []).includes(ask);
  if (!known) return json({ error: "unknown_question" }, 404);
  if (!(await count(req, ctx, s))[0]) return json({ error: "rate" }, 429);
  const conf = await llmConf(fair, s, secrets), name = sector && (sector.split("/")[1] || sector).trim();
  const talk = [{ role: "user", content: sector ? `Which exhibitors are in the sector "${name}"? Name the six most interesting ones, each with its stand and one short reason.` : ask }];
  const q = sector ? { topic: "exhibitors", terms: [], sectors: [sector] } : await understand(conf, talk, ui, fair.exhibitors || []);
  const { msgs, result } = prompt(fair, talk, { ...q, lang: ui }, ui);
  return cdn(json(result(await llmChat(conf, msgs, ANSWER))), slug, { fresh: 86400, vary: "fair|lang|ask|sector" });
}

export default async (req, ctx) => {
  if (req.method === "GET") {
    const p = new URL(req.url).searchParams, slug = p.get("fair") || "";
    if (!slugOk(slug)) return json({ error: "unknown_fair" }, 404);
    try {
      if (p.has("ask") || p.has("sector")) return await ready(req, ctx, slug, p);
      const [fair] = await load(slug);
      if (fair && p.get("n") === "1" && (await count(req, ctx, settingsFast()))[0]) await stat(slug);
    } catch (e) { if (p.has("ask") || p.has("sector")) return json(...problem(e, slug)); }
    return new Response(null, { status: 204, headers: { "cache-control": "no-store", "x-robots-tag": "noindex, nofollow" } });
  }
  if (req.method !== "POST") return json({ error: "method" }, 405);
  let inp; try { inp = await req.json(); } catch { return json({ error: "bad_request" }, 400); }
  const slug = String(inp?.fair || ""), sent = Array.isArray(inp?.messages) ? inp.messages : [], last = sent.at(-1);
  if (!slugOk(slug)) return json({ error: "unknown_fair" }, 404);
  if (!last || last.role === "assistant" || !String(last.content ?? "").trim()) return json({ error: "empty" }, 400);

  try {
    // one round trip to the database instead of seven
    const [[fair, s, secrets], [allowed, firstToday]] = await Promise.all([load(slug), count(req, ctx, settingsFast())]);
    if (!fair) return json({ error: "unknown_fair" }, 404);
    if (!allowed) return json({ error: "rate" }, 429);
    await later(ctx, Promise.all([stat(slug), firstToday && ctx?.deploy?.context === "production" ? sweep() : null]));

    const ui = uiLang(inp.lang), talk = history(sent, s.max_chars), conf = await llmConf(fair, s, secrets);
    const { msgs, result } = prompt(fair, talk, await understand(conf, talk, ui, fair.exhibitors || []), ui);
    if (!inp.stream) return json(result(await llmChat(conf, msgs, ANSWER)));

    const read = await llmStream(conf, msgs, ANSWER), enc = new TextEncoder();
    return new Response(new ReadableStream({
      async start(c) {
        const send = (o) => c.enqueue(enc.encode("data: " + JSON.stringify(o) + "\n\n"));
        try { send(result(await read((d) => send({ d })))); } catch (e) { try { send(problem(e, slug)[0]); } catch { /* visitor has left */ } }
        try { c.close(); } catch { /* already closed */ }
      },
    }), { headers: EVENTS });
  } catch (e) {
    return json(...problem(e, slug));
  }
};
