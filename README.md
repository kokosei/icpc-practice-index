# ICPC Practice Index

QOJ ICPC contest index, private personal practice tracker. The ICPC category snapshot from 2026-12-26 contains 894 distinct contests and 9,874 contest/problem entries. The source is the publicly accessible QOJ category index. Duplicate problems across contests may appear in multiple rows. No rating display.

## Deploy on Cloudflare Workers

1. For a new account, create a D1 database and replace the database ID in `wrangler.jsonc`. Keep the binding name `DB`. The Worker initializes the table on first API access.
2. Run `npm ci`, `npm run deploy`, then `npx wrangler secret put OWNER_EMAIL` and enter the single permitted email. Without this secret, requests are denied.
3. Set up Zero Trust. In Workers & Pages select the Worker, then **Access → Protect this Worker behind Access → All traffic**. Allow only the same email. All routes require a matching verified Access identity, including static assets. Preview URLs are disabled.
4. Navigate to the Worker URL, sign in through Access. In the dashboard, choose QOJ sync, install the bookmarklet in your browser, then run it while signed into QOJ on an ICPC category page. Return to the dashboard and paste or retrieve the copied JSON, then synchronize. Initial whole-tree scans take several minutes; subsequent synchronization can target smaller categories. No QOJ password, cookies, or login token are transferred. Only the visible contest/problem status, QOJ username and scanned labels are copied.
5. AC history is stored per Cloudflare Access email in D1. Other signed-in devices see the same data. Problem status cannot be toggled manually. A scan adds positive ACs and never clears prior ACs on a partial scan. The data is imported from the authenticated QOJ browser, not independently attested by a QOJ API. The importer depends on QOJ category page markup.

## Development

`npm test` runs Node 22.13+ tests for authentication, storage isolation, merge, origins and invalid data. `npm run build` embeds the static assets into the Worker. `npm run deploy` builds and deploys using Wrangler. See https://developers.cloudflare.com/workers/configuration/cloudflare-access/ and https://developers.cloudflare.com/d1/get-started/.

The catalogue is static; update via `python collect.py` (lxml required) and commit the refreshed public/catalog.json. Update the snapshot date when collecting new data.
