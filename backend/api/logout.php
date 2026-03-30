<?php
declare(strict_types=1);
require __DIR__ . "/bootstrap.php";

$pdo = db();
$user = requireAuth($pdo);
$st = $pdo->prepare("UPDATE users SET api_token = NULL WHERE id = :id");
$st->execute([":id" => $user["id"]]);
respond(["ok" => true]);

