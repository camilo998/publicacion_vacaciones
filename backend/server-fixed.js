import express from "express";
import sqlite3 from "sqlite3"; 
sqlite3.verbose();
import bcrypt from "bcryptjs";
import cors from "cors";
import path from "path";
import { fileURLToPath } from "url";
import crypto from "crypto";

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

let offensiveWords = [];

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
    images TEXT,
    author_id TEXT NOT NULL,
    status TEXT DEFAULT 'pending' CHECK(status IN ('pending', 'visible', 'rejected')),
    flagged_words TEXT,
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

  // Seed offensive
  const words = ["idiota","estupido","estúpido","tonto","imbecil","imbécil","mierda","maldito","puta","puto","pendejo"];
  const stmt = db.prepare("INSERT OR IGNORE INTO offensive_words (word) VALUES (?)");
  words.forEach(w => stmt.run(w));
  stmt.finalize((err) => {
    if (err) console.error('Seed words error:', err);
    // Load offensiveWords
    db.all("SELECT word FROM offensive_words", (err, rows) => {
      if (err) console.error('Load words error:', err);
      offensiveWords = rows.map(r => r.word.toLowerCase());
      console.log(`DB lista. ${offensiveWords.length} palabras ofensivas cargadas.`);
    });
  });

  // Seed demo users
  const demoUsers = [
    { id: "admin1", role: "rector", name: "Rectoría", email: "admin@carpinteria.com", pass: "admin123" },
    { id: "admin2", role: "rector", name: "Rectoría 2", email: "admin2@carpinteria.com", pass: "admin456" },
    { id: "padre1", role: "padre", name: "Padre Demo", email: "padre1@demo.com", pass: "padre1234" },
    { id: "estu1", role: "estudiante", name: "Estudiante Demo", email: "estu1@demo.com", pass: "estu1234" }
  ];

  demoUsers.forEach((u) => {
    bcrypt.hash(u.pass, 10, (err, hash) => {
      if (err) return console.error('Hash error:', err);
      db.run("INSERT OR IGNORE INTO users (id, role, name, email, pass_hash) VALUES (?, ?, ?, ?, ?)",
        [u.id, u.role, u.name, u.email, hash],
        (err) => { if (err) console.error('Seed user error:', err); }
      );
    });
  });
});

app.get("/api/health", (req, res) => res.json({ ok: true, offensiveCount: offensiveWords.length }));

app.post("/api/login", (req, res) => {
  const { email, password } = req.body;
  db.get("SELECT * FROM users WHERE email = ?", [email], (err, user) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!user) return res.status(401).json({ error: "Usuario no encontrado" });
    
    bcrypt.compare(password, user.pass_hash, (err, match) => {
      if (err || !match) return res.status(401).json({ error: "Contraseña incorrecta" });
      res.json({ 
        user: { id: user.id, role: user.role, name: user.name, email: user.email },
        token: user.id // simple token = id
      });
    });
  });
});

app.get("/api/users", (req, res) => {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: "No auth" });
  
  db.all("SELECT id, role, name, email FROM users WHERE role != 'rector'", (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

app.post("/api/users", (req, res) => {
  const { role, name, email, password } = req.body;
  if (!['estudiante','padre'].includes(role) || password.length < 8) return res.status(400).json({ error: "Datos inválidos" });
  
  bcrypt.hash(password, 10, (err, hash) => {
    if (err) return res.status(500).json({ error: "Error hash" });
    const id = crypto.randomUUID();
    db.run("INSERT INTO users (id, role, name, email, pass_hash) VALUES (?, ?, ?, ?, ?)",
      [id, role, name, email, hash],
      function(err) {
        if (err) return res.status(400).json({ error: "Email existe" });
        res.json({ id, role, name, email });
      }
    );
  });
});

app.delete("/api/users/:id", (req, res) => {
  db.run("DELETE FROM users WHERE id = ? AND role != 'rector'", [req.params.id], function(err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ deleted: this.changes });
  });
});

app.get("/api/posts", (req, res) => {
  const { status = 'visible' } = req.query;
  db.all(`
    SELECT p.*, u.name as author_name, u.email as author_email 
    FROM posts p JOIN users u ON p.author_id = u.id 
    WHERE p.status = ? ORDER BY p.created_at DESC
  `, [status], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows.map(r => ({ ...r, images: r.images ? JSON.parse(r.images) : [], flagged_words: r.flagged_words ? JSON.parse(r.flagged_words) : [] })));
  });
});

app.post("/api/posts", (req, res) => {
  const { title, body, location, images = [] } = req.body;
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: "Auth requerida" });
  
  const flagged = body.toLowerCase().match(new RegExp(offensiveWords.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\\\$&')).join('|'), 'gi')) || [];
  const status = flagged.length ? 'pending' : 'visible';
  const id = crypto.randomUUID();
  
  db.run(`
    INSERT INTO posts (id, title, body, location, images, author_id, status, flagged_words) 
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `, [id, title, body, location, JSON.stringify(images), token, status, JSON.stringify(flagged)], function(err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ id, status });
  });
});

app.post("/api/posts/:id/approve", (req, res) => {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token || !['rector', 'padre'].includes(token)) return res.status(403).json({ error: "No autorizado" });
  
  db.run("UPDATE posts SET status = 'visible', approved_at = CURRENT_TIMESTAMP WHERE id = ? AND status = 'pending'", [req.params.id], (err) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ ok: true });
  });
});

app.post("/api/posts/:id/reject", (req, res) => {
  db.run("UPDATE posts SET status = 'rejected' WHERE id = ? AND status = 'pending'", [req.params.id], (err) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ ok: true });
  });
});

app.get("/api/notifications", (req, res) => {
  const userId = req.query.userId || req.headers.authorization?.split(' ')[1];
  db.all("SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 50", [userId], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

const frontendDir = path.resolve(__dirname, "..", "frontend");
app.get("*", (_req, res) => {
  res.sendFile(path.resolve(frontendDir, "index.html"));
});

app.listen(PORT, () => {
  console.log(`🚀 Backend + SQLite API lista en http://localhost:${PORT}`);
  console.log(`DB: ${dbPath}`);
});
