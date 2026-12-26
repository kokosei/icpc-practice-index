# ICPC Practice Index

QOJ ICPC contest index, private personal practice tracker. The ICPC category snapshot from 2026-12-26 contains 894 distinct contests and 9,874 contest/problem entries. The source is the publicly accessible QOJ category index. Duplicate problems across contests may appear in multiple rows. No rating display.

## Deploy on Cloudflare Workers

1. In Cloudflare Workers & Pages, create a Worker by importing this repository. Worker name: `icpc-practice-index`. Root: repository root. Production branch: `main`. Build command may be left blank, deploy command: `npm run deploy`.
2. Wrangler v4.45+ provisions the D1 binding `DB` from `wrangler.jsonc`. If provisioning needs manual approval, create the database and bind it under the Worker's Bindings tab. The application initializes its table on first API access.
3. Enable Cloudflare Zero Trust/Access. Enable Access on the entire Worker (not just previews) and configure an Allow policy for **only your own email address**. Do not enable Everyone or other permissive policies. The Worker is deliberately fail-closed: even the UI requires a verified Cloudflare Access context. It does not rely on spoofable email headers. Assets are served directly by the Worker so Access identity is available. The repository does not contain your email, credentials, or AC history.
4. Navigate to the Worker URL, sign in through Access. In the dashboard, choose QOJ sync, install the bookmarklet in your browser, then run it while signed into QOJ on an ICPC category page. Return to the dashboard and paste or retrieve the copied JSON, then synchronize. Initial whole-tree scans take several minutes; subsequent synchronization can target smaller categories. No QOJ password, cookies, or login token are transferred. Only the visible contest/problem status, QOJ username and scanned labels are copied.
5. AC history is stored per Cloudflare Access email in D1. Other signed-in devices see the same data. Problem status cannot be toggled manually. A scan adds positive ACs and never clears prior ACs on a partial scan. The data is imported from the authenticated QOJ browser, not independently attested by a QOJ API. The importer depends on QOJ category page markup.

## Development

`npm test` runs Node 22.13+ tests for authentication, storage isolation, merge, origins and invalid data. `npm run build` embeds the static assets into the Worker. `npm run deploy` builds and deploys using Wrangler. See https://developers.cloudflare.com/workers/configuration/cloudflare-access/ and https://developers.cloudflare.com/d1/get-started/.

The catalogue is static; update via `python collect.py` (lxml required) and commit the refreshed public/catalog.json. Update the snapshot date when collecting new data.
