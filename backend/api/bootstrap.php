<?php
declare(strict_types=1);

header("Content-Type: application/json; charset=utf-8");
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Headers: Content-Type, Authorization, X-Auth-Token");
header("Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS");

if ($_SERVER["REQUEST_METHOD"] === "OPTIONS") {
  http_response_code(204);
  exit;
}

const OFFENSIVE_WORDS = [
  "idiota",
  "estupido",
  "estúpido",
  "tonto",
  "imbecil",
  "imbécil",
  "mierda",
  "maldito",
  "puta",
  "puto",
  "pendejo",
];

function db(): PDO {
  static $pdo = null;
  if ($pdo instanceof PDO) return $pdo;

  $host = getenv("DB_HOST") ?: "127.0.0.1";
  $port = getenv("DB_PORT") ?: "3306";
  $name = getenv("DB_NAME") ?: "bvv_db";
  $user = getenv("DB_USER") ?: "root";
  $pass = getenv("DB_PASS") ?: "";

  // Ensure database exists first.
  $pdoServer = new PDO(
    "mysql:host={$host};port={$port};charset=utf8mb4",
    $user,
    $pass,
    [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]
  );
  $pdoServer->exec("CREATE DATABASE IF NOT EXISTS `{$name}` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");

  $pdo = new PDO(
    "mysql:host={$host};port={$port};dbname={$name};charset=utf8mb4",
    $user,
    $pass
  );
  $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
  $pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);

  initSchema($pdo);
  migrateLegacySchema($pdo);
  seedUsers($pdo);
  return $pdo;
}

