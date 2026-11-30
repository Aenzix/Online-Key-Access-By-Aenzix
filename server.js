const express = require("express");
const crypto = require("crypto");
const { Pool } = require("pg");

const app = express();
app.use(express.json({ limit: "20kb" }));
app.use(express.static("public"));

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL?.includes("localhost")
    ? false
    : { rejectUnauthorized: false }
});

const durations = { "1d": 1, "3d": 3, "7d": 7, "30d": 30 };
const hash = value => crypto.createHash("sha256").update(value).digest("hex");

async function init() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS licenses (
      id BIGSERIAL PRIMARY KEY,
      key_hash TEXT UNIQUE NOT NULL,
      key_preview TEXT NOT NULL,
      duration_days INTEGER NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      expires_at TIMESTAMPTZ,
      device_hash TEXT,
      activated_at TIMESTAMPTZ,
      revoked BOOLEAN NOT NULL DEFAULT FALSE
    )
  `);
}
const adminOnly = (req, res, next) => {
  const expected = process.env.ADMIN_TOKEN;
  const supplied = req.get("x-admin-token");
  if (!expected || !supplied ||
      !crypto.timingSafeEqual(Buffer.from(hash(supplied)), Buffer.from(hash(expected)))) {
    return res.status(401).json({ error: "Admin authentication required." });
  }
  next();
};
const makeKey = () => {
  const raw = crypto.randomBytes(18).toString("hex").toUpperCase();
  return "AENZ-" + raw.match(/.{1,6}/g).join("-");
};

app.get("/health", (_req, res) => res.json({ ok: true, service: "Aenzix Online Key Access" }));

app.post("/api/admin/generate", adminOnly, async (req, res) => {
  try {
    const days = durations[req.body.duration];
    const count = Math.min(Math.max(Number(req.body.count) || 1, 1), 25);
    if (!days) return res.status(400).json({ error: "Choose a valid duration." });

    const generated = [];
    for (let i = 0; i < count; i++) {
      let key, inserted = false;
      while (!inserted) {
        key = makeKey();
        try {
          await pool.query(
            "INSERT INTO licenses (key_hash, key_preview, duration_days) VALUES ($1,$2,$3)",
            [hash(key), key.slice(-9), days]
          );
          inserted = true;
        } catch (e) {
          if (e.code !== "23505") throw e;
        }
      }
      generated.push(key);
    }
    res.json({ keys: generated, durationDays: days });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Could not generate keys." });
  }
});

app.get("/api/admin/keys", adminOnly, async (_req, res) => {
  try {
    const result = await pool.query(
      `SELECT key_preview, duration_days, created_at, expires_at,
              (device_hash IS NOT NULL) AS activated, revoked
       FROM licenses ORDER BY id DESC LIMIT 100`
    );
    res.json({ keys: result.rows });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Could not load key records." });
  }
});

app.post("/api/activate", async (req, res) => {
  try {
    const key = String(req.body.key || "").trim().toUpperCase();
    const deviceId = String(req.body.deviceId || "");
    if (!/^AENZ-[A-F0-9-]{20,60}$/.test(key) || deviceId.length < 16 || deviceId.length > 200) {
      return res.status(400).json({ error: "Enter a valid key and device ID." });
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const result = await client.query(
        "SELECT * FROM licenses WHERE key_hash=$1 FOR UPDATE", [hash(key)]
      );
      if (!result.rowCount) {
        await client.query("ROLLBACK");
        return res.status(404).json({ error: "That key was not found." });
      }
      const license = result.rows[0];
      if (license.revoked) {
        await client.query("ROLLBACK");
        return res.status(403).json({ error: "This key has been disabled." });
      }
      const deviceHash = hash(deviceId);
      if (license.device_hash && license.device_hash !== deviceHash) {
        await client.query("ROLLBACK");
        return res.status(403).json({ error: "This key is already linked to another browser/device." });
      }
      if (!license.device_hash) {
        const expiry = new Date(Date.now() + license.duration_days * 86400000);
        await client.query(
          "UPDATE licenses SET device_hash=$1, activated_at=NOW(), expires_at=$2 WHERE id=$3",
          [deviceHash, expiry, license.id]
        );
        license.expires_at = expiry;
      }
      if (new Date(license.expires_at) <= new Date()) {
        await client.query("ROLLBACK");
        return res.status(403).json({ error: "This key has expired." });
      }
      await client.query("COMMIT");
      res.json({
        ok: true,
        expiresAt: license.expires_at,
        durationDays: license.duration_days,
        message: "Access activated for this browser/device."
      });
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "Activation could not be completed." });
  }
});

const port = process.env.PORT || 3000;
init().then(() => app.listen(port, () => console.log(`Aenzix server listening on ${port}`)))
  .catch(err => { console.error("Database initialization failed:", err); process.exit(1); });
