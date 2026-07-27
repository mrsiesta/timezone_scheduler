/* Timezone Schedule Planner — zero third-party dependencies */

(() => {
  "use strict";

  const STORAGE_KEY = "tz-planner-teams";
  const DEFAULT_COLORS = [
    "#4f9cf9", "#7c6cff", "#56d4c2", "#f0a35e",
    "#f07178", "#c3e88d", "#ffd38a", "#89ddff",
  ];

  // ---------------------------------------------------------------------------
  // State
  // ---------------------------------------------------------------------------

  /** @type {Array<{
   *  id: string,
   *  name: string,
   *  kind: "existing"|"potential",
   *  city: { name: string, country: string, lat: number, lon: number, tz: string },
   *  workStart: string,
   *  workEnd: string,
   *  color: string,
   *  visible: boolean
   * }>} */
  let teams = loadTeams();
  let editingId = null;
  /** @type {{ name: string, country: string, lat: number, lon: number, tz: string } | null} */
  let selectedCity = null;
  let suggestionIndex = -1;

  // ---------------------------------------------------------------------------
  // DOM
  // ---------------------------------------------------------------------------

  const $ = (sel) => document.querySelector(sel);
  const teamListEl = $("#team-list");
  const teamEmptyEl = $("#team-empty");
  const teamCountEl = $("#team-count");
  const mapSvg = $("#world-map");
  const mapTooltip = $("#map-tooltip");
  const mapWrap = $("#map-wrap");
  const timelineEl = $("#timeline");
  const overlapSummaryEl = $("#overlap-summary");
  const refDateEl = $("#ref-date");
  const refTzEl = $("#ref-tz");
  const dialog = $("#team-dialog");
  const form = $("#team-form");
  const locationInput = $("#f-location");
  const suggestionsEl = $("#location-suggestions");
  const selectedLocationEl = $("#selected-location");

  // ---------------------------------------------------------------------------
  // Persistence
  // ---------------------------------------------------------------------------

  function loadTeams() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return seedTeams();
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return seedTeams();
      return parsed.map(normalizeTeam).filter(Boolean);
    } catch {
      return seedTeams();
    }
  }

  function normalizeTeam(t) {
    if (!t || typeof t !== "object") return null;
    if (!t.name || !t.city || !t.city.tz) return null;
    return {
      id: String(t.id || uid()),
      name: String(t.name),
      kind: t.kind === "potential" ? "potential" : "existing",
      city: {
        name: String(t.city.name || "Unknown"),
        country: String(t.city.country || ""),
        lat: Number(t.city.lat),
        lon: Number(t.city.lon),
        tz: String(t.city.tz),
      },
      workStart: sanitizeTime(t.workStart, "09:00"),
      workEnd: sanitizeTime(t.workEnd, "17:00"),
      color: /^#[0-9a-fA-F]{6}$/.test(t.color) ? t.color : DEFAULT_COLORS[0],
      visible: t.visible !== false,
    };
  }

  function sanitizeTime(v, fallback) {
    return /^\d{2}:\d{2}$/.test(v) ? v : fallback;
  }

  function saveTeams() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(teams));
  }

  function seedTeams() {
    const seeds = [
      {
        name: "Platform – Americas",
        kind: "existing",
        cityName: "New York City",
        country: "United States",
        workStart: "09:00",
        workEnd: "17:00",
        color: "#4f9cf9",
      },
      {
        name: "Platform – EMEA",
        kind: "existing",
        cityName: "London",
        country: "United Kingdom",
        workStart: "09:00",
        workEnd: "17:00",
        color: "#7c6cff",
      },
      {
        name: "Platform – India",
        kind: "existing",
        cityName: "Bengaluru",
        country: "India",
        workStart: "09:30",
        workEnd: "18:30",
        color: "#56d4c2",
      },
      {
        name: "New APAC Hub (proposed)",
        kind: "potential",
        cityName: "Singapore",
        country: "Singapore",
        workStart: "09:00",
        workEnd: "18:00",
        color: "#f0a35e",
      },
    ];

    const out = [];
    for (const s of seeds) {
      const city = (window.CITIES || []).find(
        (c) => c.name === s.cityName && c.country === s.country
      );
      if (!city) continue;
      out.push({
        id: uid(),
        name: s.name,
        kind: s.kind,
        city: {
          name: city.name,
          country: city.country,
          lat: city.lat,
          lon: city.lon,
          tz: city.tz,
        },
        workStart: s.workStart,
        workEnd: s.workEnd,
        color: s.color,
        visible: true,
      });
    }
    return out;
  }

  function uid() {
    return crypto.randomUUID
      ? crypto.randomUUID()
      : `t-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
  }

  // ---------------------------------------------------------------------------
  // Timezone helpers
  // ---------------------------------------------------------------------------

  /**
   * UTC offset in minutes for an IANA timezone at a given instant.
   * Positive = east of UTC (e.g. +330 for Asia/Kolkata).
   */
  function offsetMinutesAt(timeZone, date = new Date()) {
    try {
      const fmt = new Intl.DateTimeFormat("en-US", {
        timeZone,
        timeZoneName: "longOffset",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h23",
      });
      const parts = fmt.formatToParts(date);
      const tzName = parts.find((p) => p.type === "timeZoneName")?.value || "GMT";
      // "GMT", "GMT+5:30", "GMT-4", "UTC+05:30"
      const m = tzName.match(/(?:GMT|UTC)([+-])(\d{1,2})(?::?(\d{2}))?/);
      if (!m) return 0;
      const sign = m[1] === "-" ? -1 : 1;
      const hours = parseInt(m[2], 10);
      const mins = parseInt(m[3] || "0", 10);
      return sign * (hours * 60 + mins);
    } catch {
      return 0;
    }
  }

  function formatOffset(mins) {
    const sign = mins >= 0 ? "+" : "-";
    const abs = Math.abs(mins);
    const h = Math.floor(abs / 60);
    const m = abs % 60;
    return `UTC${sign}${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  }

  function parseHHMM(s) {
    const [h, m] = s.split(":").map(Number);
    return h * 60 + m;
  }

  function formatMinutes(mins) {
    const day = ((mins % (24 * 60)) + 24 * 60) % (24 * 60);
    const h = Math.floor(day / 60);
    const m = day % 60;
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  }

  /** Local wall-clock parts in a timezone. */
  function localParts(date, timeZone) {
    const fmt = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
      weekday: "short",
    });
    const parts = Object.fromEntries(
      fmt.formatToParts(date).filter((p) => p.type !== "literal").map((p) => [p.type, p.value])
    );
    return parts;
  }

  function formatLocalTime(date, timeZone) {
    const p = localParts(date, timeZone);
    return `${p.weekday} ${p.hour}:${p.minute}`;
  }

  /**
   * Convert team-local work window on a reference calendar date into minutes
   * from midnight in the reference timezone. Returns one or two segments
   * (when the window wraps midnight in the reference TZ).
   *
   * Approach: build an absolute UTC instant for local start/end on the
   * reference date (adjusted by the team's offset that day), then express
   * those instants as minutes-from-midnight in the reference timezone.
   */
  function workWindowInRef(team, refDateStr, refTz) {
    // Noon UTC on the reference date is a stable probe for that day's offsets.
    const [y, mo, d] = refDateStr.split("-").map(Number);
    const probe = new Date(Date.UTC(y, mo - 1, d, 12, 0, 0));
    const teamOff = offsetMinutesAt(team.city.tz, probe);
    const refOff = offsetMinutesAt(refTz, probe);

    const startLocal = parseHHMM(team.workStart);
    const endLocal = parseHHMM(team.workEnd);

    // Absolute minutes from an arbitrary epoch: treat local midnight of the
    // reference calendar day in the team TZ as (UTC noon - 12h - teamOff? )
    // Simpler: local time = UTC + teamOff ⇒ UTC minutes = local - teamOff
    // Then ref local = UTC + refOff.
    // So refMinutes = localMinutes - teamOff + refOff

    const delta = refOff - teamOff;

    // Handle overnight shifts in team-local time (end <= start)
    let spans;
    if (endLocal > startLocal) {
      spans = [[startLocal, endLocal]];
    } else if (endLocal === startLocal) {
      // Full day
      spans = [[0, 24 * 60]];
    } else {
      spans = [
        [startLocal, 24 * 60],
        [0, endLocal],
      ];
    }

    const segments = [];
    for (const [a, b] of spans) {
      let ra = a + delta;
      let rb = b + delta;
      // Normalize into [0, 1440) and split if wrapping
      const pushNorm = (s, e) => {
        // Shift into a multi-day range then clip/split onto a single day track
        // We want coverage of [s, e) projected onto a 24h circle.
        // Expand to ensure e > s
        while (e < s) e += 24 * 60;
        // Walk day by day
        let cur = s;
        while (cur < e) {
          const dayStart = Math.floor(cur / (24 * 60)) * (24 * 60);
          const dayEnd = dayStart + 24 * 60;
          const segEnd = Math.min(e, dayEnd);
          const from = ((cur % (24 * 60)) + 24 * 60) % (24 * 60);
          const to = from + (segEnd - cur);
          if (to <= 24 * 60) {
            if (to > from) segments.push({ start: from, end: to });
          } else {
            // shouldn't happen due to dayEnd clamp
            segments.push({ start: from, end: 24 * 60 });
          }
          cur = segEnd;
        }
      };
      pushNorm(ra, rb);
    }

    // Merge overlapping
    segments.sort((a, b) => a.start - b.start);
    const merged = [];
    for (const seg of segments) {
      const last = merged[merged.length - 1];
      if (last && seg.start <= last.end) {
        last.end = Math.max(last.end, seg.end);
      } else {
        merged.push({ ...seg });
      }
    }
    return {
      segments: merged,
      teamOffset: teamOff,
      refOffset: refOff,
    };
  }

  function isWorkingNow(team, now = new Date()) {
    const p = localParts(now, team.city.tz);
    const mins = parseInt(p.hour, 10) * 60 + parseInt(p.minute, 10);
    const start = parseHHMM(team.workStart);
    const end = parseHHMM(team.workEnd);
    if (end > start) return mins >= start && mins < end;
    if (end === start) return true;
    return mins >= start || mins < end;
  }

  // ---------------------------------------------------------------------------
  // City typeahead
  // ---------------------------------------------------------------------------

  function searchCities(query) {
    const q = query.trim().toLowerCase();
    if (q.length < 1) return [];
    const cities = window.CITIES || [];
    const scored = [];
    for (const c of cities) {
      const name = c.name.toLowerCase();
      const country = c.country.toLowerCase();
      let score = -1;
      if (name === q) score = 100;
      else if (name.startsWith(q)) score = 80;
      else if (name.includes(q)) score = 50;
      else if (country.startsWith(q)) score = 40;
      else if (`${name}, ${country}`.includes(q)) score = 30;
      else if (country.includes(q)) score = 20;
      if (score >= 0) scored.push({ c, score });
    }
    scored.sort((a, b) => b.score - a.score || a.c.name.localeCompare(b.c.name));
    return scored.slice(0, 10).map((x) => x.c);
  }

  function renderSuggestions(items) {
    if (!items.length) {
      suggestionsEl.hidden = true;
      suggestionsEl.innerHTML = "";
      suggestionIndex = -1;
      return;
    }
    suggestionsEl.hidden = false;
    suggestionsEl.innerHTML = items
      .map(
        (c, i) =>
          `<li role="option" data-idx="${i}" aria-selected="${i === suggestionIndex}">
            <div>${escapeHtml(c.name)}, ${escapeHtml(c.country)}</div>
            <div class="hint">${escapeHtml(c.tz)} · ${c.lat.toFixed(2)}, ${c.lon.toFixed(2)}</div>
          </li>`
      )
      .join("");
  }

  function setSelectedCity(city) {
    selectedCity = city
      ? {
          name: city.name,
          country: city.country || "",
          lat: Number(city.lat),
          lon: Number(city.lon),
          tz: city.tz,
        }
      : null;

    if (selectedCity) {
      selectedLocationEl.hidden = false;
      selectedLocationEl.innerHTML = `<strong>${escapeHtml(selectedCity.name)}</strong>${
        selectedCity.country ? `, ${escapeHtml(selectedCity.country)}` : ""
      } · ${escapeHtml(selectedCity.tz)} · ${selectedCity.lat.toFixed(2)}, ${selectedCity.lon.toFixed(2)}`;
      locationInput.value = selectedCity.country
        ? `${selectedCity.name}, ${selectedCity.country}`
        : selectedCity.name;
      // Clear manual fields so city selection takes precedence
      $("#f-lat").value = "";
      $("#f-lon").value = "";
      $("#f-tz").value = "";
      $("#f-city-name").value = "";
    } else {
      selectedLocationEl.hidden = true;
      selectedLocationEl.innerHTML = "";
    }
    suggestionsEl.hidden = true;
  }

  function resolveLocationFromForm() {
    if (selectedCity) return selectedCity;

    const lat = parseFloat($("#f-lat").value);
    const lon = parseFloat($("#f-lon").value);
    const tz = ($("#f-tz").value || "").trim();
    const name = ($("#f-city-name").value || "").trim() || "Custom location";

    if (!Number.isFinite(lat) || !Number.isFinite(lon) || !tz) return null;
    if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;

    // Validate timezone if possible
    try {
      Intl.DateTimeFormat(undefined, { timeZone: tz });
    } catch {
      return null;
    }

    return { name, country: "", lat, lon, tz };
  }

  // ---------------------------------------------------------------------------
  // Map
  // ---------------------------------------------------------------------------

  function project(lon, lat) {
    const w = window.WORLD?.width || 1000;
    const h = window.WORLD?.height || 500;
    return {
      x: ((lon + 180) / 360) * w,
      y: ((90 - lat) / 180) * h,
    };
  }

  function renderMapBase() {
    const world = window.WORLD;
    if (!world) return;
    const { width, height, paths } = world;
    mapSvg.setAttribute("viewBox", `0 0 ${width} ${height}`);

    let html = `<rect width="${width}" height="${height}" fill="#0a1428"/>`;

    // Simple graticule
    for (let lon = -180; lon <= 180; lon += 30) {
      const x = project(lon, 0).x;
      html += `<line class="graticule" x1="${x}" y1="0" x2="${x}" y2="${height}"/>`;
    }
    for (let lat = -60; lat <= 60; lat += 30) {
      const y = project(0, lat).y;
      html += `<line class="graticule" x1="0" y1="${y}" x2="${width}" y2="${y}"/>`;
    }

    for (const d of paths) {
      html += `<path class="land" d="${d}"/>`;
    }
    html += `<g id="markers"></g>`;
    mapSvg.innerHTML = html;
  }

  function renderMarkers() {
    const g = mapSvg.querySelector("#markers");
    if (!g) return;
    const visible = teams.filter((t) => t.visible);
    g.innerHTML = visible
      .map((t) => {
        const { x, y } = project(t.city.lon, t.city.lat);
        const working = isWorkingNow(t);
        const cls = [
          "marker",
          t.kind === "potential" ? "potential" : "",
          working ? "working" : "",
        ]
          .filter(Boolean)
          .join(" ");
        const labelY = y - 10;
        return `<g class="${cls}" data-id="${t.id}" style="color:${escapeAttr(t.color)}" transform="translate(0,0)">
          <circle class="marker-dot" cx="${x}" cy="${y}" r="6" fill="${escapeAttr(t.color)}" stroke="${escapeAttr(t.color)}"/>
          <text class="marker-label" x="${x + 9}" y="${labelY}">${escapeHtml(t.name)}</text>
        </g>`;
      })
      .join("");

    g.querySelectorAll(".marker").forEach((el) => {
      el.addEventListener("mouseenter", (e) => showMarkerTooltip(el.dataset.id, e));
      el.addEventListener("mousemove", (e) => positionTooltip(e));
      el.addEventListener("mouseleave", hideTooltip);
    });
  }

  function showMarkerTooltip(id, event) {
    const team = teams.find((t) => t.id === id);
    if (!team) return;
    const now = new Date();
    const working = isWorkingNow(team, now);
    const off = offsetMinutesAt(team.city.tz, now);
    mapTooltip.hidden = false;
    mapTooltip.innerHTML = `
      <strong>${escapeHtml(team.name)}</strong>
      <div class="row">${escapeHtml(team.city.name)}${team.city.country ? ", " + escapeHtml(team.city.country) : ""}</div>
      <div class="row">${escapeHtml(team.city.tz)} · ${formatOffset(off)}</div>
      <div class="row">Local now: ${formatLocalTime(now, team.city.tz)}</div>
      <div class="row">Hours: ${team.workStart}–${team.workEnd} local</div>
      <div class="row">${working ? "● Currently working" : "○ Outside working hours"}
        ${team.kind === "potential" ? " · Potential team" : ""}</div>
    `;
    positionTooltip(event);
  }

  function positionTooltip(event) {
    const rect = mapWrap.getBoundingClientRect();
    let left = event.clientX - rect.left + 14;
    let top = event.clientY - rect.top + 14;
    mapTooltip.style.left = `${left}px`;
    mapTooltip.style.top = `${top}px`;
    // Keep inside
    const tip = mapTooltip.getBoundingClientRect();
    if (tip.right > rect.right) {
      mapTooltip.style.left = `${left - tip.width - 28}px`;
    }
    if (tip.bottom > rect.bottom) {
      mapTooltip.style.top = `${top - tip.height - 28}px`;
    }
  }

  function hideTooltip() {
    mapTooltip.hidden = true;
  }

  // ---------------------------------------------------------------------------
  // Timeline
  // ---------------------------------------------------------------------------

  function viewerTimeZone() {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  }

  function todayISO() {
    const n = new Date();
    const y = n.getFullYear();
    const m = String(n.getMonth() + 1).padStart(2, "0");
    const d = String(n.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function populateRefTzSelect() {
    const current = refTzEl.value || viewerTimeZone();
    const opts = new Map();
    opts.set("UTC", "UTC");
    opts.set(viewerTimeZone(), `${viewerTimeZone()} (you)`);
    for (const t of teams) {
      opts.set(t.city.tz, `${t.city.tz} · ${t.name}`);
    }
    // Also include common ones from visible teams already covered
    refTzEl.innerHTML = [...opts.entries()]
      .map(([value, label]) => `<option value="${escapeAttr(value)}">${escapeHtml(label)}</option>`)
      .join("");
    if ([...opts.keys()].includes(current)) refTzEl.value = current;
    else refTzEl.value = viewerTimeZone();
  }

  function renderTimeline() {
    const refDate = refDateEl.value || todayISO();
    const refTz = refTzEl.value || "UTC";
    const visible = teams.filter((t) => t.visible);

    if (!visible.length) {
      overlapSummaryEl.textContent = "Add and show at least one team to see overlap.";
      timelineEl.innerHTML = "";
      return;
    }

    const rows = visible.map((t) => {
      const win = workWindowInRef(t, refDate, refTz);
      return { team: t, ...win };
    });

    // Build minute coverage for overlap
    const coverage = new Int16Array(24 * 60);
    for (const row of rows) {
      for (const seg of row.segments) {
        for (let m = Math.floor(seg.start); m < Math.floor(seg.end); m++) {
          if (m >= 0 && m < coverage.length) coverage[m]++;
        }
      }
    }

    const n = rows.length;
    const allOverlap = findContiguousRanges(coverage, (v) => v === n);
    const maxCount = Math.max(0, ...coverage);
    const maxOverlap = findContiguousRanges(coverage, (v) => v === maxCount && v > 0);

    const refOff = offsetMinutesAt(refTz, new Date(`${refDate}T12:00:00Z`));
    let summary;
    if (n === 1) {
      summary = `1 team visible. Working window shown in ${refTz} (${formatOffset(refOff)}).`;
    } else if (allOverlap.length) {
      const best = longestRange(allOverlap);
      const hours = ((best.end - best.start) / 60).toFixed(best.end - best.start >= 60 && (best.end - best.start) % 60 === 0 ? 0 : 1);
      summary = `All ${n} teams overlap ${formatMinutes(best.start)}–${formatMinutes(best.end)} ${refTz} (${hours}h).`;
    } else if (maxCount > 1) {
      const best = longestRange(maxOverlap);
      summary = `No full overlap of all ${n} teams. Best window: ${maxCount} teams overlap ${formatMinutes(best.start)}–${formatMinutes(best.end)} ${refTz}.`;
    } else {
      summary = `No overlapping working hours among the ${n} visible teams on ${refDate} (in ${refTz}).`;
    }
    overlapSummaryEl.textContent = summary;

    // Now line in ref TZ
    const now = new Date();
    const nowParts = localParts(now, refTz);
    const nowMins = parseInt(nowParts.hour, 10) * 60 + parseInt(nowParts.minute, 10);
    const showNow =
      `${nowParts.year}-${nowParts.month}-${nowParts.day}` === refDate;

    const hourLabels = Array.from({ length: 25 }, (_, h) => {
      if (h % 3 !== 0 && h !== 24) return "";
      const left = (h / 24) * 100;
      const label = h === 24 ? "24" : String(h).padStart(2, "0");
      return `<span style="left:${left}%">${label}</span>`;
    }).join("");

    let html = `
      <div class="timeline-header">
        <div>Team</div>
        <div>
          <div>Hours in ${escapeHtml(refTz)}</div>
          <div class="hour-labels">${hourLabels}</div>
        </div>
        <div>Local / offset</div>
      </div>
    `;

    for (const row of rows) {
      const bars = row.segments
        .map((seg) => {
          const left = (seg.start / (24 * 60)) * 100;
          const width = ((seg.end - seg.start) / (24 * 60)) * 100;
          const pot = row.team.kind === "potential" ? "potential" : "";
          return `<div class="bar ${pot}" style="left:${left}%;width:${width}%;background:${escapeAttr(row.team.color)};color:${escapeAttr(row.team.color)}" title="${formatMinutes(seg.start)}–${formatMinutes(seg.end)}"></div>`;
        })
        .join("");
      const nowLine = showNow
        ? `<div class="now-line" style="left:${(nowMins / (24 * 60)) * 100}%"></div>`
        : "";

      html += `
        <div class="timeline-row">
          <div class="row-label">
            <span class="swatch" style="--team-color:${escapeAttr(row.team.color)};margin-top:0"></span>
            <div style="min-width:0">
              <div class="name">${escapeHtml(row.team.name)}</div>
              <div class="loc">${escapeHtml(row.team.city.name)}${row.team.kind === "potential" ? " · potential" : ""}</div>
            </div>
          </div>
          <div class="track">${bars}${nowLine}</div>
          <div class="row-meta">${row.team.workStart}–${row.team.workEnd}<br/>${formatOffset(row.teamOffset)}</div>
        </div>
      `;
    }

    // Overlap heat row
    const heatSegs = [];
    let i = 0;
    while (i < coverage.length) {
      const v = coverage[i];
      let j = i + 1;
      while (j < coverage.length && coverage[j] === v) j++;
      if (v > 0) heatSegs.push({ start: i, end: j, count: v });
      i = j;
    }
    const heatHtml = heatSegs
      .map((s) => {
        const left = (s.start / (24 * 60)) * 100;
        const width = ((s.end - s.start) / (24 * 60)) * 100;
        const alpha = 0.15 + (s.count / n) * 0.7;
        return `<div class="overlap-seg" style="left:${left}%;width:${width}%;background:rgba(79,156,249,${alpha.toFixed(2)})" title="${s.count} team${s.count > 1 ? "s" : ""} · ${formatMinutes(s.start)}–${formatMinutes(s.end)}"></div>`;
      })
      .join("");

    html += `
      <div class="overlap-row">
        <div class="row-label"><div class="name">Overlap</div><div class="loc"># of teams working</div></div>
        <div class="track">${heatHtml}${
          showNow ? `<div class="now-line" style="left:${(nowMins / (24 * 60)) * 100}%"></div>` : ""
        }</div>
        <div class="row-meta">max ${maxCount}/${n}</div>
      </div>
    `;

    timelineEl.innerHTML = html;
  }

  function findContiguousRanges(arr, pred) {
    const ranges = [];
    let start = -1;
    for (let i = 0; i <= arr.length; i++) {
      const ok = i < arr.length && pred(arr[i]);
      if (ok && start < 0) start = i;
      if (!ok && start >= 0) {
        ranges.push({ start, end: i });
        start = -1;
      }
    }
    return ranges;
  }

  function longestRange(ranges) {
    return ranges.reduce((best, r) =>
      !best || r.end - r.start > best.end - best.start ? r : best
    );
  }

  // ---------------------------------------------------------------------------
  // Team list + form
  // ---------------------------------------------------------------------------

  function renderTeamList() {
    teamCountEl.textContent = teams.length
      ? `${teams.length} team${teams.length === 1 ? "" : "s"}`
      : "";
    teamEmptyEl.hidden = teams.length > 0;

    teamListEl.innerHTML = teams
      .map((t) => {
        const cls = [
          "team-card",
          t.kind === "potential" ? "potential" : "",
          t.visible ? "" : "hidden-team",
        ]
          .filter(Boolean)
          .join(" ");
        return `<li class="${cls}" style="--team-color:${escapeAttr(t.color)}" data-id="${t.id}">
          <span class="swatch" aria-hidden="true"></span>
          <div class="team-meta">
            <strong>${escapeHtml(t.name)}</strong>
            <div class="sub">${escapeHtml(t.city.name)}${t.city.country ? ", " + escapeHtml(t.city.country) : ""} · ${t.workStart}–${t.workEnd}</div>
            <div class="sub">${escapeHtml(t.city.tz)}</div>
            ${t.kind === "potential" ? '<span class="badge potential">Potential</span>' : '<span class="badge">Existing</span>'}
          </div>
          <div class="team-actions">
            <button type="button" class="btn small ghost" data-action="toggle">${t.visible ? "Hide" : "Show"}</button>
            <button type="button" class="btn small ghost" data-action="edit">Edit</button>
            <button type="button" class="btn small danger" data-action="delete">Delete</button>
          </div>
        </li>`;
      })
      .join("");
  }

  function openDialog(team = null) {
    editingId = team ? team.id : null;
    $("#dialog-title").textContent = team ? "Edit team" : "Add team";
    $("#f-name").value = team?.name || "";
    form.querySelector(`input[name="kind"][value="${team?.kind || "existing"}"]`).checked = true;
    $("#f-start").value = team?.workStart || "09:00";
    $("#f-end").value = team?.workEnd || "17:00";
    $("#f-color").value =
      team?.color || DEFAULT_COLORS[teams.length % DEFAULT_COLORS.length];

    $("#f-lat").value = "";
    $("#f-lon").value = "";
    $("#f-tz").value = "";
    $("#f-city-name").value = "";

    if (team) {
      setSelectedCity(team.city);
    } else {
      setSelectedCity(null);
      locationInput.value = "";
    }

    suggestionIndex = -1;
    suggestionsEl.hidden = true;
    dialog.showModal();
    $("#f-name").focus();
  }

  function closeDialog() {
    dialog.close();
    editingId = null;
  }

  // ---------------------------------------------------------------------------
  // Export / import
  // ---------------------------------------------------------------------------

  function exportJson() {
    const payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      teams,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `timezone-teams-${todayISO()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function importJson(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        const list = Array.isArray(data) ? data : data.teams;
        if (!Array.isArray(list)) throw new Error("Expected a teams array");
        const normalized = list.map(normalizeTeam).filter(Boolean);
        if (!normalized.length) throw new Error("No valid teams found");
        teams = normalized;
        saveTeams();
        refresh();
      } catch (err) {
        alert(`Import failed: ${err.message || err}`);
      }
    };
    reader.readAsText(file);
  }

  // ---------------------------------------------------------------------------
  // Utilities
  // ---------------------------------------------------------------------------

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function escapeAttr(s) {
    return escapeHtml(s).replace(/'/g, "&#39;");
  }

  function populateTzDatalist() {
    const list = $("#tz-list");
    let zones = [];
    try {
      if (typeof Intl.supportedValuesOf === "function") {
        zones = Intl.supportedValuesOf("timeZone");
      }
    } catch {
      /* ignore */
    }
    if (!zones.length) {
      zones = [
        "UTC",
        "America/New_York",
        "America/Los_Angeles",
        "America/Chicago",
        "America/Sao_Paulo",
        "Europe/London",
        "Europe/Berlin",
        "Europe/Paris",
        "Asia/Kolkata",
        "Asia/Singapore",
        "Asia/Tokyo",
        "Australia/Sydney",
      ];
    }
    list.innerHTML = zones.map((z) => `<option value="${escapeAttr(z)}"></option>`).join("");
  }

  function refresh() {
    renderTeamList();
    populateRefTzSelect();
    renderMarkers();
    renderTimeline();
  }

  // ---------------------------------------------------------------------------
  // Events
  // ---------------------------------------------------------------------------

  function bindEvents() {
    $("#btn-add-team").addEventListener("click", () => openDialog());
    $("#dialog-close").addEventListener("click", closeDialog);
    $("#dialog-cancel").addEventListener("click", closeDialog);

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const name = $("#f-name").value.trim();
      const kind = form.querySelector('input[name="kind"]:checked').value;
      const workStart = $("#f-start").value;
      const workEnd = $("#f-end").value;
      const color = $("#f-color").value;
      const city = resolveLocationFromForm();

      if (!name) {
        alert("Please enter a team name.");
        return;
      }
      if (!city) {
        alert("Please pick a city from the suggestions, or fill in the manual location fields (lat, lon, timezone).");
        return;
      }

      const payload = {
        id: editingId || uid(),
        name,
        kind,
        city,
        workStart,
        workEnd,
        color,
        visible: true,
      };

      if (editingId) {
        const idx = teams.findIndex((t) => t.id === editingId);
        if (idx >= 0) {
          payload.visible = teams[idx].visible;
          teams[idx] = payload;
        } else {
          teams.push(payload);
        }
      } else {
        teams.push(payload);
      }

      saveTeams();
      closeDialog();
      refresh();
    });

    locationInput.addEventListener("input", () => {
      selectedCity = null;
      selectedLocationEl.hidden = true;
      const items = searchCities(locationInput.value);
      suggestionIndex = -1;
      renderSuggestions(items);
    });

    locationInput.addEventListener("keydown", (e) => {
      const items = [...suggestionsEl.querySelectorAll("li")];
      if (!items.length || suggestionsEl.hidden) return;
      if (e.key === "ArrowDown") {
        e.preventDefault();
        suggestionIndex = (suggestionIndex + 1) % items.length;
        renderSuggestions(searchCities(locationInput.value));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        suggestionIndex = (suggestionIndex - 1 + items.length) % items.length;
        renderSuggestions(searchCities(locationInput.value));
      } else if (e.key === "Enter" && suggestionIndex >= 0) {
        e.preventDefault();
        const hits = searchCities(locationInput.value);
        if (hits[suggestionIndex]) setSelectedCity(hits[suggestionIndex]);
      } else if (e.key === "Escape") {
        suggestionsEl.hidden = true;
      }
    });

    suggestionsEl.addEventListener("mousedown", (e) => {
      const li = e.target.closest("li");
      if (!li) return;
      e.preventDefault();
      const hits = searchCities(locationInput.value);
      const idx = Number(li.dataset.idx);
      if (hits[idx]) setSelectedCity(hits[idx]);
    });

    document.addEventListener("click", (e) => {
      if (!e.target.closest(".location-field")) {
        suggestionsEl.hidden = true;
      }
    });

    teamListEl.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-action]");
      if (!btn) return;
      const card = btn.closest("[data-id]");
      const id = card?.dataset.id;
      const team = teams.find((t) => t.id === id);
      if (!team) return;
      const action = btn.dataset.action;
      if (action === "edit") openDialog(team);
      else if (action === "delete") {
        if (confirm(`Delete team “${team.name}”?`)) {
          teams = teams.filter((t) => t.id !== id);
          saveTeams();
          refresh();
        }
      } else if (action === "toggle") {
        team.visible = !team.visible;
        saveTeams();
        refresh();
      }
    });

    refDateEl.addEventListener("change", renderTimeline);
    refTzEl.addEventListener("change", renderTimeline);

    $("#btn-export").addEventListener("click", exportJson);
    $("#btn-import").addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      if (file) importJson(file);
      e.target.value = "";
    });

    // Refresh "now" indicators periodically
    setInterval(() => {
      renderMarkers();
      renderTimeline();
    }, 60_000);
  }

  // ---------------------------------------------------------------------------
  // Init
  // ---------------------------------------------------------------------------

  function init() {
    if (!window.CITIES || !window.WORLD) {
      document.body.innerHTML =
        "<p style='padding:2rem;font-family:sans-serif'>Missing data files. Run <code>node tools/generate_data.mjs</code> first.</p>";
      return;
    }

    refDateEl.value = todayISO();
    populateTzDatalist();
    renderMapBase();
    bindEvents();

    if (!localStorage.getItem(STORAGE_KEY) && teams.length) {
      saveTeams();
    }

    refresh();
  }

  init();
})();
