/**
 * Local verification agents for anonymous Contribute submissions.
 * They triage only — never promote into heritage_sites.
 */
const fs = require("fs");
const path = require("path");

const CLUSTERING_URL = process.env.CLUSTERING_URL || "http://localhost:8177";

const LICENSES_OK = new Set(["cc0", "cc-by", "cc-by-sa", "own-work"]);
const LICENSE_REJECT = "found-online";

/** Loose country boxes used by the geo agent (not legal borders). */
const COUNTRY_BOXES = {
  Jordan: [29.1, 33.5, 34.8, 39.4],
  India: [6.5, 35.7, 68.0, 97.5],
  China: [18.0, 54.0, 73.0, 135.1],
  Italy: [36.5, 47.2, 6.5, 18.6],
  Egypt: [22.0, 31.8, 24.6, 37.0],
  Spain: [27.5, 44.0, -18.5, 5.0],
  Greece: [34.7, 41.8, 19.3, 29.7],
  Tunisia: [30.2, 37.6, 7.5, 11.7],
  Germany: [47.2, 55.1, 5.8, 15.1],
  Tanzania: [-11.8, -0.9, 29.3, 40.5],
  Libya: [19.5, 33.2, 9.3, 25.2],
  "South Africa": [-35.0, -22.1, 16.4, 33.0],
  Morocco: [27.6, 35.9, -13.2, -1.0],
  France: [41.3, 51.2, -5.2, 9.7],
  Ireland: [51.3, 55.5, -10.8, -5.3],
  "United Kingdom": [49.8, 60.9, -8.7, 1.8],
  Ethiopia: [3.4, 15.0, 32.9, 48.0],
  Mali: [10.1, 25.0, -12.3, 4.3],
  Austria: [46.3, 49.1, 9.4, 17.2],
  Zimbabwe: [-22.5, -15.6, 25.2, 33.1],
  Nepal: [26.3, 30.5, 80.0, 88.3],
  Peru: [-18.4, -0.0, -81.4, -68.6],
  Mexico: [14.5, 32.8, -118.5, -86.5],
  Turkey: [35.8, 42.3, 25.6, 44.9],
  Iran: [25.0, 39.8, 44.0, 63.6],
  Cambodia: [10.3, 14.8, 102.3, 107.7],
  Indonesia: [-11.1, 6.2, 94.9, 141.1],
  Japan: [24.0, 46.2, 122.9, 146.0],
};

function agent(id, ok, notes, data = {}) {
  return { id, ok: !!ok, notes: String(notes || ""), data };
}

function norm(s) {
  return String(s || "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function levenshtein(a, b) {
  const s = norm(a);
  const t = norm(b);
  if (!s || !t) return 1;
  const m = [];
  for (let i = 0; i <= s.length; i++) {
    m[i] = [i];
    for (let j = 1; j <= t.length; j++) {
      if (i === 0) m[0][j] = j;
      else {
        const cost = s[i - 1] === t[j - 1] ? 0 : 1;
        m[i][j] = Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + cost);
      }
    }
  }
  const dist = m[s.length][t.length];
  return dist / Math.max(s.length, t.length);
}

function similarity(a, b) {
  return 1 - levenshtein(a, b);
}

function closestVocab(value, options) {
  const v = String(value || "").trim();
  if (!v || !options?.length) return { value: v, mapped: false };
  const exact = options.find((o) => norm(o) === norm(v));
  if (exact) return { value: exact, mapped: true, how: "exact" };
  const contained = options.find(
    (o) => norm(o).includes(norm(v)) || norm(v).includes(norm(o))
  );
  if (contained) return { value: contained, mapped: true, how: "contains" };
  let best = options[0];
  let bestScore = 0;
  for (const o of options) {
    const sc = similarity(v, o);
    if (sc > bestScore) {
      bestScore = sc;
      best = o;
    }
  }
  if (bestScore >= 0.72) return { value: best, mapped: true, how: "fuzzy", score: bestScore };
  return { value: v, mapped: false };
}

