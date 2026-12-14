# Origentis registry 3.0

The existing frontend remains on GitHub Pages. Cloudflare Workers + D1 (EU) registry: immutable insert, no public listing, no original text/PDF bytes. Browser sends consented metadata and SHA-256 of exact downloaded bytes. DELETE requires a 256-bit capability and removes active metadata, leaving a revoked ID. CORS allowlist, native rate limits (60/min read, 5/min write per Cloudflare location/IP), 500 registrations/day globally, 8 KiB body limit. Rate limits do not guarantee prevention of distributed abuse. Public registration is client-submitted, not independent analysis or trusted issuance. A future trusted issuer must perform server-side analysis/PDF generation or authenticate an issuer; it must never trust browser claims.

## Redeploy
1. Create a D1 database (EU if available); execute server/schema.sql in D1 console.
2. Create Worker from server/registry.mjs as an ES module. Bind DB (D1), ALLOWED_ORIGINS (text, comma-separated HTTPS origins), RATE and WRITE_RATE (native rate-limit bindings, distinct numeric namespace IDs, 60 and 5 requests/60s). See https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/ .
3. Enable workers.dev or custom API domain; update registry-config.js to its HTTPS URL. Add custom frontend origin to ALLOWED_ORIGINS when migrating domains. Do not put credentials in the client. Verify account free-plan status in Billing; no paid-plan upgrade is required for ordinary free-tier use. Disable Worker if billing is not acceptable. Billing read scope was unavailable during deployment.
4. Check GET /health and run tests/registry-contract.mjs against the live API. Test original and modified PDF in verify.html. Test IDs are revoked, not public reports.
5. Do not register sensitive filenames; users must consent. Set support/contact details and retention policy before institutional deployment. Review rate limits, D1 quota, backups and account access.

Browser history is session-only. Registry records persist but original PDF is not stored; retain the exact file and deletion key. Earlier local QR summaries are not retroactively registered. Expanded HTML report can be printed to PDF; contains local excerpts. The style index is not calibrated as AI probability. Crossref DOI metadata lookup is separate from matching. OpenAlex, CORE and Semantic Scholar not yet integrated.
