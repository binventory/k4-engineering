// Stand-ins for Supabase, the AI provider, LlamaParse and the Netlify purge API:
// the functions run unchanged, without network, keys or costs.
Object.assign(process.env, { SUPABASE_URL: "https://db.test", SUPABASE_SERVICE_KEY: "test-key", SESSION_SECRET: "test-secret", ADMIN_PASSWORD: "test-password-123", NETLIFY_PURGE_API_TOKEN: "test-token", SITE_ID: "test-site" });

export const db = { fairs: {}, settings: {}, rl: {} };
export const calls = []; // every outgoing request
export const ai = { busy: {}, delay: 0, lang: "de", topic: "exhibitors", terms: [], translate: true, reply: "" };
export const reset = () => {
  for (const o of [db.fairs, db.settings, db.rl]) for (const k of Object.keys(o)) delete o[k];
  calls.length = 0;
  Object.assign(ai, { busy: {}, delay: 0, lang: "de", topic: "exhibitors", terms: [], translate: true, reply: "" });
  db.settings.secrets = { keys: { groq: "test", llamaparse: "test" } };
};

const J = (o, status = 200, headers = {}) => new Response(o === null ? null : JSON.stringify(o), { status, headers: { "content-type": "application/json", ...headers } });
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

function supabase(path, method, body) {
  const q = new URLSearchParams(path.split("?")[1] || ""), table = path.split("?")[0], eq = (k) => (q.get(k) || "").replace(/^eq\./, "");
  if (table === "rpc/da_bump") return J((db.rl[body.p_k] = (db.rl[body.p_k] || 0) + 1));
  if (table === "da_fairs") {
    if (method === "POST") { db.fairs[body.slug] = structuredClone(body.data); return J(null, 201); }
    if (method === "DELETE") { delete db.fairs[eq("slug")]; return J(null, 204); }
    if (q.has("slug")) return J(db.fairs[eq("slug")] ? [{ data: db.fairs[eq("slug")] }] : []);
    return J(Object.entries(db.fairs).map(([slug, data]) => ({ slug, data })));
  }
  if (table === "da_settings") {
    if (method === "POST") { db.settings[body.key] = structuredClone(body.value); return J(null, 201); }
    return J(db.settings[eq("key")] ? [{ value: db.settings[eq("key")] }] : []);
  }
  if (table === "da_rl") return method === "DELETE" ? J(null, 204) : J(Object.entries(db.rl).filter(([k]) => k.startsWith("stat:")).map(([k, n]) => ({ k, n })));
  return J({ message: "unknown table " + table }, 404);
}

function answer(body) {
  const sys = body.messages.filter((m) => m.role === "system").map((m) => m.content), last = sys.at(-1), user = body.messages.filter((m) => m.role === "user").at(-1)?.content || "";
  if (body.response_format) {
    if (/^You analyse/.test(sys[0])) return JSON.stringify({ lang: ai.lang, topic: ai.topic, terms: ai.terms, sectors: [] });
    if (/^Translate/.test(sys[0])) return ai.translate ? user.replace(/"([^"]+)"/g, (m, t) => (/^(ads|q|w|f)$/.test(t) ? m : `"${t} (tr)"`)) : user;
    return JSON.stringify({ name: "Anna Beispiel", company: "Robonaut Systems GmbH", email: "anna@example.com" });
  }
  if (ai.reply) return ai.reply;
  const rows = [...(last + sys[0]).matchAll(/^- ([^|\n]+) \| ([^|\n]+) \| ([^\n]+)$/gm)].slice(0, 4);
  return "Diese Aussteller passen zu Ihrer Frage:\n\n" + rows.map((m) => `- **${m[1]}** – ${m[2]} – ${m[3].split(" | ").at(-1).slice(0, 90)}`).join("\n");
}