function isHttpUrl(url) {
  try {
    const u = new URL(String(url || ""));
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

function intakeAgent(row) {
  const fails = [];
  if (row.kind === "new_site") {
    if (!String(row.name || "").trim()) fails.push("missing name");
    if (!String(row.country || "").trim()) fails.push("missing country");
    if (!String(row.civilization || "").trim()) fails.push("missing civilization");
    if (!String(row.architecture_style || "").trim()) fails.push("missing architecture style");
    if (!String(row.material || "").trim()) fails.push("missing material");
    if (!row.photo_path || !fs.existsSync(row.photo_path)) fails.push("missing photo");
    if (row.latitude == null || row.longitude == null) fails.push("missing latitude/longitude");
  } else {
    if (!String(row.target_site || "").trim()) fails.push("missing target site");
    if (!String(row.field_name || "").trim()) fails.push("missing field");
    if (!String(row.proposed_value || "").trim()) fails.push("missing proposed value");
  }
  if (!isHttpUrl(row.source_url)) fails.push("source URL must be http(s)");
  const lic = String(row.photo_license || "").trim();
  if (row.kind === "new_site") {
    if (lic === LICENSE_REJECT) fails.push("photo marked found-online (not allowed)");
    if (lic && !LICENSES_OK.has(lic) && lic !== LICENSE_REJECT) fails.push("unknown photo license");
    if (!lic) fails.push("missing photo license");
  }
  const why = String(row.why_belongs || "").trim();
  if (why.length < 20) fails.push("write a short reason (20+ characters)");
  return agent("intake", fails.length === 0, fails.length ? fails.join("; ") : "Schema complete", {
    fails,
  });
}

async function identityAgent(row, liveNames, pendingNames) {
  const name = row.kind === "new_site" ? row.name : row.target_site;
  const liveHits = (liveNames || [])
    .map((n) => ({ name: n, score: similarity(name, n) }))
    .filter((x) => x.score >= 0.78)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);
  const pendingHits = (pendingNames || [])
    .filter((n) => n && n !== name)
    .map((n) => ({ name: n, score: similarity(name, n) }))
    .filter((x) => x.score >= 0.85)
    .slice(0, 3);

  if (row.kind === "improvement") {
    const exists = (liveNames || []).some((n) => norm(n) === norm(name));
    return agent(
      "identity",
      exists,
      exists ? "Target is in the live corpus" : "Target site is not in the live n=49 corpus",
      { liveHits }
    );
  }

  const exact = (liveNames || []).some((n) => norm(n) === norm(name));
  const near = liveHits.filter((x) => x.score >= 0.9);
  const ok = !exact;
  let notes = "No exact live duplicate";
  if (exact) notes = `Exact live duplicate of ${liveHits[0]?.name || name}`;
  else if (near.length) notes = `Very similar to live site ${near[0].name}`;
  else if (pendingHits.length) notes = `Similar pending proposal ${pendingHits[0].name}`;
  return agent("identity", ok, notes, { exact, liveHits, pendingHits });
}

function stripHtml(html) {
  return String(html || "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .slice(0, 80000);
}

async function groundingAgent(row) {
  const url = String(row.source_url || "");
  if (!isHttpUrl(url)) {
    return agent("grounding", false, "No fetchable source URL", {});
  }
  const needles = [row.name, row.target_site, row.country, row.proposed_value]
    .filter(Boolean)
    .map((s) => String(s).trim())
    .filter((s) => s.length >= 3);
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 9000);
    const res = await fetch(url, {
      signal: ctrl.signal,
      redirect: "follow",
      headers: { "User-Agent": "vHeritage-ContributeBot/1.0 (local verification)" },
    });
    clearTimeout(t);
    if (!res.ok) {
      return agent("grounding", false, `Source responded HTTP ${res.status}`, { status: res.status });
    }
    const html = await res.text();
    const text = stripHtml(html).toLowerCase();
    const hits = needles.filter((n) => text.includes(n.toLowerCase()));
    const nameHit = needles.slice(0, 1).some((n) => text.includes(n.toLowerCase()));
    const ok = hits.length >= 1 && (row.kind === "improvement" || nameHit || hits.length >= 2);
    return agent(
      "grounding",
      ok,
      ok
        ? `Source page mentions: ${hits.slice(0, 4).join(", ")}`
        : "Source page did not clearly mention the site or claim — need a UNESCO / museum / academic URL",
      { hits: hits.slice(0, 8), status: res.status, host: new URL(url).host }
    );
  } catch (err) {
    return agent("grounding", false, `Could not fetch source (${err.message || err})`, {});
  }
}

