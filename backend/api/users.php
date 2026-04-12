<?php
declare(strict_types=1);
require __DIR__ . "/bootstrap.php";

$pdo = db();
$me = requireAuth($pdo);
requireRole($me, ["rector"]);

$method = $_SERVER["REQUEST_METHOD"];

if ($method === "GET") {
  $rows = $pdo->query("SELECT id, role, name, email, created_at FROM users ORDER BY role, email")->fetchAll();
  respond(["ok" => true, "users" => $rows]);
}

if ($method === "POST") {
  $data = jsonBody();
  $role = trim((string)($data["role"] ?? ""));
  $name = trim((string)($data["name"] ?? ""));
  $email = trim((string)($data["email"] ?? ""));
  $password = (string)($data["password"] ?? "");

  if (!in_array($role, ["estudiante", "padre"], true)) fail("Rol inválido.");
  if ($name === "" || $email === "") fail("Nombre y correo requeridos.");
  if (strlen($password) < 8) fail("Contraseña mínimo 8 caracteres.");

  try {
    $newId = bin2hex(random_bytes(16));
    $st = $pdo->prepare("
      INSERT INTO users(id, role, name, email, password_hash, created_at)
      VALUES(:id,:role,:name,:email,:hash,:created)
    ");
    $st->execute([
      ":id" => $newId,
      ":role" => $role,
      ":name" => $name,
      ":email" => $email,
      ":hash" => password_hash($password, PASSWORD_BCRYPT),
      ":created" => date(DATE_ATOM),
    ]);
  } catch (Throwable $e) {
    fail("No se pudo crear el usuario (correo existente).");
  }
  respond(["ok" => true]);
}

if ($method === "DELETE") {
  $id = trim((string)($_GET["id"] ?? ""));
  if ($id === "") fail("ID inválido.");
  $st = $pdo->prepare("SELECT role FROM users WHERE id = :id");
  $st->execute([":id" => $id]);
  $u = $st->fetch();
  if (!$u) fail("Usuario no encontrado.", 404);
  if ($u["role"] === "rector") fail("No se puede eliminar un rector.");
  $del = $pdo->prepare("DELETE FROM users WHERE id = :id");
  $del->execute([":id" => $id]);
  respond(["ok" => true]);
}

fail("Método no soportado.", 405);

