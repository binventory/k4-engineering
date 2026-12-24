# k4-engineering.eu

Website of K4-Engineering, Augsburg, and the live demo of **Fairway**, the AI visitor assistant for trade fairs.

| Part | Where | Built with |
|---|---|---|
| Website (home, Impressum, Datenschutz) | `src/` | TanStack Start, React, Tailwind (connected to Lovable) |
| Fairway demo | `public/demo-ai-agent/` | plain HTML, CSS and JavaScript, installable web app |
| Fairway functions | `netlify/functions/da-*.mjs`, `netlify/lib/da.mjs` | Netlify Functions, no dependencies |
| Presentation of the demo | `public/fair-agent/` | static page |
| Other pages | `public/*/` | static pages |

Every push to `main` is deployed by Netlify; every pull request gets its own preview address.
`main` also syncs with Lovable, so its history must never be rewritten (see `AGENTS.md`).

## Fairway demo

`/demo-ai-agent/?fair=<name>` opens one fair. Visitors ask in their own language, see exhibitors with hall and stand, open the hall plan and the programme, and keep a notebook that stays on their phone.

How an answer is made (`da-chat`):

1. A small model reads the question: language, topic, search words.
2. The function picks the matching exhibitors from the fair's own data.
3. A larger model answers from this data only; the text is streamed to the page, followed by the exhibitor cards.

If the main model is at its rate limit, the spare model answers. Models, keys and limits are set in the admin page (`/demo-ai-agent/admin/`).

| Function | Purpose |
|---|---|
| `da-chat` | answers a question (JSON or event stream) |
| `da-meta`, `da-list`, `da-plan`, `da-manifest` | public data of a fair, served from Netlify's CDN and refreshed when the fair is saved |
| `da-ocr` | optional server reading of business cards; without it the phone reads them itself |
| `da-admin` | admin page: fairs, exhibitors, hall plan, programme, sponsors, AI settings |

Data lives in Supabase (`supabase/fair_agent_setup.sql`). Row level security is on without any policy, so only the functions can read it.

### Set-up

Environment variables in Netlify (never in this repository): `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, `ADMIN_PASSWORD` (at least 12 characters), `SESSION_SECRET`.

### After changing the demo

- Raise the number in `V` in `public/demo-ai-agent/sw.js`, otherwise phones keep the old files for a while.
- Run `npm test`. It checks all functions with stand-ins for the database and the AI service: no keys, no network, no costs.
