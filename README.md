# Timezone Schedule Planner

A zero-dependency static web app for visualizing how team working hours overlap across timezones — on a world map and an aligned 24-hour timeline.

No install, no build step, no server, and no third-party packages. Timezone conversion (including DST) uses the browser’s built-in `Intl` API.

![Example](docs/example.png)

---

## Running the app

### Option A — Open the file (simplest)

1. Clone or download this repository.
2. Open `index.html` in a modern browser (Chrome, Firefox, Safari, or Edge).

   - Double-click the file, or
   - From the project folder:  
     `open index.html` (macOS) · `xdg-open index.html` (Linux) · `start index.html` (Windows)

That’s it. The app runs entirely in the browser and stores your teams in `localStorage`.

### Option B — Local HTTP server (optional)

Some browsers restrict certain APIs on `file://`. If anything looks broken, serve the folder instead:

```bash
cd timezone_schedule_planner
python3 -m http.server 8000
```

Then open [http://127.0.0.1:8000/](http://127.0.0.1:8000/).

### Requirements

- A recent Chrome, Firefox, Safari, or Edge (needs `Intl` timezones and `<dialog>`)
- The `data/cities.js` and `data/world.js` files (already included in the repo)

You do **not** need Node.js, npm, or network access to run the planner.

---

## Using the planner

### First load

On first open, four example teams are seeded (New York, London, Bengaluru, Singapore) so you can explore the map and timeline immediately. Edit or delete them anytime. Data is saved automatically in the browser.

### Teams (left sidebar)

Each team has:

| Field | Meaning |
|-------|---------|
| **Name** | Display label (e.g. “Platform – EMEA”) |
| **Type** | **Existing** (solid styling) or **Potential** (dashed — for proposed new regions) |
| **Location** | City (or custom coordinates + timezone) |
| **Working hours** | Local start/end times for that team |
| **Color** | Used on the map marker and timeline bar |

**Actions on each team card:**

- **Hide / Show** — temporarily exclude a team from the map and overlap calculation without deleting it
- **Edit** — change any field
- **Delete** — remove the team (confirm prompt)

### Adding a team

1. Click **Add team**.
2. Enter a **team name** and choose **Existing** or **Potential**.
3. **Location:** start typing a city name. Pick a suggestion — coordinates and IANA timezone fill in automatically.
4. If the city isn’t listed, expand **Location not listed? Enter manually** and provide latitude, longitude, IANA timezone (e.g. `Asia/Tokyo`), and a display name.
5. Set **work start** / **work end** in the team’s *local* time, pick a **color**, then **Save team**.

### World map

- Each visible team appears as a colored marker at its location.
- **Filled** markers = the team is currently inside its working hours (in real time).
- **Dashed / hollow** markers = potential teams.
- Hover a marker for local time, UTC offset, and working hours.

### Overlap timeline (main analysis view)

Controls at the top of the panel:

- **Date** — calendar day to evaluate (important around DST changes)
- **Reference timezone** — the “ruler” for the 24-hour track (defaults to your timezone; switch to UTC or any team’s zone)

Each row shows that team’s working window converted into the reference timezone. Bars that wrap midnight appear as multiple segments.

Below the team rows:

- **Overlap** heat row — darker = more teams working at once
- **Summary line** — e.g. `All 2 teams overlap 13:00–16:00 UTC (3h)`, or the best partial overlap if not everyone shares a window

The orange vertical line is “now” when the selected date is today.

**Typical workflow:** hide teams you’re not comparing, set the reference timezone to the meeting host’s zone (or UTC), and read the summary for the shared window.

### Export / import

- **Export JSON** — download your current teams as a file (handy for backups or sharing with a colleague).
- **Import JSON** — load a previously exported file (replaces the current team list).

Teams also persist in `localStorage` on this browser automatically. Clearing site data resets to the seeded examples.

---

## Regenerating map / city data (maintainers)

Only needed if you want to refresh the embedded datasets. Requires Node.js (stdlib only — no `npm install`):

```bash
node tools/generate_data.mjs
```

Downloads once into `tools/.cache/`:

- [GeoNames `cities15000`](https://download.geonames.org/export/dump/) — Creative Commons Attribution 4.0
- [Natural Earth 110m land](https://www.naturalearthdata.com/) — public domain

Writes `data/cities.js` and `data/world.js`. The running app never contacts the network.

---

## Project files

| File | Role |
|------|------|
| `index.html` | Page structure |
| `styles.css` | UI |
| `app.js` | State, timezone math, map + timeline |
| `data/cities.js` | Embedded city dataset (~3,000 cities) |
| `data/world.js` | Embedded world outline paths |
| `tools/generate_data.mjs` | Regenerates the data files |

---

## Troubleshooting

| Issue | What to try |
|-------|-------------|
| Page is blank / “Missing data files” | Ensure `data/cities.js` and `data/world.js` sit next to `index.html`, or re-run `node tools/generate_data.mjs` |
| City search finds nothing useful | Try a major city name, or use the manual lat/lon + timezone fields |
| Overlap looks wrong near a DST change | Confirm the **Date** control matches the day you’re planning |
| Want a clean slate | Delete all teams, or clear this site’s data in the browser, then reload |
| `file://` quirks | Serve with `python3 -m http.server 8000` and open `http://127.0.0.1:8000/` |
