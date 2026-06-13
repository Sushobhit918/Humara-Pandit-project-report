# Humara Pandit

Enterprise React astrology CRM with lead management, client profiles, consultation workflows, AI-assisted readings, and a local training studio.

## Run the fast old frontend

```powershell
$env:GEMINI_API_KEY="your_rotated_gemini_api_key"
npm.cmd install
npm.cmd run dev
```

Open `http://localhost:4173`.

The default server uses the original static frontend from `public/` for lower latency.

## Run the React version

```powershell
npm.cmd run react:dev
```

Open `http://localhost:5173`.

## Production build

```powershell
npm.cmd run build
npm.cmd start
```

Open `http://localhost:4173`.

## AI behavior

The backend calls Gemini through the official `generateContent` REST endpoint when `GEMINI_API_KEY` is present. The Training Studio stores your house style, remedies, pricing rules, and reading guidelines locally in `data/training.json`, then injects that knowledge into every AI consultation prompt. If no API key is configured, the app returns a local structured fallback so the CRM remains usable.
