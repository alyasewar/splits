# Splits

**Your year in motion, told in cards.** Drop in your Garmin export and Splits turns it into a story: your distance in marathons, your calories in burgers, the hour you love to move, your longest streak, your sleep, and what tends to go with your better runs. Save any card as a 1080×1920 image to share.

Everything happens in your browser tab. There's no account, no server, no upload and no analytics. Fonts are bundled, so the page makes no requests of its own once it has loaded.

![Eight Splits cards: cover, sport mix, time of day, streak, energy, sleep, patterns and summary](docs/cards.jpg)

## Getting your data

- **Everything:** sign in to your Garmin account, go to **Data Management → Export Your Data** and request the export. Garmin emails you a link to a ZIP, which can take a few days. Drop the whole ZIP in.
- **Quicker, activities only:** open **Activities** in Garmin Connect on the web, scroll to load the range you want, and choose **Export CSV**.

Splits opens the ZIP in memory and reads only what it needs:

- activities from `summarizedActivities` JSON;
- nights from `sleepData` JSON;
- steps, resting heart rate, stress and Body Battery from the `UDSFile` daily summaries.

Units are chosen by what makes physical sense. The export stores milliseconds and centimetres, the CSV stores clock times and kilometres or miles. Sleep stored in GMT is moved to local time using the offset between your activities' local and GMT start times.

No export to hand? **See a sample year** uses a made-up athlete, clearly labelled as sample data on every card.

## The cards

| Card | What it shows |
| --- | --- |
| Cover | Sessions, hours and kilometres for the period |
| Time | Total hours, weekly minutes, busiest month |
| Distance | Kilometres as marathons, track laps and a share of the Earth's circumference |
| Your mix | Sports as blob bubbles sized by time |
| When | 24-hour dial of start times, and your time-of-day type |
| Streak | Longest run of active days, with a year of days as a heatmap |
| Energy | Calories as burgers, pizza slices and doughnuts |
| Longest | Your longest session and your quickest run |
| Climb | Elevation gain in Everests |
| Heart | Heartbeats during workouts, average against peak, and the change in resting heart rate |
| Sleep | Average time asleep, bedtime and wake time, the last two weeks of sleep stages |
| Steps | Total steps, monthly average, days over 10k |
| Patterns | Associations in your own data, each with the number of days or runs behind it |
| Next year | Suggestions tied to WHO activity guidelines, adult sleep recommendations or your own calendar |
| Your type | A persona from your top sport and time of day, with traits |
| Summary | Everything on one card |

Cards appear only when there's enough data for them. You can pick any calendar year in the data, or the last twelve months.

**Patterns, not proof.** A pattern is shown only when both sides of the comparison have enough days (at least 6 runs, or 10 days or nights) and the difference is big enough to notice. The wording says what went together, never what caused what. Calories, heart rate and sleep stages are your device's estimates. Nothing here is medical advice.

## Run it

```bash
npm install
npm run dev
```

```bash
npm run build   # type-checks, then builds to dist/
```

## Layout

```text
src/lib/ingest.ts   Reads the ZIP, JSON and CSV formats; picks units
src/lib/wrap.ts     Totals, streaks, patterns, advice and fun comparisons
src/lib/sample.ts   The sample year
src/cards/Cards.tsx The cards
src/App.tsx         Landing, story player, grid, PNG and ZIP export
```

Built with React, TypeScript and Vite. ZIP reading and writing by fflate, card images by html-to-image. Typefaces: Bricolage Grotesque, Instrument Serif and JetBrains Mono, bundled via Fontsource.

Not made by or affiliated with Garmin.
