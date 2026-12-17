# Security policy

## Reporting a vulnerability

Please report security problems privately. Do not open a public issue.

Use GitHub's private reporting: open the repository's **Security** tab and choose **Report a vulnerability**. Include the steps to reproduce, the affected version or commit, and the impact you expect. You will get a reply as soon as possible, and a fix will be released before the details are made public.

Examples of what to report:

- A way to read or edit another workspace's projects, transcripts or keys
- Server API keys (`ANTHROPIC_API_KEY`, `SONIOX_API_KEY`, `OPENAI_API_KEY`) reaching a browser or being usable beyond `SERVER_KEYS` and `SERVER_MODELS`
- Requests to provider hosts outside the allow-list or `PROVIDER_HOSTS`
- Bypassing share-link revocation or reaching private data through a viewer link

## Supported versions

Fixes go to the latest commit on `main`. Self-hosted instances should update to it.

## Running a public instance

- Set `SERVER_KEYS=team` or `off` so strangers cannot spend your provider credits.
- Keep `APP_SECRET` stable, private and separate from database backups. It encrypts saved provider keys.
- Set `ORIGIN` to your exact HTTPS address and add rate limits at your host.
- Never enter sensitive personal, patient or client data on a public demo.
