const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const {
  runVerificationPipeline,
} = require("./contribute_agents");

const PHOTO_DIR = path.join(__dirname, "data", "submissions");

const CHALLENGES = new Map();
const RATE = new Map();
const CHALLENGE_TTL_MS = 10 * 60 * 1000;
const RATE_WINDOW_MS = 60 * 60 * 1000;
const RATE_MAX = 5;

const ALLOWED_FIELDS = new Set([
  "name",
  "country",
  "continent",
  "era",
  "year_midpoint",
  "civilization",
  "religion",
  "architecture_style",
  "material",
  "structure",
  "area_m2",
  "preservation",
  "popularity",
  "latitude",
  "longitude",
  "description",
]);

const DDL = `
CREATE TABLE IF NOT EXISTS site_submissions (
  id UUID PRIMARY KEY,
  kind TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  name TEXT,
  country TEXT,
  continent TEXT,
  era TEXT,
  year_midpoint TEXT,
  civilization TEXT,
  religion TEXT,
  architecture_style TEXT,
  material TEXT,
  structure TEXT,
  area_m2 TEXT,
  preservation TEXT,
  popularity TEXT,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  source_url TEXT,
  photo_license TEXT,
  why_belongs TEXT,
  contact_email TEXT,
  target_site TEXT,
  field_name TEXT,
  proposed_value TEXT,
  ip_hash TEXT,
  photo_path TEXT,
  agent_report JSONB,
  public_summary TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  reviewed_at TIMESTAMPTZ,
  reviewed_note TEXT
);
`;

function clientIp(req) {
  const xf = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
  return xf || req.socket?.remoteAddress || "";
}

function ipHash(ip) {
  return crypto.createHash("sha256").update(String(ip || "")).digest("hex").slice(0, 24);
}

function isLocalhost(req) {
  const ip = clientIp(req).replace("::ffff:", "");
  return ip === "127.0.0.1" || ip === "::1" || ip === "localhost" || ip === "";
}

function contributeSecret() {
  return String(process.env.CONTRIBUTE_SECRET || "").trim();
}

function canReview(req) {
  const secret = contributeSecret();
  const sent = String(req.headers["x-contribute-secret"] || req.body?.secret || "").trim();
  if (secret) return sent === secret;
  return isLocalhost(req);
}

function pruneMaps() {
  const now = Date.now();
  for (const [k, v] of CHALLENGES) if (now - v.ts > CHALLENGE_TTL_MS) CHALLENGES.delete(k);
  for (const [k, ts] of RATE) {
    RATE.set(
      k,
      ts.filter((t) => now - t < RATE_WINDOW_MS)
    );
    if (!RATE.get(k).length) RATE.delete(k);
  }
}

function overRate(ip) {
  pruneMaps();
  const h = ipHash(ip);
  const hits = RATE.get(h) || [];
  if (hits.length >= RATE_MAX) return true;
  hits.push(Date.now());
  RATE.set(h, hits);
  return false;
}

function savePhoto(id, imageBase64) {
  if (!imageBase64) return null;
  let raw = String(imageBase64);
  if (raw.includes(",")) raw = raw.split(",", 1)[1];
  const buf = Buffer.from(raw, "base64");
  if (buf.length < 80) throw new Error("Photo too small");
  if (buf.length > 4.5 * 1024 * 1024) throw new Error("Photo must be under 4.5 MB");
  fs.mkdirSync(PHOTO_DIR, { recursive: true });
  const dest = path.join(PHOTO_DIR, `${id}.jpg`);
  fs.writeFileSync(dest, buf);
  return dest;
}

function publicRow(row) {
  return {
    id: row.id,
    kind: row.kind,
    status: row.status,
    name: row.kind === "new_site" ? row.name : row.target_site,
    country: row.country,
    created_at: row.created_at,
    public_summary: row.public_summary,
    field_name: row.field_name,
  };
}

