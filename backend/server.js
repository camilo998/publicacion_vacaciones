import express from "express";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT ? Number(process.env.PORT) : 5173;

// Servir el frontend estático desde /frontend
const frontendDir = path.resolve(__dirname, "..", "frontend");
app.use(express.static(frontendDir, { extensions: ["html"] }));

app.get("/api/health", (_req, res) => res.json({ ok: true }));

// Fallback: SPA-ish (si navegas a /#algo desde el servidor)
app.get("*", (_req, res) => {
  res.sendFile(path.join(frontendDir, "index.html"));
});

app.listen(PORT, () => {
  console.log(`Backend corriendo en http://localhost:${PORT}`);
  console.log(`Sirviendo frontend desde ${frontendDir}`);
});

