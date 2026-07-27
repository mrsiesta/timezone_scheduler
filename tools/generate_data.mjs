#!/usr/bin/env node
/**
 * generate_data.mjs — Node stdlib only.
 *
 * Downloads public GeoNames + Natural Earth datasets once and writes:
 *   data/cities.js  — major cities with lat/lon/IANA timezone
 *   data/world.js   — simplified world land outlines as SVG path data
 *
 * Provenance:
 *   GeoNames cities15000  — https://download.geonames.org/export/dump/
 *                          Creative Commons Attribution 4.0
 *   Natural Earth 110m    — https://www.naturalearthdata.com/
 *                          Public Domain
 *
 * Usage: node tools/generate_data.mjs
 */

import { createWriteStream, mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { pipeline } from "node:stream/promises";
import { execFileSync } from "node:child_process";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");
const DATA = join(ROOT, "data");
const CACHE = join(ROOT, "tools", ".cache");

mkdirSync(DATA, { recursive: true });
mkdirSync(CACHE, { recursive: true });

const COUNTRY_NAMES = {
  AD: "Andorra", AE: "United Arab Emirates", AF: "Afghanistan", AG: "Antigua and Barbuda",
  AI: "Anguilla", AL: "Albania", AM: "Armenia", AO: "Angola", AQ: "Antarctica", AR: "Argentina",
  AS: "American Samoa", AT: "Austria", AU: "Australia", AW: "Aruba", AX: "Åland Islands",
  AZ: "Azerbaijan", BA: "Bosnia and Herzegovina", BB: "Barbados", BD: "Bangladesh", BE: "Belgium",
  BF: "Burkina Faso", BG: "Bulgaria", BH: "Bahrain", BI: "Burundi", BJ: "Benin", BL: "Saint Barthélemy",
  BM: "Bermuda", BN: "Brunei", BO: "Bolivia", BQ: "Caribbean Netherlands", BR: "Brazil",
  BS: "Bahamas", BT: "Bhutan", BW: "Botswana", BY: "Belarus", BZ: "Belize", CA: "Canada",
  CC: "Cocos Islands", CD: "DR Congo", CF: "Central African Republic", CG: "Congo", CH: "Switzerland",
  CI: "Côte d'Ivoire", CK: "Cook Islands", CL: "Chile", CM: "Cameroon", CN: "China", CO: "Colombia",
  CR: "Costa Rica", CU: "Cuba", CV: "Cabo Verde", CW: "Curaçao", CX: "Christmas Island",
  CY: "Cyprus", CZ: "Czechia", DE: "Germany", DJ: "Djibouti", DK: "Denmark", DM: "Dominica",
  DO: "Dominican Republic", DZ: "Algeria", EC: "Ecuador", EE: "Estonia", EG: "Egypt",
  EH: "Western Sahara", ER: "Eritrea", ES: "Spain", ET: "Ethiopia", FI: "Finland", FJ: "Fiji",
  FK: "Falkland Islands", FM: "Micronesia", FO: "Faroe Islands", FR: "France", GA: "Gabon",
  GB: "United Kingdom", GD: "Grenada", GE: "Georgia", GF: "French Guiana", GG: "Guernsey",
  GH: "Ghana", GI: "Gibraltar", GL: "Greenland", GM: "Gambia", GN: "Guinea", GP: "Guadeloupe",
  GQ: "Equatorial Guinea", GR: "Greece", GS: "South Georgia", GT: "Guatemala", GU: "Guam",
  GW: "Guinea-Bissau", GY: "Guyana", HK: "Hong Kong", HN: "Honduras", HR: "Croatia", HT: "Haiti",
  HU: "Hungary", ID: "Indonesia", IE: "Ireland", IL: "Israel", IM: "Isle of Man", IN: "India",
  IO: "British Indian Ocean Territory", IQ: "Iraq", IR: "Iran", IS: "Iceland", IT: "Italy",
  JE: "Jersey", JM: "Jamaica", JO: "Jordan", JP: "Japan", KE: "Kenya", KG: "Kyrgyzstan",
  KH: "Cambodia", KI: "Kiribati", KM: "Comoros", KN: "Saint Kitts and Nevis", KP: "North Korea",
  KR: "South Korea", KW: "Kuwait", KY: "Cayman Islands", KZ: "Kazakhstan", LA: "Laos",
  LB: "Lebanon", LC: "Saint Lucia", LI: "Liechtenstein", LK: "Sri Lanka", LR: "Liberia",
  LS: "Lesotho", LT: "Lithuania", LU: "Luxembourg", LV: "Latvia", LY: "Libya", MA: "Morocco",
  MC: "Monaco", MD: "Moldova", ME: "Montenegro", MF: "Saint Martin", MG: "Madagascar",
  MH: "Marshall Islands", MK: "North Macedonia", ML: "Mali", MM: "Myanmar", MN: "Mongolia",
  MO: "Macao", MP: "Northern Mariana Islands", MQ: "Martinique", MR: "Mauritania", MS: "Montserrat",
  MT: "Malta", MU: "Mauritius", MV: "Maldives", MW: "Malawi", MX: "Mexico", MY: "Malaysia",
  MZ: "Mozambique", NA: "Namibia", NC: "New Caledonia", NE: "Niger", NF: "Norfolk Island",
  NG: "Nigeria", NI: "Nicaragua", NL: "Netherlands", NO: "Norway", NP: "Nepal", NR: "Nauru",
  NU: "Niue", NZ: "New Zealand", OM: "Oman", PA: "Panama", PE: "Peru", PF: "French Polynesia",
  PG: "Papua New Guinea", PH: "Philippines", PK: "Pakistan", PL: "Poland", PM: "Saint Pierre and Miquelon",
  PN: "Pitcairn", PR: "Puerto Rico", PS: "Palestine", PT: "Portugal", PW: "Palau", PY: "Paraguay",
  QA: "Qatar", RE: "Réunion", RO: "Romania", RS: "Serbia", RU: "Russia", RW: "Rwanda",
  SA: "Saudi Arabia", SB: "Solomon Islands", SC: "Seychelles", SD: "Sudan", SE: "Sweden",
  SG: "Singapore", SH: "Saint Helena", SI: "Slovenia", SJ: "Svalbard and Jan Mayen", SK: "Slovakia",
  SL: "Sierra Leone", SM: "San Marino", SN: "Senegal", SO: "Somalia", SR: "Suriname", SS: "South Sudan",
  ST: "São Tomé and Príncipe", SV: "El Salvador", SX: "Sint Maarten", SY: "Syria", SZ: "Eswatini",
  TC: "Turks and Caicos Islands", TD: "Chad", TF: "French Southern Territories", TG: "Togo",
  TH: "Thailand", TJ: "Tajikistan", TK: "Tokelau", TL: "Timor-Leste", TM: "Turkmenistan",
  TN: "Tunisia", TO: "Tonga", TR: "Turkey", TT: "Trinidad and Tobago", TV: "Tuvalu", TW: "Taiwan",
  TZ: "Tanzania", UA: "Ukraine", UG: "Uganda", UM: "U.S. Minor Outlying Islands", US: "United States",
  UY: "Uruguay", UZ: "Uzbekistan", VA: "Vatican City", VC: "Saint Vincent and the Grenadines",
  VE: "Venezuela", VG: "British Virgin Islands", VI: "U.S. Virgin Islands", VN: "Vietnam",
  VU: "Vanuatu", WF: "Wallis and Futuna", WS: "Samoa", XK: "Kosovo", YE: "Yemen",
  YT: "Mayotte", ZA: "South Africa", ZM: "Zambia", ZW: "Zimbabwe",
};

async function download(url, dest) {
  if (existsSync(dest)) {
    console.log(`  cached: ${dest}`);
    return;
  }
  console.log(`  downloading ${url}`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  await pipeline(res.body, createWriteStream(dest));
}

function unzip(zipPath, outDir) {
  mkdirSync(outDir, { recursive: true });
  execFileSync("unzip", ["-o", zipPath, "-d", outDir], { stdio: "pipe" });
}

// --- Cities -----------------------------------------------------------------

async function generateCities() {
  const zipPath = join(CACHE, "cities15000.zip");
  await download("https://download.geonames.org/export/dump/cities15000.zip", zipPath);

  const extractDir = join(CACHE, "cities15000");
  unzip(zipPath, extractDir);
  const txtPath = join(extractDir, "cities15000.txt");
  const text = readFileSync(txtPath, "utf8");

  const MIN_POP = 100000;
  const cities = [];
  const seen = new Set();

  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    const cols = line.split("\t");
    // geonameid name asciiname alternatenames lat lon fclass fcode cc ... pop elev dem tz
    const name = cols[1];
    const ascii = cols[2];
    const lat = parseFloat(cols[4]);
    const lon = parseFloat(cols[5]);
    const cc = cols[8];
    const pop = parseInt(cols[14], 10) || 0;
    const tz = cols[17];
    if (!name || !tz || !cc || Number.isNaN(lat) || Number.isNaN(lon)) continue;
    if (pop < MIN_POP) continue;

    const key = `${ascii.toLowerCase()}|${cc}`;
    if (seen.has(key)) continue;
    seen.add(key);

    cities.push({
      name: ascii || name,
      country: COUNTRY_NAMES[cc] || cc,
      cc,
      lat: Math.round(lat * 10000) / 10000,
      lon: Math.round(lon * 10000) / 10000,
      tz,
      pop,
    });
  }

  // Prefer larger cities; keep a manageable set (~2000–3500)
  cities.sort((a, b) => b.pop - a.pop);
  const capped = cities.slice(0, 3000).map(({ pop, cc, ...rest }) => rest);
  capped.sort((a, b) => a.name.localeCompare(b.name) || a.country.localeCompare(b.country));

  const out = `// Auto-generated by tools/generate_data.mjs — do not edit by hand.
// Source: GeoNames cities15000 (CC BY 4.0), filtered to pop >= ${MIN_POP}, top ${capped.length} by population.
window.CITIES = ${JSON.stringify(capped)};
`;
  writeFileSync(join(DATA, "cities.js"), out);
  console.log(`  wrote data/cities.js (${capped.length} cities)`);
}

// --- World map --------------------------------------------------------------

function douglasPeucker(points, epsilon) {
  if (points.length < 3) return points;
  let maxDist = 0;
  let index = 0;
  const end = points.length - 1;
  const [ax, ay] = points[0];
  const [bx, by] = points[end];
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;

  for (let i = 1; i < end; i++) {
    const [px, py] = points[i];
    let dist;
    if (len2 === 0) {
      dist = (px - ax) ** 2 + (py - ay) ** 2;
    } else {
      let t = ((px - ax) * dx + (py - ay) * dy) / len2;
      t = Math.max(0, Math.min(1, t));
      const qx = ax + t * dx;
      const qy = ay + t * dy;
      dist = (px - qx) ** 2 + (py - qy) ** 2;
    }
    if (dist > maxDist) {
      maxDist = dist;
      index = i;
    }
  }

  if (Math.sqrt(maxDist) > epsilon) {
    const left = douglasPeucker(points.slice(0, index + 1), epsilon);
    const right = douglasPeucker(points.slice(index), epsilon);
    return left.slice(0, -1).concat(right);
  }
  return [points[0], points[end]];
}

function ringToPath(ring, width, height) {
  // Equirectangular: lon -180..180 → 0..width, lat 90..-90 → 0..height
  const pts = ring.map(([lon, lat]) => [
    ((lon + 180) / 360) * width,
    ((90 - lat) / 180) * height,
  ]);
  const simplified = douglasPeucker(pts, 0.8);
  if (simplified.length < 3) return "";
  let d = `M${simplified[0][0].toFixed(1)},${simplified[0][1].toFixed(1)}`;
  for (let i = 1; i < simplified.length; i++) {
    d += `L${simplified[i][0].toFixed(1)},${simplified[i][1].toFixed(1)}`;
  }
  return d + "Z";
}

function extractRings(geom) {
  const rings = [];
  if (!geom) return rings;
  if (geom.type === "Polygon") {
    for (const ring of geom.coordinates) rings.push(ring);
  } else if (geom.type === "MultiPolygon") {
    for (const poly of geom.coordinates) {
      for (const ring of poly) rings.push(ring);
    }
  }
  return rings;
}

async function generateWorld() {
  // Natural Earth 110m land — hosted mirror as GeoJSON
  const geojsonUrl =
    "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_land.geojson";
  const geoPath = join(CACHE, "ne_110m_land.geojson");
  await download(geojsonUrl, geoPath);

  const geo = JSON.parse(readFileSync(geoPath, "utf8"));
  const WIDTH = 1000;
  const HEIGHT = 500;
  const paths = [];

  for (const feature of geo.features) {
    for (const ring of extractRings(feature.geometry)) {
      // Skip tiny rings (islands smaller than ~few degrees)
      if (ring.length < 4) continue;
      const path = ringToPath(ring, WIDTH, HEIGHT);
      if (path) paths.push(path);
    }
  }

  const out = `// Auto-generated by tools/generate_data.mjs — do not edit by hand.
// Source: Natural Earth 110m land (public domain), equirectangular projection.
// ViewBox: 0 0 ${WIDTH} ${HEIGHT}  (lon -180..180, lat 90..-90)
window.WORLD = {
  width: ${WIDTH},
  height: ${HEIGHT},
  paths: ${JSON.stringify(paths)}
};
`;
  writeFileSync(join(DATA, "world.js"), out);
  console.log(`  wrote data/world.js (${paths.length} paths)`);
}

async function main() {
  console.log("Generating cities…");
  await generateCities();
  console.log("Generating world map…");
  await generateWorld();
  console.log("Done.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