async function loadVocab(db) {
  const cols = [
    ["country", "country"],
    ["continent", "continent"],
    ["era", "era"],
    ["civilization", "civilization"],
    ["religion", "religion"],
    ["architecture_style", "architecture_style"],
    ["material", "material"],
    ["preservation", "preservation"],
    ["popularity", "popularity"],
  ];
  const vocab = {};
  for (const [key, col] of cols) {
    try {
      const r = await db.query(
        `SELECT DISTINCT TRIM(${col}::text) AS v FROM heritage_sites
         WHERE ${col} IS NOT NULL AND TRIM(${col}::text) <> '' ORDER BY 1 LIMIT 80`
      );
      vocab[key] = r.rows.map((x) => x.v);
    } catch {
      vocab[key] = [];
    }
  }
  return vocab;
}

async function loadLiveNames(db) {
  const r = await db.query(`SELECT name FROM heritage_sites WHERE name IS NOT NULL`);
  return r.rows.map((x) => x.name);
}

async function verifyOne(db, id) {
  const got = await db.query(`SELECT * FROM site_submissions WHERE id = $1`, [id]);
  if (!got.rowCount) return null;
  const row = got.rows[0];
  if (["accepted", "rejected"].includes(row.status)) return row;

  const vocab = await loadVocab(db);
  const liveNames = await loadLiveNames(db);
  const pend = await db.query(
    `SELECT name, target_site FROM site_submissions
     WHERE id <> $1 AND status NOT IN ('rejected','accepted')`,
    [id]
  );
  const pendingNames = pend.rows.map((x) => x.name || x.target_site).filter(Boolean);
  const report = await runVerificationPipeline(row, { vocab, liveNames, pendingNames });
  const status = report.recommendation;
  await db.query(
    `UPDATE site_submissions
     SET status = $2, agent_report = $3::jsonb, public_summary = $4
     WHERE id = $1`,
    [id, status, JSON.stringify(report), report.public_summary]
  );
  return { ...row, status, agent_report: report, public_summary: report.public_summary };
}

function gallerySite(row) {
  let source_host = null;
  try {
    source_host = new URL(row.source_url).host;
  } catch {
    /* ignore */
  }
  return {
    id: row.id,
    kind: row.kind,
    name: row.kind === "new_site" ? row.name : row.target_site,
    country: row.country,
    continent: row.continent,
    era: row.era,
    year_midpoint: row.year_midpoint,
    civilization: row.civilization,
    religion: row.religion,
    architecture_style: row.architecture_style,
    material: row.material,
    structure: row.structure,
    area_m2: row.area_m2,
    preservation: row.preservation,
    popularity: row.popularity,
    latitude: row.latitude,
    longitude: row.longitude,
    why_belongs: row.why_belongs,
    photo_license: row.photo_license,
    source_host,
    source_url: row.source_url,
    photo_url: `/api/contribute/${row.id}/photo`,
    has_photo: Boolean(row.photo_path),
    field_name: row.field_name,
    proposed_value: row.proposed_value,
    target_site: row.target_site,
    accepted_at: row.reviewed_at || row.created_at,
    public_summary: row.public_summary,
    community: true,
    corpus: "contributions",
  };
}

