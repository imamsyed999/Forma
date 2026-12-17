<div align="center">

<img src="public/mark.svg" alt="" width="64" />

# Forma

**Talk through how a business works. Watch it turn into a live system diagram and the screens of the app it needs.**

[![MIT License](https://img.shields.io/badge/license-MIT-6c47ff?style=flat-square)](LICENSE)
[![Node 24](https://img.shields.io/badge/node-24-3c873a?style=flat-square)](https://nodejs.org)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-19ad88?style=flat-square)](CONTRIBUTING.md)
[![Donate](https://img.shields.io/badge/%E2%9D%A4%20Donate-Stripe-ff4f8b?style=flat-square)](https://donate.stripe.com/cNidRa0r91b39mH5yaawo00)

<img src="docs/screenshot.png" alt="Forma canvas showing a central kitchen delivering sweets and milk to three coffee shop branches" width="900" />

</div>

Forma is an open-source workspace for requirements discovery. Describe an operation out loud or in text, such as "the central kitchen sends 10 kg of sweets to every branch each morning". Forma draws it as you speak: cards for places, people and systems, connections for what moves between them, and the quantities, schedules and rules attached to each. In the **Screens** view it designs the web app the operation needs, page by page, next to the diagram.

Corrections land where they belong. Say "actually, the second branch only gets five kilograms" and the right delivery changes, no clicking around required.

## Features

- 🎙️ **Speak or type.** Real-time speech through Soniox, with the diagram updating while you are still talking.
- 🧠 **Understands follow-ups.** Claude Haiku 5.5 resolves names, ordinals and pronouns against what is already on the canvas.
- 🖥️ **Designs the app too.** Roles, pages, KPI cards, charts, tables, forms and navigation, with a clickable preview.
- 🧾 **Traceable.** Every card and connection links back to the sentence that created it. The requirements brief collects open questions as you go.
- 🌍 **English and Arabic**, including right-to-left layout.
- ✏️ **A real canvas.** Sketching, auto layout, groups, locks, undo and redo, and version history with replay.
- 🔗 **Share and export.** Read-only live links in server mode, plus JSON, a Markdown brief, PNG, SVG and PDF.
- 🔌 **Bring your own model.** Anthropic, OpenAI, Gemini, any OpenAI-compatible server, browser speech or your own WebSocket or HTTP transcription service.
- 🏠 **Runs anywhere.** A static site with browser storage, Docker Compose with PostgreSQL and automatic HTTPS, or Vercel with Supabase.
- 🔑 **Works without keys.** A built-in offline interpreter understands a basic set of English and Arabic phrases, so you can try Forma before adding any API key.

Built with React 19, React Flow, ELK, Fastify, Drizzle, PostgreSQL or PGlite, and Better Auth.

## Quick start

Use Node.js 24 and npm. From the project root run

```sh
npm ci
npm run dev
```

Open http://localhost:3000 or the URL Vite prints. Microphone access requires localhost or HTTPS. The default workspace starts with **Browser** speech and **Local rules** for interpretation. You can also type without granting microphone permission.

## Public demo with browser storage

Run `npm run build` and publish only `dist/` at the root of an HTTPS site. Use `npm start` to preview the build locally. On Vercel use the default Vite build and leave `VITE_FORMA_SERVER` unset. The API returns 404 in this mode. No database, accounts or server keys are needed. Keep all secrets out of the build.

In **Settings**, choose one provider for each task independently.

| Task | Options |
| --- | --- |
| AI interpretation | Local rules, Gemini, OpenAI, Anthropic or OpenAI-compatible |
| Speech recognition | Browser, Gemini, OpenAI, Soniox or HTTP transcription |

Gemini and OpenAI transcribe short WAV clips at pauses. Soniox streams live. When both selections use Gemini or both use OpenAI, leave the speech key blank to reuse the model key. **Save & test STT** uses a silent clip for HTTP services. **Save & test AI** sends a sample statement. Custom HTTPS providers must allow requests from the site through CORS.

- Forma keeps projects, transcripts and up to 100 previous revisions per project in IndexedDB. Provider settings and keys are stored in localStorage in this browser profile. Export project JSON before clearing site data. Exports exclude provider settings and keys. Sharing links require server mode.
- Keys are readable by scripts running on the site. Use a trusted deployment on a dedicated origin, avoid shared devices and use restricted keys. Select **Local rules** and **Browser** and save to remove both keys. Close other tabs that may still have the old keys in memory.
- The browser sends requests directly to selected providers. They receive the relevant audio, vocabulary, statements or project context and may retain data or charge for usage. Browser speech may use a remote speech service. For offline interpretation, type with **Local rules** selected.
- Existing server data stays on its original server. To move a project, export it there and import the JSON into this workspace.

## Try a discovery session

1. Open the Bonze Cafe example and enter “Actually, the second branch receives only five kilograms of sweets.” Check Marina and inspect its delivery.
2. Click **Transcript** to trace statements to cards and connections. Open **Brief** to review the requirements and answer questions.
3. Click the project name to create another project. Describe locations first, then the relationships and data. For a local exercise use “We have three coffee shop branches”, “The central kitchen supplies sweets to every branch”, “Every morning we send 10 kg of sweets and 20 L of milk to each branch” and “The branch manager must confirm receipt before inventory is updated”.
4. Click a card or connection to change its properties. Product quantities belong to the delivery and appear on the recipient card. Lock a card to protect it. Double-click a title to rename and lock it. Use **Connect cards** to drag between ports, **Group cards** to draw a selection, and **Auto layout** to reorganize a graph.
5. Use version history to replay or restore saved states. Up to 100 previous snapshots appear in the history menu. Undo and redo also create new saved states. If a second host tab changed the project first, export local edits before reloading.
6. In server mode, **Share** creates a read-only link for the current project. A new link or revocation invalidates the old token. Viewers stop on their next refresh. Share only with intended recipients. Anyone who can reach the app with the link sees the full diagram including details and rules. Private transcripts, question lists, version history and keys are excluded. A cloud preview link is restricted by the cloud workspace even if someone has a viewer token.
7. **Export** downloads the project with sources as JSON, the editable brief as Markdown or the diagram as a PNG or browser-compatible SVG. For PDF select Print / Save as PDF and choose the browser's PDF destination. SVG exports use HTML foreignObject for the cards and should be viewed in a browser.

## Editing

Use the header language button for English or Arabic. The original transcript stays intact. Press P to draw and V to select. Delete or Backspace removes an inspected card or connection. Ctrl/Cmd Z undoes, Ctrl/Cmd Shift Z or Ctrl Y redoes. Hover, focus or tap a lightbulb to review a contextual question. Choose Add to brief to save it. Field type, required status and rules are optional and included in JSON and the brief. Try “12 employees”, “المريض يطلب موعد من الطبيب” or “Warehouse → Clinic”.

## Optional server mode

Run `npm run dev:server` for a database-backed workspace or use `npm run build:server` and `npm run start:server`. Docker Compose also uses server mode. Without ADMIN_EMAIL, each browser gets a separate guest workspace identified by an HttpOnly cookie. The server uses PGlite in .data unless a database is configured. This mode stores projects, transcripts and encrypted provider keys on the server. Never commit .data or .env.

### Connect server providers

Forma uses Claude Haiku 5.5 (`claude-haiku-5-5`) to interpret statements and Soniox `stt-rt-v6` for real-time speech. Set both keys on the server and every workspace can use them without entering keys in Settings.

```sh
ANTHROPIC_API_KEY=sk-ant-...
SONIOX_API_KEY=...
```

Add them to the Vercel project environment variables, to .env for Compose, or to the environment of `npm run start:server`. Restart or redeploy afterwards. The local fallback handles a limited set of English and Arabic keywords, units, arrows and common delivery phrases when no model is available. Typed input always works.

- Claude runs on the server through the Anthropic API. It receives the diagram and each statement, including live previews while someone speaks. ANTHROPIC_EFFORT sets reasoning effort for final statements and ANTHROPIC_PREVIEW_EFFORT for live previews: `low` (default, fastest), `medium` or `high`.
- Speech streams from the browser directly to Soniox. /api/speech/session mints a temporary key valid for 60 seconds and a single stream, so the long-lived key stays on the server and no server WebSocket is needed. This also works on Vercel. Soniox detects the end of each utterance, and each one becomes a statement. The project vocabulary, card names and aliases are sent as context to improve the spelling of names. Stopping the microphone finalizes the last words before the stream closes. The language hint is optional because Soniox detects the language.
- SERVER_KEYS controls who may use the server keys. `all` (default) includes anonymous preview visitors, `team` limits them to the signed-in private team, `off` disables them. On a public site set `team` or `off` to avoid paying for strangers' usage. Server keys never leave the server. Settings shows "Provided by the server" in their place. The server's Anthropic key runs only the models in SERVER_MODELS (default `claude-haiku-5-5`), so a visitor cannot switch it to a more expensive model.
- A workspace can still choose another provider, model or key in **Settings**. A key entered there takes precedence. Other providers still work: OpenAI (gpt-4.1-mini and gpt-live-transcribe, one key can serve both), OpenAI-compatible servers, Gemini, a custom WebSocket and HTTP transcription. Built-in browser speech depends on the browser, its permissions and its own transcription service. Use **Save & test AI** and **Save & test STT** to validate access. These requests can incur provider charges.
- OpenAI-compatible servers use a base URL ending in /v1. Forma appends /chat/completions. The service must return the requested JSON in choices[0].message.content. Anthropic uses /messages and Gemini uses the generateContent endpoint. Enter the exact model ID your account supports.
- Custom streaming STT needs a full WebSocket address. For HTTP transcription use the full audio endpoint URL. A dedicated STT key is required when it differs from the model configuration. English labels preserve original statements in the transcript.
- Only api.anthropic.com, api.openai.com, generativelanguage.googleapis.com, stt-rt.soniox.com and api.soniox.com are allowed initially. Append additional trusted hostnames, such as a regional Soniox endpoint, as a comma-separated PROVIDER_HOSTS server setting and restart. Use only hosts you control or trust with the selected credentials and project data. Endpoints require HTTPS or WSS.
- Enter credentials only on a trusted instance. AES-256-GCM protects saved keys using a key derived from APP_SECRET. Keep APP_SECRET stable and separate from database backups. In a preview with no APP_SECRET, .data/secret is generated automatically. Without ANTHROPIC_API_KEY, OPENAI_API_KEY can seed the private team's configuration. It is never exposed to anonymous preview sessions.
- Raw microphone audio is processed in memory and never stored by Forma. The speech service receives audio, the reasoning provider receives diagram context and statements, and PostgreSQL stores project snapshots and transcripts. Review provider retention terms and obtain recording consent. Deleting a project deletes its stored snapshots. Set a backup and retention policy for deployment.

## Deploy with server storage

### Vercel with Supabase

Import this folder as a Vite project in Vercel using Node 24 and the default build command. Keep the API directory and vercel.json. Set these server environment variables in Production and redeploy.

| Variable          | Value                                                                                                                                                                                                                                                         |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| VITE_FORMA_SERVER | Set to `true` for build and runtime to enable the database-backed app and API. |
| SUPABASE_DB_URL   | In Supabase open Connect and copy the PostgreSQL **Session pooler** URI for port 5432. Replace the password placeholder with the URL-encoded database password. Add `?sslmode=verify-full` or `&sslmode=verify-full` if the URI already has query parameters. |
| APP_SECRET        | Generate once with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. Keep it private and stable across deployments.                                                                                                            |
| ORIGIN            | Optional on Vercel, which serves the production domain over HTTPS. Set it to the exact public address, such as `https://your-project.vercel.app`, to accept API calls from that address only.                                                                 |
| ANTHROPIC_API_KEY | Anthropic API key for Claude Haiku 5.5. Server-side only.                                                                                                                                                                                                     |
| SONIOX_API_KEY    | Soniox API key for real-time speech. Browsers only receive single-use temporary keys.                                                                                                                                                                         |
| SERVER_KEYS       | `all` (default) lets every visitor use the two keys above. Set `off` on a public site so visitors bring their own keys.                                                                                                                                       |
| SERVER_MODELS     | Optional comma-separated Anthropic models the server key may run. Default `claude-haiku-5-5`. Other models need a key entered in Settings.                                                                                                                    |

If a setting is missing or malformed, `/api/init` answers with a message naming it, for example `Server configuration: Set SUPABASE_DB_URL in the Vercel project settings, then redeploy.`, and the details appear in the function logs. Settings apply to new deployments only, so redeploy after changing them. Leave ADMIN_EMAIL and ADMIN_PASSWORD unset. Do not put server secrets in VITE variables. The Supabase project URL and publishable key alone cannot run server-side SQL. The runtime requires the database URI on Vercel and never falls back to local storage there. Use an account with permission to create the private forma schema and its tables. Do not expose this schema through the Supabase Data API. Keep connections on the session pooler because the database uses a connection-specific search path. Each function instance uses at most two connections.

Visit the deployed site, add a card and refresh. Confirm the edit is present and check the forma.projects and forma.versions tables in Supabase. Open a private window to verify that a new visitor gets their own Bonze Cafe example. A browser cookie controls editing access. Clearing it loses access. Use JSON export/import to move existing local projects. Back up the database and APP_SECRET separately. Set hosting rate limits and storage alerts for a public instance. Each edit stores a snapshot, including sketches and transcripts.

Shared viewers poll for changes every 1.5 seconds. Live Soniox speech works on Vercel because the browser streams audio directly to Soniox. Browser, Gemini, OpenAI clip transcription and custom HTTP transcription also run there. Keys entered in Settings are per guest. Never enter sensitive patient or client data on a public demo. Language and display preferences stay in the browser. For self-hosting with Supabase and Caddy, set DOMAIN instead of ORIGIN in Compose and run `docker compose -f compose.supabase.yaml up --build -d`.

### Docker for a private team

Copy .env.example to .env. Generate separate strong values for APP_SECRET and POSTGRES_PASSWORD using `openssl rand -hex 32`. Set ADMIN_EMAIL, an initial ADMIN_PASSWORD of at least 10 characters, and DOMAIN to your public DNS hostname. Use a URL-safe database password. Point DNS to the host, allow inbound TCP 80 and 443, and run

```sh
docker compose up --build -d
```

Caddy provides HTTPS and WebSocket forwarding. PostgreSQL and the application stay on the internal network. The first startup creates the administrator through Better Auth. Remove ADMIN_PASSWORD from runtime configuration after bootstrap. Sign in and use **Workspace** to issue a one-use host invitation tied to an email address. It expires in seven days. Deliver the link privately. Host projects are private to each host. Only administrators can manage shared providers. For an existing PostgreSQL service without Compose set DATABASE_URL, ORIGIN to the exact HTTPS origin, NODE_ENV=production, and the authentication settings. Shared viewers fetch updates directly from the database through the API.

## Custom speech contract

Select **Custom WebSocket** to use your own adapter. Supply the WSS address and model name. The server connects with a bearer token when a key is provided. It sends a UTF-8 JSON message like this one.

```json
{ "type": "start", "model": "my-stt", "language": "en", "format": "pcm16", "sampleRate": 24000 }
```

Reply with `{"type":"ready"}`. Audio arrives as binary frames of mono signed 16-bit little-endian PCM, 24 kHz. Each frame covers 50 ms. A JSON `{"type":"commit"}` requests the final transcript at a pause or at the turn length limit. Return cumulative text as partial messages and exactly one final per unique utterance ID in speaking order.

```json
{"type":"partial","id":"turn-1","text":"One kitchen"}
{"type":"final","id":"turn-1","text":"One kitchen supplies all branches."}
```

Select **HTTP transcription** to receive multipart POSTs containing file (WAV), model, and an optional language. Respond with `{"text":"One kitchen supplies all branches."}`. HTTP services update the canvas at segment boundaries. For other protocols add a translator in server/provider.ts. A proprietary protocol cannot be inferred from its URL.

## Development and tests

See [CONTRIBUTING.md](CONTRIBUTING.md) for the project layout and pull request checklist.

- `npm run build` checks TypeScript and builds the browser bundle.
- `npm test` runs graph validation, correction, unit, multilingual and simulated provider protocol tests.
- `npm run test:handler` runs the Vercel handler against a temporary local database.
- `npm run test:canvas` exercises bilingual editing, sketching, keyboard actions and suggestions using the same browser environment as `test:browser`.
- `npm run test:team` starts a separate short-lived test server on loopback port 3799, using a temporary local database.
- With the default public build running, `npm run test:device` verifies direct provider requests using simulated replies, key removal and export privacy.
- With a personal preview running, `npm run test:browser` runs the full interaction test with simulated speech events and `npm run test:load` renders a 300-card, 500-edge graph. Set CHROME_BIN for a Chromium path other than /usr/bin/chromium and TEST_URL for another preview address. These tests do not establish paid-model latency, microphone accuracy or frame rate on client devices.

## Contributing

Contributions are welcome, from typo fixes to new speech providers. Read [CONTRIBUTING.md](CONTRIBUTING.md) to get set up, and please follow the [code of conduct](CODE_OF_CONDUCT.md). Report security problems privately as described in [SECURITY.md](SECURITY.md).

## Support Forma

Forma is free and open source. If it saves you time or you'd like to see it grow, you can support its development with a donation.

<a href="https://donate.stripe.com/cNidRa0r91b39mH5yaawo00"><img src="https://img.shields.io/badge/%E2%9D%A4%20Support%20Forma-Donate%20with%20Stripe-ff4f8b?style=for-the-badge" alt="Donate with Stripe" /></a>

Thank you! ❤️

Running your own instance? The **Support** button in the header points to this donation link. Set `VITE_DONATE_URL` at build time to use your own link, or to `off` to hide it.

## License

[MIT](LICENSE)
