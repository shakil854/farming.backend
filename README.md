# Farming Backend

Node.js + Express + MySQL (`mysql2`) REST API in JavaScript.

## Structure

- `src/config/` — Environment validation (`env.js`) and MySQL pool (`db.js`)
- `src/controllers/` — Route handlers
- `src/middlewares/` — Error and 404 handlers
- `src/routes/` — Express routers (`/api/v1`)
- `src/utils/` — `ApiError` and `ApiResponse` helpers
- `tests/` — Vitest + Supertest integration tests
- `AGENTS.md` — Workspace rules

## Getting Started

```bash
npm install
npm run dev
```

Configure MySQL credentials in `.env` (see `.env.example`).

## Scripts

- `npm run dev` — Start server with `node --watch`
- `npm start` — Start production server
- `npm test` — Run tests
