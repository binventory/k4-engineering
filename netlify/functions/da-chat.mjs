import { LANGS, basePrompt, bump, clientIp, fairFast, ipHash, json, later, llmChat, llmConf, llmStream, mentioned, needsRetrieval, retrieve, secretsFast, settingsFast, slugOk, sweep, turnPrompt, understand } from "../lib/da.mjs";

// Answers one visitor question.
//   GET  ?fair=…                         warm-up, called once when the page is open: 204
//   POST {fair, lang, messages}          -> {reply, lang, cards}
//   POST {fair, lang, messages, stream}  -> event stream: {"d":"text piece"} …, then {"reply","lang","cards"} or {"error"}
// Errors before the first word keep their HTTP status: 400 empty · 404 unknown_fair · 429 rate · 502 upstream · 503 busy / not_configured
const EVENTS = { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-store, no-transform", "x-robots-tag": "noindex, nofollow", "x-content-type-options": "nosniff" };

function problem(e, slug) {
  const m = String(e?.message || "");
  console.error("da-chat", slug, m);
  if (m === "no_key") return [{ error: "not_configured" }, 503];
  // a short wait is announced to the page, which then tries again by itself; 0 = no point in waiting (e.g. the daily limit)
  if (m === "busy") return [{ error: "busy", retry: e.wait > 45 ? 0 : Math.max(3, Math.ceil(e.wait || 20)) }, 503];
  return [{ error: "upstream" }, 502];
}
function history(messages, maxChars) {
  const out = [];
  for (const m of messages.slice(-6)) {
    const role = m?.role === "assistant" ? "assistant" : "user";
    const content = String(m?.content ?? "").slice(0, role === "assistant" ? 900 : maxChars).trim();
    if (content) out.push({ role, content });
  }
  return out;
}

export default async (req, ctx) => {
  if (req.method === "GET") {
    const slug = new URL(req.url).searchParams.get("fair") || "";
    if (slugOk(slug)) await Promise.allSettled([fairFast(slug), settingsFast(), secretsFast()]);
    return new Response(null, { status: 204, headers: { "cache-control": "no-store", "x-robots-tag": "noindex, nofollow" } });
  }
  if (req.method !== "POST") return json({ error: "method" }, 405);
  let inp; try { inp = await req.json(); } catch { return json({ error: "bad_request" }, 400); }
  const slug = String(inp?.fair || ""), sent = Array.isArray(inp?.messages) ? inp.messages : [], last = sent.at(-1);
  if (!slugOk(slug)) return json({ error: "unknown_fair" }, 404);
  if (!last || last.role === "assistant" || !String(last.content ?? "").trim()) return json({ error: "empty" }, 400);

  try {
    // one round trip to the database instead of seven
    const now = new Date().toISOString(), day = now.slice(0, 10);
    const [fair, s, secrets, perIp, perDay] = await Promise.all([fairFast(slug), settingsFast(), secretsFast(),
      bump(`ip:${ipHash(clientIp(req, ctx))}:${now.slice(0, 13)}`, 3600), bump(`day:${day}`, 86400)]);
    if (!fair) return json({ error: "unknown_fair" }, 404);
    if (perIp > s.rate_per_hour || perDay > s.daily_cap) return json({ error: "rate" }, 429);
    const live = ctx?.deploy?.context === "production";
    await later(ctx, Promise.all([bump(`stat:${slug}:${day}`, 31536000), perDay === 1 && live ? sweep() : null]));

    const ui = LANGS[String(inp.lang || "")] ? String(inp.lang) : "en";
    const talk = history(sent, s.max_chars), exh = fair.exhibitors || [];
    const conf = await llmConf(fair, s, secrets);
    const q = await understand(conf, talk, ui, exh);
    const fit = needsRetrieval(exh) ? retrieve(exh, q.terms, 14, q.sectors) : exh;
    const msgs = [{ role: "system", content: basePrompt(fair) }, ...talk, { role: "system", content: turnPrompt(fair, fit, q, ui) }];
    const opts = { temp: 0.2, max: 900 };
    const result = (reply) => {
      let cards = []; try { cards = mentioned(reply, fit.length < exh.length ? [...fit, ...exh] : exh); } catch { /* cards are optional */ }
      return { reply, lang: q.lang, cards };
    };
    if (!inp.stream) return json(result(await llmChat(conf, msgs, opts)));

    const read = await llmStream(conf, msgs, opts), enc = new TextEncoder();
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
