// npm test  (node --test, no dependencies)
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { ai, bigFair, calls, db, reset, smallFair } from "./mock.mjs";
import * as da from "../lib/da.mjs";
import chat from "../functions/da-chat.mjs";
import meta from "../functions/da-meta.mjs";
import list from "../functions/da-list.mjs";
import plan from "../functions/da-plan.mjs";
import manifest from "../functions/da-manifest.mjs";
import admin from "../functions/da-admin.mjs";
import ocr from "../functions/da-ocr.mjs";

const BASE = "https://site.test/.netlify/functions/", IP = { ip: "203.0.113.7" };
const get = (fn, q) => fn(new Request(BASE + q), IP);
const post = (fn, body, headers = {}, ctx = IP) => fn(new Request(BASE + "x", { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) }), ctx);
const ask = (content, more = {}) => ({ fair: "big", lang: "de", messages: [{ role: "user", content }], ...more });
const groq = () => calls.filter((c) => c.host === "api.groq.com");
beforeEach(() => { reset(); da.forget(); db.fairs.big = bigFair(); db.fairs.small = smallFair(); });

test("search words: umlauts, accents and Arabic vowel signs are folded", () => {
  assert.equal(da.norm("Schweißen für Çelik"), "schweissen fuer celik");
  assert.equal(da.norm("مُحَرِّك"), "محرك");
  assert.ok(da.retrieve(bigFair().exhibitors, ["Robotern"], 5).some((e) => e.name === "Greifwerk Technik AG"));
});
test("language guess: Turkish and Polish letters win over ö/ü", () => {
  assert.equal(da.guessLang("Döküm için hangi firmalar var, nerede çalışıyor?"), "tr");
  assert.equal(da.guessLang("Która firma łączy przewody?"), "pl");
  assert.equal(da.guessLang("Wo ist die Toilette?"), "de");
  assert.equal(da.guessLang("أين المدخل؟"), "ar");
});
test("robots.txt: rules for * apply, also in groups with several user-agents", () => {
  assert.equal(da.robotsAllow("User-agent: *\nUser-agent: Foo\nDisallow: /"), false);
  assert.equal(da.robotsAllow("User-agent: Foo\nDisallow: /\n\nUser-agent: *\nDisallow: /admin"), true);
});
test("company cards: whole names only, legal form does not matter, order of the answer", () => {
  const ex = bigFair().exhibitors, names = (t) => da.mentioned(t, ex).map((c) => c.name);
  assert.deepEqual(names("Eine Abbildung gibt es bei **Greifwerk Technik** und bei Robonaut Systems."), ["Greifwerk Technik AG", "Robonaut Systems GmbH"]);
  assert.deepEqual(names("ABB steht in Halle 1."), ["ABB"]);
});
test("answers are checked against the exhibitor list: stand and ad label", () => {
  const ex = [{ name: "VAF GmbH", stand: "3-D11" }, { name: "Keep Motion", stand: "1-A02", sponsored: true }, { name: "SycoTec GmbH & Co.KG", stand: "3-C42, 5-C37" }];
  assert.equal(da.proofread("- **VAF GmbH** – 1-A02 – Prüftechnik\n- **Keep Motion** – 1‑A02 – Motoren", ex, "de"), "- **VAF GmbH** – 3-D11 – Prüftechnik\n- **Keep Motion** (Anzeige) – 1‑A02 – Motoren");
  const fine = "**Keep Motion** (annuncio) offre motori.\n- **SycoTec** – 5-C37 – vicino a 1-A02\n- **Keep Motion** – 1-A02 – (annuncio) motori\n- **Sconosciuta** – 9-Z99\nPadiglione 1-A02";
  assert.equal(da.proofread(fine, ex, "it"), fine);
});
test("prompt: the fixed part is the same for every question, the changing part comes last", async () => {
  await post(chat, ask("Wer baut Roboter?")); ai.lang = "ar"; ai.topic = "app";
  await post(chat, ask("كيف يعمل التطبيق؟", { lang: "ar" }));
  const sys = groq().filter((c) => !c.body.response_format).map((c) => c.body.messages);
  assert.equal(sys[0][0].content, sys[1][0].content);
  assert.match(sys[0][0].content, /Halle 1: toilets, food/);
  assert.match(sys[0].at(-1).content, /Robonaut Systems GmbH \| 1-A10/);
  assert.match(sys[0].at(-1).content, /in German/); assert.doesNotMatch(sys[0].at(-1).content, /How this app works/);
  assert.match(sys[1].at(-1).content, /in Arabic/); assert.match(sys[1].at(-1).content, /معرضي/);
});
test("small fair: the whole list is part of the fixed prompt", () => {
  assert.match(da.basePrompt(smallFair()), /Greifwerk Technik AG \| 1-B13/);
  assert.doesNotMatch(da.turnPrompt(smallFair(), [], {}), /Greifwerk/);
});

