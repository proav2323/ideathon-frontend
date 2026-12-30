# CropCycle AI – Frontend

React + Vite frontend for CropCycle AI, built to match the supplied UI designs and connected to the live backend at `https://ideathon-backend-7gbf.onrender.com`.

## Run

```bash
npm install
npm run dev        # http://127.0.0.1:5173
npm run build      # production build in dist/
npm run preview    # http://127.0.0.1:4173
```

## Environment (`.env`)

Copy `.env.example` to `.env` and fill the Firebase values. The Firebase config must belong to the same Firebase project as the backend.

| Variable | Meaning |
| --- | --- |
| `VITE_API_URL` | Backend base URL. Leave empty in dev and preview: the app calls `/api-proxy` and Vite forwards it to `https://ideathon-backend-7gbf.onrender.com` (no CORS needed). Set it only if the build runs behind your own proxy on the backend origin. |
| `VITE_FIREBASE_API_KEY` | Firebase web app API key. |
| `VITE_FIREBASE_AUTH_DOMAIN` | Firebase auth domain. |
| `VITE_FIREBASE_PROJECT_ID` | Firebase project id. |
| `VITE_FIREBASE_STORAGE_BUCKET` | Firebase storage bucket. |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | Firebase sender id. |
| `VITE_FIREBASE_APP_ID` | Firebase app id. |

Firebase console steps: create a Web app, enable **Authentication → Sign-in method → Phone**, and add your host (for example `localhost` / your deployed domain) to **Authentication → Settings → Authorized domains**. Phone login stays disabled with a clear note until the keys are present.

**CORS:** the backend rejects cross-origin browser calls from any other origin (`Disallowed CORS origin`), so the browser must never call it directly. `npm run dev` and `npm run preview` use the Vite proxy at `/api-proxy`. For a public deployment, either forward `/api-proxy/*` to the backend in your host config (for example Vercel rewrites or Netlify redirects) and keep `VITE_API_URL` empty, or ask the backend owner to allow your frontend origin and set `VITE_API_URL=https://ideathon-backend-7gbf.onrender.com`.

## Phone auth flow

1. `/login` – user enters a 10-digit mobile number. Firebase sends the OTP (invisible reCAPTCHA).
2. User enters the 6-digit OTP. Firebase verifies it and gives an ID token.
3. The ID token is sent to `POST /users/verify` (body `{ "token": "<id token>" }`). The backend checks it and returns the phone number.
4. The token is also sent to `GET /users/me` with `Authorization: Bearer <token>`. If the user exists, the backend returns the profile and the app opens the role home: farmer → `/farmer`, buyer → `/buyer`, officer → `/officer`.
5. If the user is new, `/register` collects name, preferred language and village. New accounts are always Farmer accounts. The app calls `POST /users/signUp` with the token, then opens the role home.

On every page load, Firebase Auth gives a fresh ID token. The app sends it to `POST /users/verify` to get the phone number, then to `GET /users/me` to get the user profile.

The app does not save the phone number, the user id or the Firebase token in `localStorage`. They are held in memory only. Only the language choice is saved in `localStorage` (`cc_lang`). Firebase keeps the sign-in session itself.

## Pages

| Route | Page |
| --- | --- |
| `/` | Home – hero, weather card, latest/sample scan, buyer rates, outbreak preview, 5-day spore forecast, irrigation planner, audio advisories |
| `/login`, `/register` | Firebase phone login and profile creation |
| `/scan`, `/scan/:id` | AI diagnosis upload, result, treatment steps, residue fate, PDF print, residue routing |
| `/market` | Residue market: sell residue to buyers, contaminated-lot blocking, list residue, schedule pickup; `?mode=buy` shows the buyer marketplace |
| `/outbreak-map` | Public outbreak map and advisories |
| `/officer` | Officer HQ: telemetry, outlet map, clusters, broadcast advisory, alerts, supply chain, directory |
| `/farmer` | Farmer hub: Scan, My Residue, Offers (buyer matches), Alerts |
| `/buyer` | Buyer portal: Marketplace, My Offers, Profile |

UI text is available in English, Hindi, Punjabi and Dogri (Dogri in Devanagari). Scanned diagnosis content comes from the backend in all four languages.

## Backend endpoints used

- Auth: `POST /users/verify`, `POST /users/signUp`, `GET /users/me`, `PATCH /users/me`
- Farms: `POST /farms/add`, `GET /farms/`, `GET /farms/all`
- Diagnosis: `POST /diagnosis/upload` (multipart `file`, `crop_type`, `latitude`, `longitude`, `village`, `language`, `farm_id`), `GET /diagnosis`, `GET /diagnosis/{id}`
- Residues: `POST /residues/create`, `GET /residues`, `GET /residues/{id}`, `GET /residues/{id}/matches`, `POST /residues/{id}/request`
- Buyers: `GET /buyers`, `GET /buyers/nearby`, `POST /buyers/create`, `GET /buyers/{id}/requests`, `PATCH /buyers/requests/{match_id}`
- Officer: `GET /officer/stats`, `GET /officer/clusters`, `GET /officer/outbreaks`, `POST /officer/advisories`, `GET /advisories`
- Weather: `GET /weather`, `GET /weather/predictions`, `GET /weather/todayPrediction`

The irrigation planner is a small local rule that uses the live 7-day weather forecast; the backend has no irrigation endpoint.

## Notes

- No AI or database code lives in the frontend. All crop detection, residue rules, matching and advisories come from the backend.
- The officer map is drawn with local SVG so it works offline and needs no map tiles.
- PWA: `public/manifest.webmanifest` and `public/sw.js`. The service worker is registered only in a production build.
- Audio uses the browser Speech Synthesis API. PDF reports use the browser print dialog with a print-only report layout.
