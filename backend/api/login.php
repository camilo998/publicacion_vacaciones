<?php
declare(strict_types=1);
require __DIR__ . "/bootstrap.php";

$pdo = db();
$data = jsonBody();
$email = trim((string)($data["email"] ?? ""));
$password = (string)($data["password"] ?? "");

if ($email === "" || $password === "") fail("Email y contraseña requeridos.");

$st = $pdo->prepare("SELECT * FROM users WHERE email = :e LIMIT 1");
$st->execute([":e" => $email]);
$u = $st->fetch();
if (!$u || !password_verify($password, $u["password_hash"])) {
  fail("Credenciales inválidas.", 401);
}

$token = bin2hex(random_bytes(24));
$up = $pdo->prepare("UPDATE users SET api_token = :t WHERE id = :id");
$up->execute([":t" => $token, ":id" => $u["id"]]);

respond([
  "ok" => true,
  "token" => $token,
  "user" => [
    "id" => (string)$u["id"],
    "role" => $u["role"],
    "name" => $u["name"],
    "email" => $u["email"],
  ],
]);