test("chat: answer with cards, few database calls, no address stored", async () => {
  ai.terms = ["Roboter"];
  const r = await post(chat, ask("Wer baut Roboter?")), j = await r.json();
  assert.equal(r.status, 200); assert.equal(j.lang, "de");
  assert.equal(j.cards[0].name, "Robonaut Systems GmbH"); assert.equal(j.cards[0].sponsored, true);
  assert.equal(calls.filter((c) => c.host === "db.test").length, 6);
  assert.ok(!JSON.stringify(db.rl).includes("203.0.113"));
  await post(chat, ask("Und Greifer?"));
  assert.equal(calls.filter((c) => c.path.includes("da_fairs")).length, 1, "fair is remembered for the next question");
});
test("chat: main model at its limit -> the spare model answers", async () => {
  ai.busy["openai/gpt-oss-120b"] = 30;
  const r = await post(chat, ask("Wer baut Roboter?"));
  assert.equal(r.status, 200); assert.equal(groq().at(-1).body.model, "openai/gpt-oss-20b");
});
test("chat: everything busy -> 503 with waiting time, no retry when the daily limit is reached", async () => {
  ai.busy = { "openai/gpt-oss-120b": 30, "openai/gpt-oss-20b": 12 };
  let r = await post(chat, ask("Wer baut Roboter?")); assert.equal(r.status, 503); assert.deepEqual(await r.json(), { error: "busy", retry: 12 });
  ai.busy = { "openai/gpt-oss-120b": 900, "openai/gpt-oss-20b": 1200 };
  r = await post(chat, ask("Wer baut Roboter?", { stream: 1 })); assert.equal(r.status, 503); assert.equal((await r.json()).retry, 0);
});
test("chat: streamed answer ends with the whole text and the cards", async () => {
  const r = await post(chat, ask("Wer baut Roboter?", { stream: 1 }));
  assert.match(r.headers.get("content-type"), /event-stream/);
  const ev = (await r.text()).trim().split("\n\n").map((l) => JSON.parse(l.slice(5))), end = ev.pop();
  assert.equal(ev.map((e) => e.d).join("").trim().replace(" [SPONSORED]", ""), end.reply.replace(" (Anzeige)", "")); assert.match(end.reply, /Robonaut Systems GmbH\*\* \(Anzeige\)/); assert.ok(ev.length > 5); assert.ok(end.cards.length > 0);
});
test("suggested questions and sectors: made once, kept on the CDN; typed text is not accepted", async () => {
  let r = await get(chat, "da-chat?fair=big&lang=de&ask=" + encodeURIComponent("Welche Firmen stellen aus?")), j = await r.json();
  assert.equal(r.status, 200); assert.ok(j.reply); assert.match(r.headers.get("netlify-cdn-cache-control"), /max-age=86400/); assert.equal(r.headers.get("netlify-vary"), "query=fair|lang|ask|sector");
  const n = groq().length;
  assert.equal((await get(chat, "da-chat?fair=big&lang=de&ask=Etwas%20anderes")).status, 404); assert.equal((await get(chat, "da-chat?fair=big&lang=de&sector=x")).status, 404); assert.equal(groq().length, n);
  r = await get(chat, "da-chat?fair=big&lang=it&sector=" + encodeURIComponent("Automation & Robotik / Automation & robotics")); j = await r.json();
  assert.equal(j.lang, "it"); assert.equal(j.cards[0].name, "Robonaut Systems GmbH"); assert.equal(groq().length, n + 1, "no understanding step needed");
  assert.match(groq().at(-1).body.messages.at(-1).content, /in Italian.*\(annuncio\)/s);
  assert.ok(!Object.keys(db.rl).some((k) => k.startsWith("stat:"))); await get(chat, "da-chat?fair=big&n=1"); assert.ok(Object.keys(db.rl).some((k) => k.startsWith("stat:big:")));
  ai.busy = { "openai/gpt-oss-120b": 900, "openai/gpt-oss-20b": 900 };
  r = await get(chat, "da-chat?fair=big&lang=de&ask=" + encodeURIComponent("Welche Firmen stellen aus?")); assert.equal(r.status, 503); assert.equal(r.headers.get("netlify-cdn-cache-control"), null);
});
test("chat: limits and bad input", async () => {
  assert.equal((await post(chat, { fair: "big", messages: [] })).status, 400);
  assert.equal((await post(chat, ask("x", { fair: "nope" }))).status, 404);
  assert.equal((await post(chat, ask("x", { fair: "../x" }))).status, 404);
  assert.equal((await get(chat, "da-chat?fair=big")).status, 204);
  assert.equal(groq().length, 0);
  db.settings.llm = { rate_per_hour: 2 }; da.forget();
  await post(chat, ask("1")); await post(chat, ask("2"));
  assert.equal((await post(chat, ask("3"))).status, 429);
});
test("old rate-limit counters are removed once a day, in production only", async () => {
  await post(chat, ask("x")); assert.ok(!calls.some((c) => c.method === "DELETE"));
  reset(); da.forget(); db.fairs.big = bigFair();
  await chat(new Request(BASE + "da-chat?fair=big&n=1"), { ...IP, deploy: { context: "production" } });
  await post(chat, ask("y"), {}, { ...IP, deploy: { context: "production" } });
  const del = calls.filter((c) => c.method === "DELETE");
  assert.equal(del.length, 1); assert.match(decodeURIComponent(del[0].path), /da_rl\?k=not\.like\.stat:\*&ts=lt\.20/);
});

