# Vinit Workforce web

React + TypeScript + Vite frontend for the Vinit Workforce Java backend. It holds no data of its own: every screen calls the backend API and needs a sign-in.

## Run

```
npm install
npm run dev
```

Open http://localhost:5174. The backend allows this address by default.

## Which server

`VITE_API_BASE_URL` picks the backend. Copy `.env.example` to `.env` and change it.

| Value | Server |
|---|---|
| `https://api.workforce.vinitmobile.in/api` (default) | Production |
| `https://api.vinitmobile.com/api` | Sydney |
| `http://localhost:8091/api` | A backend running on this PC |

## Publish

`npm run build` writes the site to `dist/`. Host it as a static site that sends every path to `index.html`, then add the site's address to `CORS_ALLOWED_ORIGINS` in the backend's `app.env` and restart the backend.

## Layout

| Folder | What is in it |
|---|---|
| `src/api` | The HTTP client and one file of typed calls per module |
| `src/types` | Request and response types |
| `src/auth` | Sign-in, session, password change |
| `src/pages` | The screens, by menu group |
| `src/ui` | Shared table, form and loading pieces |
| `src/screens.ts` | The menu and the permission each screen needs |
