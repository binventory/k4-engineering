// Server OCR for business cards in the visitor notebook (admin → AI settings → "Business-card scanner").
//   llamaparse: LlamaParse API v2 (job based: action "start" uploads, action "poll" returns the text when ready)
//   mistral:    Mistral OCR (EU), one call
// The text is then sorted into contact fields by the chat model (JSON). Photos and text are passed through, not stored here;
// at LlamaParse the photo and the result are deleted as soon as the text has been read (otherwise they stay there for 48 hours).
import { bump, clientIp, extractCard, fairFast, ipHash, json, later, llmConf, seal, secretsFast, settingsFast, slugOk, unseal } from "../lib/da.mjs";

const LP_BASE = "https://api.cloud.llamaindex.ai";
const TIERS = ["fast", "cost_effective", "agentic", "agentic_plus"];

// longest string found under a text/markdown key (the exact v2 response shape is not documented in detail)
function findText(o) {
  let best = "";
  const walk = (v, k) => {
    if (typeof v === "string") { if (/text|markdown|md/i.test(k) && !/url|error|status|_id$|^id$/i.test(k) && v.length > best.length) best = v; return; }
    if (Array.isArray(v)) {
      const parts = v.map((x) => (typeof x === "string" ? x : (x && (x.text || x.markdown || x.md)) || "")).filter((x) => typeof x === "string" && x);
      if (/text|markdown|pages|md/i.test(k) && parts.join("\n").length > best.length) best = parts.join("\n");
      v.forEach((x) => walk(x, k)); return;
    }
    if (v && typeof v === "object") for (const [kk, vv] of Object.entries(v)) walk(vv, kk);
  };
  walk(o, "");
  return best;
}
// short upstream reason for the function log (never contains our key); visitors only get "upstream"
const reason = (j) => String(j?.detail?.[0]?.msg || j?.detail || j?.message || j?.error?.message || j?.error || j?.job?.error_message || "").replace(/llx-[A-Za-z0-9_-]+/g, "llx-…").slice(0, 240);
const fail = (where, status, j) => { const d = reason(j); console.error("da-ocr", where, status, d); return json({ error: "upstream" }, 502); };
const cleanText = (t) => String(t || "").replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/[#*_`>|]/g, " ").replace(/[ \t]{2,}/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, 4000);

async function finish(fair, s, secrets, text) {
  let fields = null;
  try { fields = await extractCard(await llmConf(fair, s, secrets), text); } catch (e) { console.error("da-ocr extract", String(e?.message || e)); }
  return json({ text, fields });
}

export default async (req, ctx) => {
  if (req.method !== "POST") return json({ error: "method" }, 405);
  let b; try { b = await req.json(); } catch { return json({ error: "bad_request" }, 400); }
  const slug = String(b?.fair || "");
  if (!slugOk(slug)) return json({ error: "unknown_fair" }, 404);
  try {
    const [s, fair, secrets] = await Promise.all([settingsFast(), fairFast(slug), secretsFast()]), mode = s.ocr;
    if (mode !== "mistral" && mode !== "llamaparse") return json({ error: "off" }, 404);
    if (!fair) return json({ error: "unknown_fair" }, 404);
    const ip = ipHash(clientIp(req, ctx)), hour = new Date().toISOString().slice(0, 13);
    const keys = secrets.keys || {};
    const action = b.action === "poll" ? "poll" : "start";

    if (action === "start") {
      const img = String(b?.image || "");
      const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(img);
      if (!m || img.length > 3000000) return json({ error: "bad_image" }, 400);
      // per visitor and for the whole day (the page then reads the card on the phone instead)
      const [mine, all] = await Promise.all([bump(`ocr:${ip}:${hour}`, 3600), bump(`ocrday:${hour.slice(0, 10)}`, 86400)]);
      if (mine > 30 || all > 300) return json({ error: "rate" }, 429);

      if (mode === "mistral") {
        const key = keys.mistral; if (!key) return json({ error: "no_key" }, 503);
        const base = String(s.providers?.mistral?.base || "https://api.mistral.ai/v1").replace(/\/$/, "");
        const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 8000);
        let r; try {
          r = await fetch(base + "/ocr", { method: "POST", signal: ctl.signal, headers: { "Content-Type": "application/json", Authorization: "Bearer " + key },
            body: JSON.stringify({ model: s.ocr_model || "mistral-ocr-latest", document: { type: "image_url", image_url: img } }) });
        } finally { clearTimeout(t); }
        const j = await r.json().catch(() => ({}));
        const text = cleanText((Array.isArray(j.pages) ? j.pages : []).map((p) => p.markdown || "").join("\n"));
        if (!r.ok || !text) return fail("mistral", r.status, j);
        return finish(fair, s, secrets, text);
      }

      // llamaparse: upload and return the job id
      const key = keys.llamaparse; if (!key) return json({ error: "no_key" }, 503);
      const lp = s.ocr_llama || {}, base = String(lp.base || LP_BASE).replace(/\/$/, ""), tier = TIERS.includes(lp.tier) ? lp.tier : "cost_effective";
      const ext = m[1] === "jpeg" ? "jpg" : m[1], auth = { Authorization: "Bearer " + key }, until = Date.now() + 9000;
      const timed = async (url, opt) => { const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), Math.max(1000, until - Date.now())); try { return await fetch(url, { ...opt, signal: ctl.signal }); } finally { clearTimeout(t); } };
      const blob = () => new Blob([Buffer.from(m[2], "base64")], { type: "image/" + m[1] });
      // documented flow: 1) upload the file (purpose "parse"), 2) start a parse job for that file
      const fd = new FormData(); fd.append("file", blob(), "business-card." + ext); fd.append("purpose", "parse");
      let r = await timed(base + "/api/v1/beta/files", { method: "POST", headers: auth, body: fd });
      let j = await r.json().catch(() => ({}));
      let id, file = "";
      if (r.ok && j.id) {
        file = String(j.id);
        r = await timed(base + "/api/v2/parse", { method: "POST", headers: { ...auth, "Content-Type": "application/json" }, body: JSON.stringify({ file_id: file, tier, version: "latest", disable_cache: true }) });
        j = await r.json().catch(() => ({}));
        id = j.id || j.job?.id;
        if (!r.ok || !id) return fail("llamaparse-parse", r.status, j);
      } else if (r.status === 404 || r.status === 405) {
        // older single-call upload
        const form = new FormData(); form.append("file", blob(), "business-card." + ext); form.append("configuration", JSON.stringify({ tier, version: "latest", disable_cache: true }));
        r = await timed(base + "/api/v2/parse/upload", { method: "POST", headers: auth, body: form });
        j = await r.json().catch(() => ({}));
        id = j.id || j.job?.id;
        if (!r.ok || !id) return fail("llamaparse-upload", r.status, j);
      } else return fail("llamaparse-file", r.status, j);
      return json({ job: seal(id + "." + file) });
    }

    // poll (llamaparse only)
    if (mode !== "llamaparse") return json({ error: "bad_request" }, 400);
    const [id, file] = unseal(b.job).split(".");
    if (!/^[A-Za-z0-9_-]{6,80}$/.test(id)) return json({ error: "bad_job" }, 400);
    if ((await bump(`ocrp:${ip}:${hour}`, 3600)) > 600) return json({ error: "rate" }, 429);
    const key = keys.llamaparse; if (!key) return json({ error: "no_key" }, 503);
    const base = String((s.ocr_llama || {}).base || LP_BASE).replace(/\/$/, "");
    const lp = (path, method = "GET") => fetch(base + path, { method, signal: AbortSignal.timeout(8000), headers: { Authorization: "Bearer " + key } });
    const drop = () => later(ctx, Promise.all([lp("/api/v2/parse/" + encodeURIComponent(id), "DELETE"), /^[A-Za-z0-9_-]{6,80}$/.test(file) ? lp("/api/v1/beta/files/" + encodeURIComponent(file), "DELETE") : null])
      .then((rs) => rs.forEach((x) => { if (x && !x.ok) console.error("da-ocr delete", x.status); })));
    const r = await lp("/api/v2/parse/" + encodeURIComponent(id) + "?expand=markdown");
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return fail("llamaparse-poll", r.status, j);
    const st = String(j.job?.status || j.status || "").toUpperCase();
    if (st === "FAILED" || st === "CANCELLED" || st === "ERROR") { await drop(); return fail("llamaparse-job-" + st.toLowerCase(), 200, j); }
    if (st && st !== "COMPLETED" && st !== "SUCCESS") return json({ pending: true });
    await drop();
    const text = cleanText(findText({ ...j, job: undefined }));
    if (!text) return fail("llamaparse-empty", 200, { message: "keys: " + Object.keys(j).join(",") });
    return finish(fair, s, secrets, text);
  } catch (e) {
    return fail("exception", 0, { message: String(/Abort|Timeout/.test(e?.name) ? "timeout" : e?.message || e) });
  }
};
