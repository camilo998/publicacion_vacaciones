<?php
declare(strict_types=1);
require __DIR__ . "/bootstrap.php";

$pdo = db();
$me = requireAuth($pdo);
$method = $_SERVER["REQUEST_METHOD"];

if ($method === "GET") {
  $q = trim((string)($_GET["q"] ?? ""));
  $user = trim((string)($_GET["user"] ?? ""));
  $from = trim((string)($_GET["from"] ?? ""));
  $to = trim((string)($_GET["to"] ?? ""));
  $mine = trim((string)($_GET["mine"] ?? ""));

  // Si el estudiante pide "mis publicaciones", devolvemos todas sus publicaciones (cualquier estado)
  if ($mine === "1" && $me["role"] === "estudiante") {
    $sql = "
      SELECT p.*, u.email AS author_email
      FROM posts p
      JOIN users u ON u.id = p.author_id
      WHERE p.author_id = :author
    ";
    $params = [":author" => $me["id"]];
  } else {
    // Rectoría: puede ver todas las publicaciones (cualquier estado).
    // Otros roles: solo publicaciones visibles.
    $whereStatus = $me["role"] === "rector" ? "1=1" : "p.status = 'visible'";
    $sql = "
      SELECT p.*, u.email AS author_email
      FROM posts p
      JOIN users u ON u.id = p.author_id
      WHERE $whereStatus
    ";
    $params = [];
    if ($q !== "") {
      $sql .= " AND (p.title LIKE :q OR p.body LIKE :q)";
      $params[":q"] = "%" . $q . "%";
    }
    if ($user !== "") {
      $sql .= " AND u.email LIKE :user";
      $params[":user"] = "%" . $user . "%";
    }
    if ($from !== "") {
      $sql .= " AND substr(p.created_at,1,10) >= :from";
      $params[":from"] = $from;
    }
    if ($to !== "") {
      $sql .= " AND substr(p.created_at,1,10) <= :to";
      $params[":to"] = $to;
    }
  }

  $sql .= " ORDER BY p.id DESC";
  $st = $pdo->prepare($sql);
  $st->execute($params);
  $rows = $st->fetchAll();
  foreach ($rows as &$r) {
    $r["images"] = $r["image_json"] ? json_decode($r["image_json"], true) : [];
    $r["authorEmail"] = $r["author_email"];
  }
  respond(["ok" => true, "posts" => $rows]);
}

if ($method === "POST") {
  requireRole($me, ["estudiante"]);
  $data = jsonBody();
  $title = trim((string)($data["title"] ?? ""));
  $body = trim((string)($data["body"] ?? ""));
  $location = trim((string)($data["location"] ?? ""));
  $images = $data["images"] ?? [];

  if ($title === "" || $body === "") fail("Título y contenido requeridos.");
  if (!is_array($images)) $images = [];
  foreach ($images as $img) {
    $type = (string)($img["type"] ?? "");
    $size = (int)($img["size"] ?? 0);
    if (!in_array($type, ["image/jpeg", "image/png"], true)) fail("Imagen inválida (solo jpg/png).");
    if ($size > 2 * 1024 * 1024) fail("Imagen supera 2 MB.");
  }

  $matches = detectOffensive($title . "\n" . $body);
  $status = count($matches) > 0 ? "pending" : "visible";
  $now = date(DATE_ATOM);
  $newId = bin2hex(random_bytes(16));
  $st = $pdo->prepare("
    INSERT INTO posts(id, title, body, location, image_json, status, flagged_words, author_id, created_at, updated_at)
    VALUES(:id,:title,:body,:location,:img,:status,:flagged,:author,:created,:updated)
  ");
  $st->execute([
    ":id" => $newId,
    ":title" => $title,
    ":body" => $body,
    ":location" => $location,
    ":img" => json_encode($images, JSON_UNESCAPED_UNICODE),
    ":status" => $status,
    ":flagged" => json_encode($matches, JSON_UNESCAPED_UNICODE),
    ":author" => $me["id"],
    ":created" => $now,
    ":updated" => $now,
  ]);
  respond(["ok" => true, "status" => $status]);
}

if ($method === "PUT") {
  requireRole($me, ["estudiante"]);
  $id = trim((string)($_GET["id"] ?? ""));
  if ($id === "") fail("ID inválido.");

  $check = $pdo->prepare("SELECT id, author_id FROM posts WHERE id = :id LIMIT 1");
  $check->execute([":id" => $id]);
  $existing = $check->fetch();
  if (!$existing) fail("Publicación no encontrada.", 404);
  if ((string)$existing["author_id"] !== (string)$me["id"]) {
    fail("Solo puedes editar tus propias publicaciones.", 403);
  }

  $data = jsonBody();
  $title = trim((string)($data["title"] ?? ""));
  $body = trim((string)($data["body"] ?? ""));
  $location = trim((string)($data["location"] ?? ""));
  $images = $data["images"] ?? [];
  if ($title === "" || $body === "") fail("Título y contenido requeridos.");
  if (!is_array($images)) $images = [];

  foreach ($images as $img) {
    $type = (string)($img["type"] ?? "");
    $size = (int)($img["size"] ?? 0);
    if (!in_array($type, ["image/jpeg", "image/png"], true)) fail("Imagen inválida (solo jpg/png).");
    if ($size > 2 * 1024 * 1024) fail("Imagen supera 2 MB.");
  }

  $matches = detectOffensive($title . "\n" . $body);
  $status = count($matches) > 0 ? "pending" : "visible";
  $now = date(DATE_ATOM);

  $up = $pdo->prepare("
    UPDATE posts
       SET title = :title,
           body = :body,
           location = :location,
           image_json = :img,
           status = :status,
           flagged_words = :flagged,
           reviewed_by = NULL,
           updated_at = :updated
     WHERE id = :id
  ");
  $up->execute([
    ":title" => $title,
    ":body" => $body,
    ":location" => $location,
    ":img" => json_encode($images, JSON_UNESCAPED_UNICODE),
    ":status" => $status,
    ":flagged" => json_encode($matches, JSON_UNESCAPED_UNICODE),
    ":updated" => $now,
    ":id" => $id,
  ]);

  respond(["ok" => true, "status" => $status]);
}

if ($method === "DELETE") {
  requireRole($me, ["rector"]);
  $id = trim((string)($_GET["id"] ?? ""));
  if ($id === "") fail("ID inválido.");
  $del = $pdo->prepare("DELETE FROM posts WHERE id = :id");
  $del->execute([":id" => $id]);
  respond(["ok" => true]);
}

fail("Método no soportado.", 405);

