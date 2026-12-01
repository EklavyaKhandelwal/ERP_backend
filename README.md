# AAVIL ERP API

Fastify API backed by Supabase PostgreSQL. Requires Node.js 22.12 or newer and pnpm through Corepack.

## Render deployment

Create a Render Web Service from this repository with:

- Build command: `corepack pnpm install --frozen-lockfile --prod=false && corepack pnpm build`
- Start command: `corepack pnpm start`
- Health check path: `/api/health`

Set `DATABASE_URL` to the Supabase PostgreSQL connection string and `NODE_ENV=production`. Configure `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=587`, `SMTP_USER` (a dedicated Gmail or Google Workspace account), `SMTP_PASS` (its App Password), `SMTP_FROM_EMAIL` (the account or an authorized Send As alias), and `APP_BASE_URL` (the deployed frontend public URL, never localhost). Leave all three SMTP credential values empty to disable email, or set them together. For Gmail, use an App Password with 2-Step Verification, not the normal account password. Keep credentials in Render environment settings; do not commit them. SMTP acceptance does not confirm inbox delivery.

Apply database changes using `corepack pnpm db:migrate` after setting `DATABASE_URL`.
