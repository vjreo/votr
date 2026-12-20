# VOTR

Nonpartisan ballot guide for Mecklenburg County, North Carolina — 2026 General Election (Tuesday, November 3).

**Live app:** [https://vjreo.github.io/votr/](https://vjreo.github.io/votr/)

VOTR helps you see what is on your ballot. We show candidate positions from their own words. We never tell you who to vote for.

## Current product

The 2026 general election was November 3. **The static web app is still the product**: a record of the Mecklenburg ballot. It does not show results or say how to vote.

- **Web** (`web/`): Vite + React. Deploys to GitHub Pages. Bundles Mecklenburg 2026 races, office explainers, maps, and address points. No backend. Address and GPS lookup stay on the device.
- The earlier Express API and Expo app were removed in December 2026. They are in git history before this change if anyone needs them.

Mecklenburg is the proving ground. The long-term goal is every U.S. election. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Unbiased rules

- No endorsements.
- Neutral tone. Positions in the candidate's own words when we have them.
- Primary sources, with links.
- If sources disagree, show both.
- You decide.

## Run the web app

Requires Node.js 18+.

```bash
cd web
npm ci
npm run dev
```

Open [http://localhost:5173/votr/](http://localhost:5173/votr/) (the app is served under `/votr/`, the same path as GitHub Pages).

```bash
npm run typecheck
npm test
npm run build
npm run preview   # production build at http://localhost:4173/votr/
```

Nothing is sent to a server. Typed addresses, GPS, and your picks stay in this browser (`localStorage` key `votr_data`). Settings → Clear my picks removes them.

## How lookup works

1. Type a street address and ZIP, tap the location icon for GPS, or pick your area by hand.
2. The app lazy-loads the matching ZIP’s address list and district GeoJSON from this origin.
3. Point-in-polygon matching runs in the browser.
4. Confirm with [NCSBE Voter Search](https://vt.ncsbe.gov/reglkup/) for the official sample ballot.

## Project layout

```
votr/
├── web/                 # Live product (GitHub Pages)
│   ├── src/             # React UI, on-device lookup
│   └── public/          # District GeoJSON + ZIP-split address packs
├── docs/
│   ├── ARCHITECTURE.md
│   ├── DEPLOYMENT.md
│   ├── ROADMAP.md
│   └── SECURITY.md
└── .cursor/agents/      # Product, business, engineering, UX, bug, and Friday release
```

## Agents

Product, business, and engineering prepare one scale increment. The UX agent and the bug agent add their pull requests. Friday merges that set once and publishes. See [AGENTS.md](AGENTS.md).

## Deploy

Partners can embed a small VOTR card on their own sites: see [docs/EMBED.md](docs/EMBED.md).

Pushes to `main` that touch `web/**` run `.github/workflows/deploy-web.yml` and publish to GitHub Pages.

The site works offline after the first visit (service worker in `web/public/sw.js`, production builds only). Cookieless page counts are off until a GoatCounter site code is saved as the repository variable `VITE_GOATCOUNTER_CODE` (Settings → Secrets and variables → Actions → Variables).

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [docs/SECURITY.md](docs/SECURITY.md).
