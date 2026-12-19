# Splits

**Read your Garmin data one day at a time.** Drop in your Garmin export and every day becomes a 24-hour watch face: when you slept, when you trained, your steps and your heart, all next to what's usual for you. Step back to see the whole year on one page, or press Share to turn a day or a year into an image.

Everything happens in your browser tab. There's no account, no server, no upload and no analytics. Fonts are bundled, so the page makes no requests of its own once it has loaded.

![One day: a 24-hour dial with sleep and sessions on the rim, a sentence about the day, and six smaller faces](docs/day.jpg)

![The Year page: a sentence summing up the year, then a day-by-day chart of sessions, sleep and resting heart rate](docs/year.jpg)

![Share images: hours, marathons, pizza slices, time of day, heartbeats and more, on grainy gradients, watercolour paper and riso print](docs/cards.jpg)

## Getting your data

- **Everything:** sign in to your Garmin account, go to **Data Management → Export Your Data** and request the export. Garmin emails you a link to a ZIP, which can take a few days. Drop the whole ZIP in.
- **Quicker, activities only:** open **Activities** in Garmin Connect on the web, scroll to load the range you want, and choose **Export CSV**.

Splits opens the ZIP in memory and reads only what it needs:

- activities from `summarizedActivities` JSON;
- nights from `sleepData` JSON;
- steps, resting heart rate, stress and Body Battery from the `UDSFile` daily summaries.

Units are chosen by what makes physical sense. The export stores milliseconds and centimetres, the CSV stores clock times and kilometres or miles. Sleep stored in GMT is moved to local time using the offset between your activities' local and GMT start times.

No export to hand? **See a sample year** uses a made-up athlete, clearly labelled as sample data on every image.

## The Day page

- **The big dial** is 24 hours with midnight at the top. Sleep and sessions sit where they happened. Inside, three rings compare your movement, steps and sleep with your usual day.
- **What to do with today.** Sleep, resting heart rate, Body Battery and the past week's training are each checked against your usual. If nothing is off it's a day to push; one thing off, keep it comfortable; two or more, go easy. It always shows which ones.
- **Six small faces:** sleep stages, resting heart rate on your own yearly range, steps, the week as seven petals, Body Battery and stress. A white mark shows your usual.
- **Eight weeks of discs**, sized by time and coloured by sport, with each week's total. Then the last seven days next to the four weeks before.

"Your usual" is the median of the sixty days before, never a goal. It appears once there are at least seven days to compare with. The left and right arrow keys move between days.

## The Year page

- **What your own days suggest.** Up to six findings, such as how much longer you sleep when you're in bed by a certain time. Each has the two numbers it rests on, how many days are behind it, and one thing to try.
- **Day by day.** Time moving, hours asleep and resting heart rate share one time axis. Move along it, or use the arrow keys, to read any day in full.
- **Is it changing?** Pace, distance, duration or heart rate for every session, comparing the typical first third of the period with the last third.
- **When you move.** A 24-hour dial with a ring for each weekday.
- **The days to remember.** Longest, farthest, quickest, biggest week. Pick one to open that day.
- **Every session.** A sortable log. Choosing a sport filters the timeline, the trend, the dial and the log together.

A finding appears only when both sides have enough days and the difference is big enough to notice. Findings compare your days with each other, so they show what went together, not what caused what. The 150 minutes and two strength sessions a week are World Health Organization guidelines. Calories, heart rate and sleep stages are your device's estimates. Nothing here is medical advice.

## Share

Sixteen pictures, from a single day to the whole period: hours, time of day, weekdays, sports, streak, heartbeats, sleep, steps, a landscape of your months, your longest session, your top insight and a summary. Three of them count your year in things:

| Your total | Counted in |
| --- | --- |
| Distance | marathons, laps of a running track, or trips from Dubai to Abu Dhabi |
| Energy | pizza slices, burgers, doughnuts, bananas or bubble teas |
| Climbing | Burj Khalifas, Everests or Eiffel Towers |

Each picture can be changed:

- **Colour and paper:** eleven styles. Grainy gradients, flowing colour, watercolour on paper, and two-ink riso print with halftone dots. One small WebGL shader draws them all, and **New texture** gives you another.
- **Shape:** full, rounded, arch or dip.
- **Size:** story 1080×1920, portrait 1080×1350, square 1080×1080, wide 1920×1080.
- **Your photo** can go behind the numbers. It stays on your device.

Save one, save them all as a ZIP, or send one straight from your phone. Pictures appear only when there's enough data for them.

## Run it

```bash
npm install
npm run dev
```

```bash
npm test        # import formats, units, insights and image text
npm run build   # type-checks, then builds to dist/
```

## Layout

```text
src/lib/ingest.ts     Reads the ZIP, JSON and CSV formats; picks units
src/lib/wrap.ts       Totals, streaks and patterns
src/lib/year.ts       Day rows, trends and the weekday-hour grid
src/lib/day.ts        What's usual for you, weeks and streaks
src/lib/insight.ts    Today's advice and the year's findings
src/lib/sample.ts     The sample year
src/day/              The Day page and its dials
src/year/             The Year page
src/share/shader.ts   Colour schemes and the background shader
src/share/posters.ts  Every picture and its layout
src/share/            The Share window
src/App.tsx           Landing page and the two views
```

Built with React, TypeScript and Vite. ZIP reading and writing by fflate. Typefaces: Archivo and League Gothic, bundled via Fontsource.

Not made by or affiliated with Garmin.