function geoAgent(row) {
  if (row.kind === "improvement" && row.field_name !== "latitude" && row.field_name !== "longitude") {
    return agent("geo", true, "Not a coordinate change", { skipped: true });
  }
  const lat = Number(
    row.kind === "improvement" && row.field_name === "latitude" ? row.proposed_value : row.latitude
  );
  const lon = Number(
    row.kind === "improvement" && row.field_name === "longitude" ? row.proposed_value : row.longitude
  );
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    return agent("geo", false, "Latitude/longitude missing or not numeric", {});
  }
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) {
    return agent("geo", false, "Coordinates out of range", { lat, lon });
  }
  if (Math.abs(lat) < 0.05 && Math.abs(lon) < 0.05) {
    return agent("geo", false, "Coordinates look like Null Island (0,0) — likely fake", { lat, lon });
  }
  const box = COUNTRY_BOXES[String(row.country || "").trim()];
  if (!box) {
    return agent("geo", true, "Country has no boxed check; coords look numeric", {
      lat,
      lon,
      unknown_country: true,
    });
  }
  const [s, n, w, e] = box;
  const pad = 1.2;
  const inside = lat >= s - pad && lat <= n + pad && lon >= w - pad && lon <= e + pad;
  return agent(
    "geo",
    inside,
    inside ? "Coords sit inside a loose box for the claimed country" : "Coords do not match the claimed country",
    { lat, lon, country: row.country }
  );
}

async function visionAgent(row) {
  if (row.kind === "improvement" && !row.photo_path) {
    return agent("vision", true, "No new photo on this improvement", { skipped: true });
  }
  if (!row.photo_path || !fs.existsSync(row.photo_path)) {
    return agent("vision", false, "Photo file missing", {});
  }
  try {
    const buf = fs.readFileSync(row.photo_path);
    const b64 = buf.toString("base64");
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 20000);
    const res = await fetch(`${CLUSTERING_URL}/api/multimodal-search-image`, {
      method: "POST",
      signal: ctrl.signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ image_base64: b64, top_k: 5 }),
    });
    clearTimeout(t);
    const data = await res.json().catch(() => ({}));
    const results = Array.isArray(data.results) ? data.results : [];
    const top = results[0];
    if (data.error && !results.length) {
      return agent("vision", true, `CLIP skipped (${data.error}) — clustering may be offline`, {
        skipped: true,
        error: data.error,
      });
    }
    const claimed = row.kind === "new_site" ? row.name : row.target_site;
    const same =
      top && claimed && similarity(top.name || top.site_name || "", claimed) >= 0.8;
    const score = Number(top?.heritage_similarity ?? top?.visual_similarity ?? 0);
    if (row.kind === "new_site" && same && score >= 0.55) {
      return agent(
        "vision",
        true,
        `Photo looks like live site ${top.name || claimed} — possible duplicate, not a new site`,
        { results: results.slice(0, 3), duplicate_visual: true }
      );
    }
    const looksHeritage = results.length > 0;
    return agent(
      "vision",
      looksHeritage,
      looksHeritage
        ? `CLIP nearest archive sites: ${results
            .slice(0, 3)
            .map((r) => r.name)
            .join(", ")}`
        : "Photo did not match heritage-like archive images (or clustering is cold)",
      { results: results.slice(0, 5), duplicate_visual: false }
    );
  } catch (err) {
    return agent("vision", true, `CLIP unreachable (${err.message || err}) — not auto-rejecting`, {
      skipped: true,
    });
  }
}

