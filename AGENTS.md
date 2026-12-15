# Mananasi Fibre App

Vite + React frontend (Vercel) with a Node/Express API under `server/` (Railway + Postgres).

## Working style

Prefer GitHub branches and PRs over editing only a local Documents copy. Production frontend: `mananasi-app.vercel.app`.

## Cursor Cloud specific instructions

- Install: `npm install` at repo root and `npm install --prefix server`.
- Dev: `npm run dev` (client + API via concurrently). Frontend expects API via Vite proxy or `VITE_API_URL`.
- Do not commit secrets. Use Cloud Agent secrets / dashboard env for `DATABASE_URL`, `CORS_ORIGIN`, `VITE_API_URL`, etc.
- Frontend-only UI changes can be verified with `npm run build`. Full attendance/payroll behavior often needs the live or Railway API.