function initSchema(PDO $pdo): void {
  $pdo->exec("
    CREATE TABLE IF NOT EXISTS users (
      id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      role VARCHAR(20) NOT NULL,
      name VARCHAR(120) NOT NULL,
      email VARCHAR(190) NOT NULL UNIQUE,
      password_hash VARCHAR(255) NOT NULL,
      api_token VARCHAR(190) NULL,
      created_at VARCHAR(40) NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  ");
  $pdo->exec("
    CREATE TABLE IF NOT EXISTS posts (
      id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      title VARCHAR(255) NOT NULL,
      body TEXT NOT NULL,
      location VARCHAR(255) NULL,
      image_json LONGTEXT NULL,
      status VARCHAR(20) NOT NULL,
      flagged_words LONGTEXT NULL,
      author_id INT UNSIGNED NOT NULL,
      reviewed_by INT UNSIGNED NULL,
      created_at VARCHAR(40) NOT NULL,
      updated_at VARCHAR(40) NOT NULL,
      INDEX idx_posts_author (author_id),
      CONSTRAINT fk_posts_author FOREIGN KEY (author_id) REFERENCES users(id)
        ON UPDATE CASCADE ON DELETE RESTRICT
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  ");
  $pdo->exec("
    CREATE TABLE IF NOT EXISTS notifications (
      id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      type VARCHAR(30) NOT NULL,
      title VARCHAR(190) NOT NULL,
      message TEXT NOT NULL,
      created_at VARCHAR(40) NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
  ");
}

function hasColumn(PDO $pdo, string $table, string $column): bool {
  $st = $pdo->prepare("
    SELECT COUNT(*) AS c
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = :t AND COLUMN_NAME = :c
  ");
  $st->execute([":t" => $table, ":c" => $column]);
  return (int)$st->fetchColumn() > 0;
}

function migrateLegacySchema(PDO $pdo): void {
  // users: legacy schema used pass_hash and had no api_token
  if (hasColumn($pdo, "users", "pass_hash") && !hasColumn($pdo, "users", "password_hash")) {
    $pdo->exec("ALTER TABLE users ADD COLUMN password_hash VARCHAR(255) NULL");
    $pdo->exec("UPDATE users SET password_hash = pass_hash WHERE password_hash IS NULL");
  }
  if (!hasColumn($pdo, "users", "api_token")) {
    $pdo->exec("ALTER TABLE users ADD COLUMN api_token VARCHAR(190) NULL");
  }

  // posts: legacy schema used images and approved_at, no image_json/updated_at/reviewed_by
  if (hasColumn($pdo, "posts", "images") && !hasColumn($pdo, "posts", "image_json")) {
    $pdo->exec("ALTER TABLE posts ADD COLUMN image_json LONGTEXT NULL");
    $pdo->exec("UPDATE posts SET image_json = images WHERE image_json IS NULL");
  }
  if (!hasColumn($pdo, "posts", "updated_at")) {
    $pdo->exec("ALTER TABLE posts ADD COLUMN updated_at VARCHAR(40) NULL");
    $pdo->exec("UPDATE posts SET updated_at = COALESCE(created_at, NOW()) WHERE updated_at IS NULL");
  }
  if (!hasColumn($pdo, "posts", "reviewed_by")) {
    $pdo->exec("ALTER TABLE posts ADD COLUMN reviewed_by VARCHAR(36) NULL");
  }
}

function seedUsers(PDO $pdo): void {
  $ins = $pdo->prepare("
    INSERT INTO users(id, role, name, email, password_hash, created_at)
    VALUES(:id, :role, :name, :email, :password_hash, :created_at)
    ON DUPLICATE KEY UPDATE
      role = VALUES(role),
      name = VALUES(name),
      password_hash = VALUES(password_hash)
  ");
  $seed = [
    ["admin1", "rector", "Rectoría", "admin@carpinteria.com", "admin123"],
    ["admin2", "rector", "Rectoría (2)", "admin2@carpinteria.com", "admin456"],
    ["padre1", "padre", "Padre Demo", "padre1@demo.com", "padre1234"],
    ["estu1", "estudiante", "Estudiante Demo", "estu1@demo.com", "estu1234"],
  ];
  $now = date(DATE_ATOM);
  foreach ($seed as [$id, $role, $name, $email, $plain]) {
    $ins->execute([
      ":id" => $id,
      ":role" => $role,
      ":name" => $name,
      ":email" => $email,
      ":password_hash" => password_hash($plain, PASSWORD_BCRYPT),
      ":created_at" => $now,
    ]);
  }
}

function jsonBody(): array {
  $raw = file_get_contents("php://input");
  if (!$raw) return [];
  $data = json_decode($raw, true);
  return is_array($data) ? $data : [];
}

function respond(array $data, int $status = 200): void {
  http_response_code($status);
  echo json_encode($data, JSON_UNESCAPED_UNICODE);
  exit;
}

function fail(string $message, int $status = 400): void {
  respond(["ok" => false, "message" => $message], $status);
}

function tokenFromHeader(): ?string {
  // Apache (XAMPP) suele no exponer Authorization en $_SERVER; el frontend envía también X-Auth-Token.
  $x = $_SERVER["HTTP_X_AUTH_TOKEN"] ?? "";
  if (is_string($x) && trim($x) !== "") {
    return trim($x);
  }

  $hdrs = [
    $_SERVER["HTTP_AUTHORIZATION"] ?? "",
    $_SERVER["REDIRECT_HTTP_AUTHORIZATION"] ?? "",
  ];
  foreach ($hdrs as $hdr) {
    if (!is_string($hdr) || $hdr === "") {
      continue;
    }
    if (preg_match('/Bearer\s+(\S+)/i', $hdr, $m)) {
      return trim($m[1]);
    }
  }

  if (function_exists("getallheaders")) {
    foreach (getallheaders() ?: [] as $name => $value) {
      if (strtolower((string)$name) !== "authorization") {
        continue;
      }
      if (is_string($value) && preg_match('/Bearer\s+(\S+)/i', $value, $m)) {
        return trim($m[1]);
      }
    }
  }

  return null;
}

function authUser(PDO $pdo): ?array {
  $token = tokenFromHeader();
  if (!$token) return null;
  $st = $pdo->prepare("SELECT id, role, name, email FROM users WHERE api_token = :t LIMIT 1");
  $st->execute([":t" => $token]);
  $u = $st->fetch();
  return $u ?: null;
}

function requireAuth(PDO $pdo): array {
  $u = authUser($pdo);
  if (!$u) fail("No autorizado.", 401);
  return $u;
}

function requireRole(array $user, array $roles): void {
  if (!in_array($user["role"], $roles, true)) fail("Sin permisos.", 403);
}

function normalizeText(string $text): string {
  $text = mb_strtolower(trim($text), "UTF-8");
  $map = ["á"=>"a","é"=>"e","í"=>"i","ó"=>"o","ú"=>"u","ü"=>"u","ñ"=>"n"];
  return strtr($text, $map);
}

function detectOffensive(string $text): array {
  $n = normalizeText($text);
  $matches = [];
  foreach (OFFENSIVE_WORDS as $w) {
    if (str_contains($n, normalizeText($w))) $matches[] = $w;
  }
  return $matches;
}

