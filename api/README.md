# ClubHub Demo • Cloudflare D1

Run in this folder with Wrangler 4 and Node 22+.

1. Run `npx wrangler@4 login` and `npx wrangler@4 d1 create clubhub-demo`. Replace the placeholder database_id in wrangler.toml with the returned UUID.
2. Run `npx wrangler@4 d1 execute clubhub-demo --remote --file schema.sql`.
3. Run `npx wrangler@4 deploy`, then `npx wrangler@4 secret put ADMIN_KEY`. Enter an independent random 32-byte hex key via the prompt. Keep it in a password manager. Never commit it. Until set, private reads and writes are disabled.
4. Verify GET /catalog on the deployed Worker returns JSON and /state returns 401 without the key. Set url in ../database.js to the HTTPS Worker origin without a trailing slash. Increment database.js's query version in ../index.html and commit.
5. Use ?panel=admin with the existing demo password, then the Worker key. The first save creates a shared snapshot from fictional fixtures. Browser-local data is never uploaded. Refresh other tabs to see changes. Reset affects everyone. After a conflict reload before editing.

The API keeps one versioned JSON snapshot with atomic revision checks. Only fictional students a, b, c are supported. Their club choices are public. Use demo data only. Never enter real student information. To switch back to browser-only storage clear url and bump its query version. This leaves D1 intact.

For local tests use a separate api/.dev.vars with ADMIN_KEY, run the SQL command with --local instead of --remote and start wrangler dev --local. The browser origin allowed by the Worker is https://minecaineyt.github.io.