function registerContributeRoutes(app, db) {
  let ready = false;
  async function ensure() {
    if (ready) return;
    await db.query(DDL);
    fs.mkdirSync(PHOTO_DIR, { recursive: true });
    ready = true;
  }
  ensure().catch((e) => console.error("site_submissions table init failed", e.message));

  app.get("/api/contribute/vocab", async (_req, res) => {
    try {
      await ensure();
      const vocab = await loadVocab(db);
      res.json({
        vocab,
        licenses: [
          { id: "own-work", label: "I took this photo / I hold the rights" },
          { id: "cc0", label: "CC0 public domain" },
          { id: "cc-by", label: "CC BY" },
          { id: "cc-by-sa", label: "CC BY-SA" },
          { id: "found-online", label: "Found online (will be rejected)" },
        ],
        fields: [...ALLOWED_FIELDS],
        note: "Accepted rows appear only in Contributions. They never write heritage_sites (n=49).",
      });
    } catch (e) {
      res.status(500).json({ message: e.message });
    }
  });

  app.get("/api/contribute/challenge", (req, res) => {
    pruneMaps();
    const a = 2 + Math.floor(Math.random() * 8);
    const b = 2 + Math.floor(Math.random() * 8);
    const id = crypto.randomUUID();
    CHALLENGES.set(id, { answer: String(a + b), ts: Date.now() });
    res.json({
      challenge_id: id,
      question: `What is ${a} + ${b}?`,
    });
  });

  app.get("/api/contribute/queue", async (req, res) => {
    try {
      await ensure();
      const status = String(req.query.status || "").trim();
      const allowed = ["pending", "needs_human", "needs_sources", "rejected", "accepted"];
      let sql = `SELECT id, kind, status, name, country, target_site, field_name, public_summary, created_at
                 FROM site_submissions`;
      const params = [];
      if (status && allowed.includes(status)) {
        sql += ` WHERE status = $1`;
        params.push(status);
      }
      sql += ` ORDER BY created_at DESC LIMIT 100`;
      const r = await db.query(sql, params);
      res.json({ items: r.rows.map(publicRow) });
    } catch (e) {
      res.status(500).json({ message: e.message });
    }
  });

  app.get("/api/contribute/gallery", async (req, res) => {
    try {
      await ensure();
      const r = await db.query(
        `SELECT * FROM site_submissions
         WHERE status = 'accepted'
         ORDER BY COALESCE(reviewed_at, created_at) DESC
         LIMIT 200`
      );
      const sites = r.rows.filter((x) => x.kind === "new_site").map(gallerySite);
      const notes = r.rows.filter((x) => x.kind === "improvement").map(gallerySite);
      res.json({ sites, notes, corpus: "contributions" });
    } catch (e) {
      res.status(500).json({ message: e.message });
    }
  });

  app.get("/api/contribute/gallery/:id", async (req, res) => {
    try {
      await ensure();
      if (!/^[0-9a-f-]{36}$/i.test(req.params.id)) {
        return res.status(404).json({ message: "Not found" });
      }
      const r = await db.query(
        `SELECT * FROM site_submissions WHERE id = $1 AND status = 'accepted'`,
        [req.params.id]
      );
      if (!r.rowCount) return res.status(404).json({ message: "Not in Contributions" });
      res.json(gallerySite(r.rows[0]));
    } catch (e) {
      res.status(500).json({ message: e.message });
    }
  });

  app.get("/api/contribute/queue/:id", async (req, res) => {
    try {
      await ensure();
      if (!/^[0-9a-f-]{36}$/i.test(req.params.id)) {
        return res.status(404).json({ message: "Not found" });
      }
      const r = await db.query(`SELECT * FROM site_submissions WHERE id = $1`, [req.params.id]);
      if (!r.rowCount) return res.status(404).json({ message: "Not found" });
      const row = r.rows[0];
      const report = row.agent_report || {};
      res.json({
        ...publicRow(row),
        continent: row.continent,
        era: row.era,
        civilization: row.civilization,
        why_belongs: row.why_belongs,
        source_host: (() => {
          try {
            return new URL(row.source_url).host;
          } catch {
            return null;
          }
        })(),
        agent_recommendation: report.recommendation || null,
        agent_reasons: report.reasons || [],
        has_photo: Boolean(row.photo_path),
      });
    } catch (e) {
      res.status(500).json({ message: e.message });
    }
  });

  app.get("/api/contribute/:id/photo", async (req, res) => {
    try {
      await ensure();
      if (!/^[0-9a-f-]{36}$/i.test(req.params.id)) return res.status(404).end();
      const r = await db.query(`SELECT photo_path FROM site_submissions WHERE id = $1`, [
        req.params.id,
      ]);
      if (!r.rowCount || !r.rows[0].photo_path || !fs.existsSync(r.rows[0].photo_path)) {
        return res.status(404).end();
      }
      res.type("jpg").sendFile(path.resolve(r.rows[0].photo_path));
    } catch {
      res.status(404).end();
    }
  });

  async function handleSubmit(req, res, kind) {
    try {
      await ensure();
      const ip = clientIp(req);
      if (overRate(ip)) {
        return res.status(429).json({ message: "Too many proposals from this network. Try later." });
      }
      const body = req.body || {};
      if (String(body.website || body.company_website || "").trim()) {
        return res.status(201).json({
          id: crypto.randomUUID(),
          status: "pending",
          message: "Queued for verification. Live dataset does not change until accepted.",
        });
      }
      const ch = CHALLENGES.get(body.challenge_id);
      CHALLENGES.delete(body.challenge_id);
      if (!ch || String(body.challenge_answer || "").trim() !== ch.answer) {
        return res.status(400).json({ message: "Captcha failed — refresh the page and try again." });
      }
      if (Date.now() - ch.ts > CHALLENGE_TTL_MS) {
        return res.status(400).json({ message: "Captcha expired — refresh and try again." });
      }

      const id = crypto.randomUUID();
      let photoPath = null;
      if (body.image_base64) photoPath = savePhoto(id, body.image_base64);

      if (kind === "new_site") {
        if (!photoPath) return res.status(400).json({ message: "A site photo is required." });
        if (!String(body.name || "").trim()) return res.status(400).json({ message: "Name required" });
      } else {
        if (!ALLOWED_FIELDS.has(String(body.field_name || ""))) {
          return res.status(400).json({ message: "Unknown field to improve" });
        }
      }

      await db.query(
        `INSERT INTO site_submissions (
           id, kind, status, name, country, continent, era, year_midpoint, civilization,
           religion, architecture_style, material, structure, area_m2, preservation, popularity,
           latitude, longitude, source_url, photo_license, why_belongs, contact_email,
           target_site, field_name, proposed_value, ip_hash, photo_path, public_summary
         ) VALUES (
           $1,'${kind}','pending',$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26
         )`,
        [
          id,
          kind === "new_site" ? String(body.name || "").trim() : null,
          body.country || null,
          body.continent || null,
          body.era || null,
          body.year_midpoint || null,
          body.civilization || null,
          body.religion || null,
          body.architecture_style || null,
          body.material || null,
          body.structure || null,
          body.area_m2 || null,
          body.preservation || null,
          body.popularity || null,
          body.latitude !== "" && body.latitude != null ? Number(body.latitude) : null,
          body.longitude !== "" && body.longitude != null ? Number(body.longitude) : null,
          String(body.source_url || "").trim() || null,
          body.photo_license || null,
          String(body.why_belongs || body.reason || "").trim() || null,
          String(body.contact_email || "").trim() || null,
          kind === "improvement" ? String(body.target_site || "").trim() : null,
          kind === "improvement" ? body.field_name : null,
          kind === "improvement" ? String(body.proposed_value || "").trim() : null,
          ipHash(ip),
          photoPath,
          "Queued for verification. Live dataset does not change until accepted.",
        ]
      );

      setImmediate(() => {
        verifyOne(db, id).catch((e) => console.error("verify failed", id, e.message));
      });
      setTimeout(() => {
        verifyOne(db, id).catch(() => {});
      }, 45000);

      res.status(201).json({
        id,
        status: "pending",
        message: "Queued for verification. Live dataset does not change until accepted.",
        queue_url: `/contribute/queue`,
      });
    } catch (e) {
      console.error("contribute submit", e);
      res.status(500).json({ message: e.message || "Submit failed" });
    }
  }

  app.post("/api/contribute/sites", (req, res) => handleSubmit(req, res, "new_site"));
  app.post("/api/contribute/improvements", (req, res) => handleSubmit(req, res, "improvement"));

  app.get("/api/contribute/review/auth", (req, res) => {
    res.json({
      ok: canReview(req),
      needs_secret: Boolean(contributeSecret()),
      localhost: isLocalhost(req),
    });
  });

  app.get("/api/contribute/review/list", async (req, res) => {
    try {
      await ensure();
      if (!canReview(req)) return res.status(403).json({ message: "Curator only" });
      const r = await db.query(
        `SELECT * FROM site_submissions ORDER BY created_at DESC LIMIT 200`
      );
      res.json({
        items: r.rows.map((row) => ({
          ...publicRow(row),
          contact_email: row.contact_email,
          source_url: row.source_url,
          why_belongs: row.why_belongs,
          latitude: row.latitude,
          longitude: row.longitude,
          photo_license: row.photo_license,
          proposed_value: row.proposed_value,
          field_name: row.field_name,
          target_site: row.target_site,
          agent_report: row.agent_report,
          public_summary: row.public_summary,
          reviewed_note: row.reviewed_note,
        })),
      });
    } catch (e) {
      res.status(500).json({ message: e.message });
    }
  });

  app.post("/api/contribute/review/reverify", async (req, res) => {
    try {
      await ensure();
      if (!canReview(req)) return res.status(403).json({ message: "Curator only" });
      const r = await db.query(
        `SELECT id FROM site_submissions WHERE status IN ('pending','needs_human','needs_sources')`
      );
      const out = [];
      for (const row of r.rows) {
        out.push(await verifyOne(db, row.id));
      }
      res.json({ verified: out.length });
    } catch (e) {
      res.status(500).json({ message: e.message });
    }
  });

  app.post("/api/contribute/review/:id/reverify", async (req, res) => {
    try {
      await ensure();
      if (!canReview(req)) return res.status(403).json({ message: "Curator only" });
      const row = await verifyOne(db, req.params.id);
      if (!row) return res.status(404).json({ message: "Not found" });
      res.json({ id: req.params.id, status: row.status, agent_report: row.agent_report });
    } catch (e) {
      res.status(500).json({ message: e.message });
    }
  });

  app.post("/api/contribute/review/:id/decide", async (req, res) => {
    try {
      await ensure();
      if (!canReview(req)) return res.status(403).json({ message: "Curator only" });
      const action = String(req.body?.action || "").trim();
      const note = String(req.body?.note || "").trim();
      const got = await db.query(`SELECT * FROM site_submissions WHERE id = $1`, [req.params.id]);
      if (!got.rowCount) return res.status(404).json({ message: "Not found" });
      const row = got.rows[0];
      if (row.status === "accepted") {
        return res.status(400).json({ message: "Already accepted" });
      }
      if (action === "reject") {
        await db.query(
          `UPDATE site_submissions SET status='rejected', reviewed_at=NOW(), reviewed_note=$2,
           public_summary=$3 WHERE id=$1`,
          [row.id, note, note || "Rejected by curator."]
        );
        return res.json({ id: row.id, status: "rejected" });
      }
      if (action === "needs_sources") {
        await db.query(
          `UPDATE site_submissions SET status='needs_sources', reviewed_at=NOW(), reviewed_note=$2,
           public_summary=$3 WHERE id=$1`,
          [
            row.id,
            note,
            note || "Curator asked for a clearer UNESCO / museum / academic source.",
          ]
        );
        return res.json({ id: row.id, status: "needs_sources" });
      }
      if (action === "accept") {
        await db.query(
          `UPDATE site_submissions SET status='accepted', reviewed_at=NOW(), reviewed_note=$2,
           public_summary=$3 WHERE id=$1`,
          [
            row.id,
            note,
            row.kind === "new_site"
              ? "Accepted into Contributions. Not part of the n=49 research corpus."
              : "Accepted as a community note. Live research fields were not changed.",
          ]
        );
        return res.json({
          id: row.id,
          status: "accepted",
          gallery_url: `/contributions/${row.id}`,
          hint: "Shown under Contributions only. heritage_sites / CSV / clustering stay at n=49.",
        });
      }
      res.status(400).json({ message: "action must be accept | reject | needs_sources" });
    } catch (e) {
      console.error("decide", e);
      res.status(500).json({ message: e.message });
    }
  });
}

module.exports = { registerContributeRoutes };