async function provider(body) {
  const b = ai.busy[body.model];
  if (b !== undefined) return J({ error: { message: "rate limit" } }, 429, { "retry-after": String(b) });
  const text = answer(body), usage = { prompt_tokens: Math.round(JSON.stringify(body.messages).length / 4), completion_tokens: Math.round(text.length / 4), prompt_tokens_details: { cached_tokens: 0 } };
  if (!body.stream) { await pause(ai.delay * 6); return J({ choices: [{ message: { content: text }, finish_reason: "stop" }], usage }); }
  const parts = text.match(/\S+\s*|\s+/g) || [], enc = new TextEncoder();
  return new Response(new ReadableStream({
    async start(c) {
      const send = (o) => c.enqueue(enc.encode("data: " + (typeof o === "string" ? o : JSON.stringify(o)) + "\n\n"));
      await pause(ai.delay * 6);
      send({ choices: [{ delta: { role: "assistant", reasoning: "…" } }] });
      for (const p of parts) { send({ choices: [{ delta: { content: p } }] }); if (ai.delay) await pause(ai.delay); }
      send({ choices: [{ delta: {}, finish_reason: "stop" }], x_groq: { usage } }); send("[DONE]"); c.close();
    },
  }), { headers: { "content-type": "text/event-stream" } });
}

function llama(path, method) {
  if (method === "DELETE") return J({ id: "x" });
  if (path === "/api/v1/beta/files") return J({ id: "file-123456" });
  if (path === "/api/v2/parse") return J({ id: "job-123456", status: "PENDING" });
  return J({ job: { id: "job-123456", status: "COMPLETED" }, markdown: { pages: [{ markdown: "Anna Beispiel\nRobonaut Systems GmbH\nanna@example.com" }] } });
}

globalThis.fetch = async (input, opt = {}) => {
  const u = new URL(String(input)), method = opt.method || "GET";
  let body = opt.body; if (typeof body === "string") { try { body = JSON.parse(body); } catch { /* text */ } }
  calls.push({ url: u.href, host: u.host, path: u.pathname + u.search, method, body });
  if (u.host === "db.test") return supabase(u.href.split("/rest/v1/")[1], method, body);
  if (u.host === "api.groq.com") return provider(body);
  if (u.host.endsWith("llamaindex.ai")) return llama(u.pathname, method);
  if (u.host === "api.netlify.com") return J(null, 202);
  throw new Error("no network in tests: " + u.href);
};

// a fair with 60 exhibitors (more than 40: the functions search in the list) and one with 3
export const bigFair = () => ({
  name: "Testmesse 2027", dates: "20.–22. April 2027", venue: "Messe Musterstadt", accent: "#0b5fa5", organiser_contact: "info@example.com", welcome: "Willkommen!",
  info: "Öffnungszeiten: 9 bis 18 Uhr.", questions: ["Welche Firmen stellen aus?"], ads: [{ text: "Ihr Banner", url: "https://example.com", cta: "Mehr" }],
  layout: { halls: [{ id: "1", name: "Halle 1", icons: ["wc", "food"] }, { id: "2", name: "Halle 2", icons: [] }], entrance: { label: "Eingang", icons: ["info"] }, image: "data:image/png;base64,iVBORw0KGgo=" },
  program: { note: "Beispielprogramm", events: [{ id: "e1", date: "2027-04-20", start: "10:00", title: "Cobots im Mittelstand", room: "Forum Halle 1", type: "talk", desc: "In 90 Tagen zur ersten Zelle" }] },
  exhibitors: [
    { name: "Robonaut Systems GmbH", stand: "1-A10", country: "Germany", sector: "Automation & Robotik / Automation & robotics", description: "Kollaborative Roboter", website: "https://example.com", sponsored: true, tier: 3, logo: "/demo-ai-agent/logos/x.png", profile: "Baut Cobots." },
    { name: "Greifwerk Technik AG", stand: "1-B13", country: "Switzerland", sector: "Automation & Robotik / Automation & robotics", description: "Greifer und Vakuumtechnik für Roboter" },
    { name: "ABB", stand: "1-C01", country: "Switzerland", sector: "Automation & Robotik / Automation & robotics", description: "Industrieroboter" },
    ...Array.from({ length: 57 }, (_, i) => ({ name: `Musterfirma ${i + 1} GmbH`, stand: `2-A${i + 10}`, country: "Germany", sector: "Lebensmitteltechnik / Food technology", description: "Abfüllanlagen und Verpackung" })),
  ],
});
export const smallFair = () => ({ ...bigFair(), name: "Kleine Messe", exhibitors: bigFair().exhibitors.slice(0, 3) });
