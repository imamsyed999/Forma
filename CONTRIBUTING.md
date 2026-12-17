# Contributing to Forma

Thanks for helping. Bug reports, fixes, translations, new speech or model providers and documentation are all welcome.

## Get it running

You need Node.js 24 and npm.

```sh
npm ci
npm run dev
```

Open http://localhost:3000. Projects and provider settings stay in this browser by default. Enter personal keys in **Settings** to test direct provider calls. Use `npm run dev:server` for the database, team accounts or sharing links.

> [!WARNING]
> `npm run start:server` loads `.env`. Never put a production `DATABASE_URL` or `SUPABASE_DB_URL` in the `.env` you develop with, or local runs and tests will write to that database.

## Where things live

| Path           | What it holds                                                                                                   |
| -------------- | --------------------------------------------------------------------------------------------------------------- |
| `src/`         | React client: the operations canvas (`Canvas.tsx`), the shell and panels (`main.tsx`), translations (`lang.ts`) |
| `src/screens/` | The Screens view: wireframes, live preview, inspector and the requirements brief                                |
| `shared-code/` | The diagram and app models, validation, and the AI and offline interpreters, used by both client and server     |
| `server/`      | Fastify server, database, provider integrations (`provider.ts`), speech keys (`soniox.ts`)             |
| `api/`         | The Vercel function that wraps the server                                                                       |
| `tests/`       | Vitest unit tests (`*.test.ts`) and Playwright scenario scripts                                                 |

## Before you open a pull request

```sh
npm run build          # type check and bundle
npm test               # unit tests
npm run test:handler   # API handler against a temporary database
```

CI runs the same three commands. If you changed the canvas or panels, also run `npm run test:canvas` or `npm run test:browser` against a local preview. Set `CHROME_BIN` if Chromium is not at `/usr/bin/chromium`.

- Keep pull requests focused on one change and describe what a user will notice.
- Add or update tests for behaviour you change.
- Format with Prettier (`npx prettier --write <files>`). The settings are in `.prettierrc`.
- Every new UI string goes through `t()` and needs an Arabic entry in `src/lang.ts`. Check the layout in both directions with the language button.
- Never commit `.env`, `.data`, API keys or real customer data. Use invented examples like the Bonze Cafe coffee shop.

## Reporting bugs and ideas

Open an issue with steps to reproduce, what you expected and what happened. Include the browser, and the provider in **Settings** if AI or speech is involved. For security problems, follow [SECURITY.md](SECURITY.md) instead of opening a public issue.

## License

By contributing you agree that your contributions are licensed under the [MIT License](LICENSE).