function normalizeAgent(row, vocab) {
  const fields = [
    "country",
    "continent",
    "era",
    "civilization",
    "religion",
    "architecture_style",
    "material",
    "preservation",
    "popularity",
  ];
  const mapped = {};
  const notes = [];
  for (const f of fields) {
    const raw = row[f];
    if (!raw) continue;
    const hit = closestVocab(raw, vocab[f] || []);
    mapped[f] = hit;
    if (hit.mapped && hit.value !== raw) notes.push(`${f}: "${raw}" → "${hit.value}"`);
  }
  return agent(
    "normalize",
    true,
    notes.length ? notes.join("; ") : "Kept submitter wording; close vocab matches recorded",
    { mapped }
  );
}

function summarizeAgents(row, agents) {
  const by = Object.fromEntries(agents.map((a) => [a.id, a]));
  const reasons = [];
  const visionDup = by.vision?.data?.duplicate_visual;
  if (!by.intake?.ok) reasons.push(`intake: ${by.intake.notes}`);
  if (by.identity && !by.identity.ok) reasons.push(`identity: ${by.identity.notes}`);
  if (visionDup) reasons.push("vision: photo matches an existing live site");
  if (by.geo && !by.geo.ok && !by.geo.data?.skipped) reasons.push(`geo: ${by.geo.notes}`);

  const licenseBad = String(row.photo_license || "") === LICENSE_REJECT;
  if (licenseBad) reasons.push("license: found-online photos are rejected");

  let recommendation = "needs_human";
  if (reasons.length || licenseBad) {
    recommendation = "rejected";
  } else if (by.grounding && !by.grounding.ok) {
    recommendation = "needs_sources";
    reasons.push(`grounding: ${by.grounding.notes}`);
  } else {
    reasons.push("Agents found no hard reject. A human may send it to Contributions — never auto-merge into n=49.");
  }

  const public_summary =
    recommendation === "rejected"
      ? `Rejected in triage: ${reasons[0]}`
      : recommendation === "needs_sources"
        ? "Waiting for a clearer UNESCO / museum / academic source."
        : "Queued for curator review. Not in the research corpus yet.";

  return { recommendation, reasons, public_summary };
}

async function runVerificationPipeline(row, ctx) {
  const agents = [];
  agents.push(intakeAgent(row));
  agents.push(await identityAgent(row, ctx.liveNames || [], ctx.pendingNames || []));
  agents.push(await groundingAgent(row));
  agents.push(geoAgent(row));
  agents.push(await visionAgent(row));
  agents.push(normalizeAgent(row, ctx.vocab || {}));
  const summary = summarizeAgents(row, agents);
  return {
    ran_at: new Date().toISOString(),
    agents,
    ...summary,
  };
}

