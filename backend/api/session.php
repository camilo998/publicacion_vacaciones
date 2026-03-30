<?php
declare(strict_types=1);
require __DIR__ . "/bootstrap.php";

$pdo = db();
$u = authUser($pdo);
if (!$u) respond(["ok" => true, "user" => null]);
respond(["ok" => true, "user" => $u]);