test("public data is served from the CDN and tagged per fair", async () => {
  for (const [fn, q] of [[meta, "da-meta?fair=big&lang=de"], [list, "da-list?fair=big"], [plan, "da-plan?fair=big"], [manifest, "da-manifest?fair=big"]]) {
    const r = await get(fn, q);
    assert.equal(r.status, 200, q); assert.match(r.headers.get("netlify-cdn-cache-control"), /durable, max-age=300, stale-while-revalidate/); assert.equal(r.headers.get("netlify-cache-tag"), "da,da-big");
  }
  assert.equal((await get(meta, "da-meta?fair=nope")).headers.get("netlify-cdn-cache-control"), null);
});
test("page data: translated once, failed translation is kept only briefly, unknown language = German", async () => {
  let r = await get(meta, "da-meta?fair=big&lang=it"), j = await r.json();
  assert.equal(j.lang, "it"); assert.equal(j.questions[0], "Welche Firmen stellen aus? (tr)"); assert.equal(j.layout.image, undefined); assert.equal(j.layout.has_image, true);
  const n = groq().length; await get(meta, "da-meta?fair=big&lang=it"); assert.equal(groq().length, n);
  ai.translate = false; r = await get(meta, "da-meta?fair=big&lang=fr"); j = await r.json();
  assert.equal(j.lang, "de"); assert.match(r.headers.get("netlify-cdn-cache-control"), /max-age=60$/);
  const m = groq().length; assert.equal((await (await get(meta, "da-meta?fair=big&lang=nl")).json()).lang, "de"); assert.equal(groq().length, m);
});
test("manifest: old default blue counts as not set", async () => {
  assert.equal((await (await get(manifest, "da-manifest?fair=big")).json()).theme_color, "#176a53");
  db.fairs.big.accent = "#aa3300"; da.forget();
  assert.equal((await (await get(manifest, "da-manifest?fair=big")).json()).theme_color, "#aa3300");
});

test("admin: login, new list keeps logo, profile and booked package, CDN copy is purged", async () => {
  assert.equal((await post(admin, { action: "state" })).status, 401);
  assert.equal((await post(admin, { action: "login", password: "wrong" })).status, 401);
  const { token } = await (await post(admin, { action: "login", password: "test-password-123" })).json(), auth = { authorization: "Bearer " + token };
  const r = await post(admin, { action: "saveFair", slug: "big", exhibitors: [{ name: "Robonaut Systems GmbH", stand: "3-A01" }, { name: "Neu AG" }] }, auth);
  assert.deepEqual(await r.json(), { ok: true, count: 2 });
  assert.deepEqual(db.fairs.big.exhibitors[0], { name: "Robonaut Systems GmbH", stand: "3-A01", profile: "Baut Cobots.", logo: "/demo-ai-agent/logos/x.png", sponsored: true, tier: 3 });
  assert.deepEqual(calls.at(-1).body, { site_id: "test-site", cache_tags: ["da-big"] });
  await post(admin, { action: "saveFair", slug: "big", exhibitors: [{ name: "Robonaut Systems GmbH", sponsored: false }] }, auth);
  assert.equal(db.fairs.big.exhibitors[0].sponsored, undefined);
  assert.equal((await post(admin, { action: "state" }, { authorization: "Bearer " + token.slice(0, -2) + "xx" })).status, 401);
});
test("card scanner: photo and result are deleted at the OCR service, job ids cannot be forged", async () => {
  db.settings.llm = { ocr: "llamaparse" }; da.forget();
  const { job } = await (await post(ocr, { fair: "big", image: "data:image/jpeg;base64,/9j/4AAQ" })).json();
  const j = await (await post(ocr, { fair: "big", action: "poll", job })).json();
  assert.equal(j.fields.name, "Anna Beispiel"); assert.match(j.text, /Robonaut/);
  assert.deepEqual(calls.filter((c) => c.method === "DELETE").map((c) => c.path).sort(), ["/api/v1/beta/files/file-123456", "/api/v2/parse/job-123456"]);
  assert.equal((await post(ocr, { fair: "big", action: "poll", job: "job-999999.file-9~abc" })).status, 400);
});
test("addresses are keyed: not a plain hash", () => {
  assert.equal(da.ipHash("203.0.113.7"), da.ipHash("203.0.113.7"));
  assert.notEqual(da.ipHash("203.0.113.7"), da.ipHash("203.0.113.8"));
  assert.match(da.ipHash("203.0.113.7"), /^[0-9a-f]{16}$/);
});