function slugify(name) {
  return String(name || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function csvCell(s) {
  const t = String(s ?? "");
  if (/[",\n\r]/.test(t)) return `"${t.replace(/"/g, '""')}"`;
  return t;
}

function parseCsv(text) {
  const lines = [];
  let row = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === ",") {
      row.push(cur);
      cur = "";
    } else if (c === "\n") {
      row.push(cur.replace(/\r$/, ""));
      lines.push(row);
      row = [];
      cur = "";
    } else cur += c;
  }
  if (cur.length || row.length) {
    row.push(cur.replace(/\r$/, ""));
    lines.push(row);
  }
  if (!lines.length) return [];
  const headers = lines[0];
  return lines.slice(1).filter((r) => r.some((c) => String(c).trim())).map((r) => {
    const o = {};
    headers.forEach((h, i) => {
      o[h] = r[i] ?? "";
    });
    return o;
  });
}

const CSV_MAP = {
  name: "Name",
  country: "Country",
  continent: "Continent",
  era: "Era",
  year_midpoint: "Year(midpoint)",
  civilization: "Civilization",
  religion: "Religion",
  architecture_style: "Architecture Style",
  material: "Material",
  structure: "Structure",
  area_m2: "Area(m2)",
  preservation: "Preservation",
  popularity: "Popularity",
};

const CSV_HEADERS = [
  "Name",
  "Country",
  "Continent",
  "Era",
  "Year(midpoint)",
  "Civilization",
  "Religion",
  "Architecture Style",
  "Material",
  "Structure",
  "Area(m2)",
  "Preservation",
  "Popularity",
];

function proposeCsvRow(row) {
  return {
    Name: row.name,
    Country: row.country,
    Continent: row.continent,
    Era: row.era,
    "Year(midpoint)": row.year_midpoint,
    Civilization: row.civilization,
    Religion: row.religion,
    "Architecture Style": row.architecture_style,
    Material: row.material,
    Structure: row.structure,
    "Area(m2)": row.area_m2,
    Preservation: row.preservation,
    Popularity: row.popularity,
  };
}

function writeCsvFile(csvPath, objects) {
  const lines = [CSV_HEADERS.join(",")];
  for (const o of objects) {
    lines.push(CSV_HEADERS.map((h) => csvCell(o[h])).join(","));
  }
  fs.writeFileSync(csvPath, `${lines.join("\n")}\n`, "utf8");
}

function appendOrUpdateMainCsv(csvPath, row, kind) {
  const raw = fs.readFileSync(csvPath, "utf8");
  const rows = parseCsv(raw);
  if (kind === "improvement") {
    const target = String(row.target_site || "").trim();
    const csvCol = CSV_MAP[row.field_name];
    let changed = false;
    for (const r of rows) {
      if (String(r.Name || "").trim() === target && csvCol) {
        r[csvCol] = row.proposed_value;
        changed = true;
      }
    }
    if (!changed) throw new Error(`No CSV row named ${target}`);
    writeCsvFile(csvPath, rows);
    return;
  }
  if (rows.some((r) => norm(r.Name) === norm(row.name))) {
    throw new Error("Name already in heritage_sites_v2.csv");
  }
  const rec = proposeCsvRow(row);
  const line = CSV_HEADERS.map((h) => csvCell(rec[h])).join(",");
  const prefix = raw.endsWith("\n") ? "" : "\n";
  fs.appendFileSync(csvPath, `${prefix}${line}\n`);
}

function appendCandidate(candPath, row, verifiedBy) {
  const exists = fs.existsSync(candPath);
  const extra = [
    ...CSV_HEADERS,
    "SourceURL",
    "ImageSlug",
    "Latitude",
    "Longitude",
    "VerifiedBy",
  ];
  const rec = {
    ...proposeCsvRow(row),
    SourceURL: row.source_url,
    ImageSlug: slugify(row.name),
    Latitude: row.latitude,
    Longitude: row.longitude,
    VerifiedBy: verifiedBy || "curator",
  };
  if (!exists || !String(fs.readFileSync(candPath, "utf8")).trim()) {
    fs.mkdirSync(path.dirname(candPath), { recursive: true });
    const line =
      extra.join(",") +
      "\n" +
      extra.map((h) => csvCell(rec[h])).join(",") +
      "\n";
    fs.writeFileSync(candPath, line, "utf8");
    return;
  }
  fs.appendFileSync(candPath, extra.map((h) => csvCell(rec[h])).join(",") + "\n");
}

module.exports = {
  runVerificationPipeline,
  slugify,
  csvCell,
  appendOrUpdateMainCsv,
  appendCandidate,
  CSV_MAP,
  LICENSES_OK,
};
