# BEN AI — Verified Whop Affiliate Opportunity Scanner

BEN AI scans the public Whop product marketplace and only labels a product as an affiliate opportunity when Whop returns:
- `global_affiliate_status: "enabled"`
- `global_affiliate_percentage > 0`
- a visible product with a paid initial or renewal price.

The ranking is a transparent heuristic, not an earnings forecast. It estimates the commission from the published rate and displayed price; actual attribution, payout eligibility, timing, refunds, and program terms are controlled by Whop and the seller.

## Security
- `BEN_AI_ADMIN_TOKEN`: required as `Authorization: Bearer <token>` for the dashboard and private read endpoints.
- `CRON_SECRET`: Vercel Cron authorization for the scheduled scanner.
- `WHOP_COMPANY_API_KEY`: server-only Whop API key. Never expose it to browser code.
- The public dashboard stores the admin token only in that browser's local storage. Clear it with the Exit button on shared devices.

## Endpoints
- `/`: private BEN AI dashboard; enter the admin token to run a scan.
- `/api/agent`: authenticated affiliate opportunity scan; Vercel Cron uses `CRON_SECRET`.
- `/api/whop-products`: authenticated product inventory inspection.
- `/api/whop-test`: authenticated read-only connectivity check.
- `/api/whop-company-diagnostic`: authenticated diagnostic for this Whop company.
- `/api/whop-company-plans`: public product checkout-plan summary.

## Schedule
Vercel Cron runs `/api/agent` daily at 09:00 UTC. It sends the `CRON_SECRET` bearer token automatically when that environment variable is configured.

## Important
The Whop Products API must return the affiliate fields for a product to qualify. If the connected key/API version does not expose them, BEN AI reports that no verified opportunities are available instead of guessing. It does not buy products, create affiliate links, publish content, or spend money automatically.
