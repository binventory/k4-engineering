import { cdn, fairFast, slugOk } from "../lib/da.mjs";

// Serves the fair's uploaded floor-plan image (stored as a small data URL) as a cacheable image.
export default async (req) => {
  const slug = new URL(req.url).searchParams.get("fair") || "";
  if (!slugOk(slug)) return new Response("not found", { status: 404 });
  let fair; try { fair = await fairFast(slug); } catch { return new Response("upstream", { status: 502 }); }
  const m = /^data:(image\/(?:jpeg|webp|png));base64,(.+)$/.exec(fair?.layout?.image || "");
  if (!m) return new Response("not found", { status: 404 });
  return cdn(new Response(Buffer.from(m[2], "base64"), { headers: { "content-type": m[1], "x-content-type-options": "nosniff", "x-robots-tag": "noindex" } }), slug, { browser: 300 });
};
