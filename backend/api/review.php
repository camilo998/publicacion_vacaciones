<?php
declare(strict_types=1);
require __DIR__ . "/bootstrap.php";

$pdo = db();
$me = requireAuth($pdo);
requireRole($me, ["padre", "rector"]);

$data = jsonBody();
$id = trim((string)($data["id"] ?? ""));
$action = (string)($data["action"] ?? "");
if ($id === "") fail("ID inválido.");
if (!in_array($action, ["approve", "reject"], true)) fail("Acción inválida.");

$status = $action === "approve" ? "visible" : "rejected";
$st = $pdo->prepare("UPDATE posts SET status = :s, reviewed_by = :r, updated_at = :u WHERE id = :id");
$st->execute([
  ":s" => $status,
  ":r" => $me["id"],
  ":u" => date(DATE_ATOM),
  ":id" => $id,
]);

respond(["ok" => true]);

