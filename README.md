# Splits

**Read your Garmin data one day at a time.** Drop in your Garmin export and every day becomes a 24-hour watch face: when you slept, when you trained, your steps and your heart, all next to what's usual for you. Step back to see the whole year on one page, or press Share to turn a day or a year into an image.

Everything happens in your browser tab. There's no account, no server, no upload and no analytics. Fonts are bundled, so the page makes no requests of its own once it has loaded.

![One day: a 24-hour dial with sleep and sessions on the rim, a sentence about the day, and six smaller faces](docs/day.jpg)

![The Year page: a sentence summing up the year, then a day-by-day chart of sessions, sleep and resting heart rate](docs/year.jpg)

![The Share window: pictures, layouts, typefaces and colours](docs/share.jpg)

![Share images: a year on one dial, a tree trunk of weeks, a GPS route, a globe, a sun, a mountain and more, on grainy gradients, watercolour paper and riso print](docs/cards.jpg)

## Getting your data

- **Everything:** sign in to your Garmin account, go to **Data Management → Export Your Data** and request the export. Garmin emails you a link to a ZIP, which can take a few days. Drop the whole ZIP in.
- **Quicker, activities only:** open **Activities** in Garmin Connect on the web, scroll to load the range you want, and choose **Export CSV**.

No export to hand? **See a sample year** uses a made-up athlete, clearly labelled as sample data on every image.

## The Day page

- **The big dial** is 24 hours with midnight at the top. Sleep and sessions sit where they happened. Inside, three rings compare your movement, steps and sleep with your usual day.
- **What to do with today.** Sleep, resting heart rate, Body Battery and the past week's training are each checked against your usual. If nothing is off it's a day to push; one thing off, keep it comfortable; two or more, go easy. It always shows which ones.

"Your usual" is the median of the sixty days before, never a goal.

## The Year page

- **What your own days suggest.** Up to six findings, such as how much longer you sleep when you're in bed by a certain time. Each has the two numbers it rests on, how many days are behind it, and one thing to try.
- **Day by day.** Time moving, hours asleep and resting heart rate share one time axis. Move along it, or use the arrow keys, to read any day in full.
- **When you move.** A 24-hour dial with a ring for each weekday.

A finding appears only when both sides have enough days and the difference is big enough to notice. Findings compare your days with each other, so they show what went together, not what caused what. The 150 minutes and two strength sessions a week are World Health Organization guidelines. Calories, heart rate and sleep stages are your device's estimates. Nothing here is medical advice.

## Share

Nineteen pictures, from a single day to the whole period. Every mark in them is your data: a ring of the trunk is a week, a ray of the sun is a day's energy, a dot is a day's steps.

| Picture | What it draws |
| --- | --- |
| All round | the period as one dial: time moving, sleep, steps and resting heart rate |
| Hours | a tree trunk with a ring for every week |
| Route, Every route | your GPS track with its height, distance marks and contour lines; or all of them together |
| Distance | how far that is from a city you pick, on a globe |
| Energy | a sun with a ray a day, counted in light, electric car kilometres, kettles or phone charges |
| Climb | all your climbing piled into one mountain, beside heights you know |

### Maps

Drop in GPX or TCX files, or press **Add a route** in the Share window. No map service is contacted, so nobody learns where you were. The first and last 300 m are left out of the picture unless you ask for them, so it doesn't show where you live.

## Run it

```bash
npm install
npm run dev
```

```bash
npm test        # import formats, units, insights and image text
npm run build   # type-checks, then builds to dist/
```

Built with React, TypeScript and Vite. ZIP reading and writing by fflate. Typefaces: Uncut Sans, Ribes, Allo Round, Maple Mono, Basteleur, Feroniapi, BackOut and Anthony, all open licence; full SIL OFL 1.1 licence and credits in [`src/fonts/OFL.txt`](src/fonts/OFL.txt). Land outlines from Natural Earth.

Not made by or affiliated with Garmin.
