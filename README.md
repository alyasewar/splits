# Garmin Health Insights Lab

Local-only React + TypeScript + Vite dashboard for exploring Garmin exports. It has no hosting, analytics SDK, Garmin API authentication, remote font, or external chart runtime.

The active visual source of truth is the supplied [Figma file](https://www.figma.com/design/mGIApeOCXQdGZAmrHqMr4K/Untitled?node-id=0-1&t=df9FRouXs4bkuDn2-1), now populated with dense Today, Sleep, and Trends screens. The implementation uses the same dark navigation rail, full-width information sections, and exact pale domain surfaces.

## Run the frontend

```bash
npm install
npm run dev
```

Open the local Vite URL shown in the terminal. The app starts with a clearly labelled synthetic dataset so the interaction design can be explored before importing real data.

## Run the local import server

Build and serve the app with the Python helper when ZIP imports or durable normalized files are needed:

```bash
npm run build
python3 local_server.py
```

Open `http://127.0.0.1:4173`. The helper accepts CSV, JSON, and ZIP uploads at `/api/import`, writes `data/normalized.json` and `data/data-quality.json`, and preserves source file, source row, timestamp, and missingness metadata. All processing stays on the machine.

## Data and insights

The browser parser accepts common Garmin-style fields such as `Activity Type`, `Date`, `Distance`, `Duration`, `Calories`, `Avg HR`, `Elevation Gain`, `Training Load`, `HRV`, `Sleep Score`, `Body Battery`, and `Stress`. JSON arrays and objects containing `activities`, `activityList`, `records`, `data`, or `sleep` are supported.

The dashboard uses personal rolling summaries and explicit coverage/sample labels. Insights say “associated with” rather than implying causation; they are informational and non-diagnostic. Import from Garmin Connect / Connectivity for account history. MTP is for browsing files over USB, not for retrieving a complete Garmin Connect history.

## Product surface

- Today: calm daily read, rings, sparklines, evidence, and source timeline.
- Sleep: sleep score/duration trends, stages, and personal-baseline context.
- Trends: HRV, resting HR, load, relationships, and signal cards.
- Lab: date/domain/metric/smoothing/baseline/compare controls, saved views, export JSON, point-to-source records, and a prediction experiment placeholder that stays informational until coverage is sufficient.
