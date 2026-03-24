import express from "express";
import sqlite3 from "sqlite3".verbose();
import bcrypt from "bcryptjs";
import cors from "cors";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 5173;

app.use(cors());
app.use(express.json());
app.use(express.static(path.resolve(__dirname, "..", "frontend"), { extensions: ["html"] }));

const dbPath = path.resolve(__dirname, "db.sqlite");
const db = new sqlite3.Database(dbPath, (err) => {
  if (err) console.error("Error DB:", err);
  else console.log("DB conectada:", dbPath);
});

// Init DB
db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    role TEXT CHECK(role IN ('rector', 'padre', 'estudiante')) NOT NULL,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    pass_hash TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS posts (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    location TEXT,
    images TEXT, -- JSON
    author_id TEXT NOT NULL,
    status TEXT DEFAULT 'pending' CHECK(status IN ('pending', 'visible', 'rejected')),
    flagged_words TEXT, -- JSON
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    approved_at DATETIME,
    FOREIGN KEY (author_id) REFERENCES users (id)
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY,
    type TEXT NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    user_id TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users (id)
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS offensive_words (
    word TEXT PRIMARY KEY
  )`);

  // Seed offensive words
  const offensiveWords = [
    "idiota", "estupido", "estúpido", "tonto", "imbecil", "imbécil",
    "mierda", "maldito", "puta", "puto", "pendejo"
  ];
  const stmt = db.prepare("INSERT OR IGNORE INTO offensive_words (word) VALUES (?)");
  offensiveWords.forEach((word) => stmt.run(word));
  stmt.finalize();

  // Seed demo users (solo si no existen)
  const demoUsers = [
    { id: "admin1", role: "rector", name: "Rectoría", email: "admin@carpinteria.com", pass: "admin123" },
    { id: "admin2", role: "rector", name: "Rectoría 2", email: "admin2@carpinteria.com", pass: "admin456" },
    { id: "padre1", role: "padre", name: "Padre Demo", email: "padre1@demo.com", pass: "padre1234" },
    { id: "estu1", role: "estudiante", name: "Estudiante Demo", email: "estu1@demo.com", pass: "estu1234" }
  ];

  demoUsers.forEach(async (u) => {
    const hash = await bcrypt.hash(u.pass, 10);
    db.run(
      "INSERT OR IGNORE INTO users (id, role, name, email, pass_hash) VALUES (?, ?, ?, ?, ?)",
      [u.id, u.role, u.name, u.email, hash]
    );
  });
});

app.get("/api/health", (_req, res) => res.json({ ok: true }));

// API Users
app.post("/api/login", (req, res) => {
  const { email, password } = req.body;
  db.get("SELECT * FROM users WHERE email = ?", [email], async (err, user) => {
    if (err || !user || !(await bcrypt.compare(password, user.pass_hash))) {
      return res.status(401).json({ error: "Credenciales inválidas" });
    }
    res.json({ user: { id: user.id, role: user.role, name: user.name, email: user.email } });
  });
});

app.get("/api/users", (req, res) => {
  db.all("SELECT id, role, name, email FROM users WHERE role != 'rector'", (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

app.post("/api/users", (req, res) => {
  const { role, name, email, password } = req.body;
  if (!['estudiante','padre'].includes(role) || password.length < 8) {
    return res.status(400).json({ error: "Datos inválidos" });
  }
  bcrypt.hash(password, 10).then((hash) => {
    const id = crypto.randomUUID();
    db.run(
      "INSERT INTO users (id, role, name, email, pass_hash) VALUES (?, ?, ?, ?, ?)",
      [id, role, name, email, hash],
      function(err) {
        if (err) return res.status(400).json({ error: "Email duplicado" });
        res.json({ id, role, name, email });
      }
    );
  }).catch(() => res.status(500).json({ error: "Error hash" }));
});

app.delete("/api/users/:id", (req, res) => {
  db.run("DELETE FROM users WHERE id = ? AND role != 'rector'", [req.params.id], (err) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ ok: true });
  });
});

// API Posts
app.get("/api/posts", (req, res) => {
  const { status = 'visible' } = req.query;
  db.all(`
    SELECT p.*, u.name as author_name, u.email as author_email 
    FROM posts p JOIN users u ON p.author_id = u.id 
    WHERE p.status = ? 
    ORDER BY p.created_at DESC
  `, [status], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

app.post("/api/posts", (req, res) => {
  const { title, body, location, images } = req.body;
  const author_id = req.query.userId; // desde frontend auth
  const id = crypto.randomUUID();
  const flagged = body.toLowerCase().match(new RegExp(offensiveWords.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'gi')) || [];
  const status = flagged.length ? 'pending' : 'visible';
  db.run(`
    INSERT INTO posts (id, title, body, location, images, author_id, status, flagged_words) 
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `, [id, title, body, location, JSON.stringify(images||[]), author_id, status, JSON.stringify(flagged)], function(err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ id, status });
  });
});

app.post("/api/posts/:id/approve", (req, res) => {
  db.run(
    "UPDATE posts SET status = 'visible', approved_at = CURRENT_TIMESTAMP WHERE id = ? AND status = 'pending'",
    [req.params.id],
    (err) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ ok: true });
    }
  );
});

app.post("/api/posts/:id/reject", (req, res) => {
  db.run("UPDATE posts SET status = 'rejected' WHERE id = ? AND status = 'pending'", [req.params.id], (err) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ ok: true });
  });
});

// API Notifs (simplificado)
app.get("/api/notifications", (req, res) => {
  const userId = req.query.userId;
  db.all("SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50", [userId], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

// Fallback SPA
app.get("*", (_req, res) => {
  res.sendFile(path.join(frontendDir, "index.html"));
});

app.listen(PORT, () => {
  console.log(`🚀 Backend + API + DB en http://localhost:${PORT}`);
});

const offensiveWords = []; // Cargar desde DB si necesitas
db.all("SELECT word FROM offensive_words", [], (err, rows) => {
  offensiveWords = rows.map(r => r.word);
});
