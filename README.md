# Splits

**Read your Garmin data one day at a time.** Drop in your Garmin export and every day becomes a 24-hour watch face: when you slept, when you trained, your steps and your heart, all next to what's usual for you. Step back to see the whole year on one page, or press Share to turn a day or a year into an image.

Everything happens in your browser tab. There's no account, no server, no upload and no analytics. Fonts are bundled, so the page makes no requests of its own once it has loaded.

![One day: a 24-hour dial with sleep and sessions on the rim, a sentence about the day, and six smaller faces](docs/day.jpg)

![The Year page: a sentence summing up the year, then a day-by-day chart of sessions, sleep and resting heart rate](docs/year.jpg)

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

## The Day page

- **The big dial** is 24 hours with midnight at the top. Sleep and sessions sit where they happened. Inside, three rings compare your movement, steps and sleep with your usual day.
- **Six small faces:** sleep stages, resting heart rate on your own yearly range, steps, the week as seven petals, Body Battery and stress. A white mark shows your usual.
- **Eight weeks of pills**, then the last seven days next to the four weeks before.

"Your usual" is the median of the sixty days before, never a goal. It appears once there are at least seven days to compare with. The left and right arrow keys move between days.

## The Year page

- **Day by day.** Time moving, hours asleep and resting heart rate share one time axis. Move along it, or use the arrow keys, to read any day in full.
- **Is it changing?** Pace, distance, duration or heart rate for every session, comparing the typical first third of the period with the last third.
- **When you move.** Sessions by weekday and hour.
- **The days to remember.** Longest, farthest, quickest, biggest week. Pick one to open that day.
- **Every session.** A sortable log. Choosing a sport filters the timeline, the trend, the hours and the log together.

## Share

The Share button offers the open day as an image, plus the cards below for the chosen period. They're 1080×1920, drawn on your device. Save one, save them all as a ZIP, or send one straight from your phone.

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
npm test        # import formats, units and the Year page's numbers
npm run build   # type-checks, then builds to dist/
```

## Layout

```text
src/lib/ingest.ts   Reads the ZIP, JSON and CSV formats; picks units
src/lib/wrap.ts     Totals, streaks, patterns, advice and fun comparisons
src/lib/year.ts     Day rows, trends and the weekday-hour grid
src/lib/sample.ts   The sample year
src/lib/day.ts      What's usual for you, weeks and streaks
src/day/            The Day page and its dials
src/share/          The Share window and image export
src/cards/Cards.tsx The cards
src/year/Year.tsx   The Year page
src/App.tsx         Landing page and the two views
```

Built with React, TypeScript and Vite. ZIP reading and writing by fflate, card images by html-to-image. Typefaces: Bricolage Grotesque, Instrument Serif and JetBrains Mono, bundled via Fontsource.

Not made by or affiliated with Garmin.
