# Project Notes

## Tech Stack

- Frontend: static HTML, CSS, and vanilla JavaScript served from `public/`
- Backend: Node.js HTTP server using built-in modules only
- Data storage: JSON files in `data/` with in-memory caching while the server runs
- AI provider: Google Gemini `generateContent` REST API
- Optional React/Vite version: source remains in `src/`, but the default low-latency app uses `public/`

## Architecture

- `server.js` serves static assets and exposes API routes under `/api`.
- CRM data is initialized from `data/seed.json` and persisted to `data/store.json`.
- AI training knowledge is stored in `data/training.json`.
- The browser UI calls backend APIs for bootstrap data, client creation, consultation booking, training entries, and AI guidance.
- Gemini keys are read from `.env` first, then `.env.example` as a fallback.

## Assumptions

- The app is intended for local/demo use, not multi-user production deployment.
- JSON file persistence is acceptable for the current project scope.
- Astrology guidance is presented as supportive spiritual guidance, not guaranteed outcomes.
- Gemini may be unavailable because of network restrictions, quota limits, or invalid/rotated keys, so local fallback responses are retained.

## Future Improvements

- Move data storage to PostgreSQL or MongoDB.
- Add authentication, roles, and audit logs.
- Add secure server-side secret management and remove real keys from `.env.example`.
- Add automated tests for API routes and UI flows.
- Add report generation for Kundli summaries, consultation notes, and follow-up plans.
- Add deployment configuration for a cloud host.
