<?php
declare(strict_types=1);
require __DIR__ . "/bootstrap.php";

$pdo = db();
$me = requireAuth($pdo);
requireRole($me, ["padre", "rector"]);

$st = $pdo->query("
  SELECT p.*, u.email AS author_email
  FROM posts p
  JOIN users u ON u.id = p.author_id
  WHERE p.status = 'pending'
  ORDER BY p.id DESC
");
$rows = $st->fetchAll();
foreach ($rows as &$r) {
  $r["images"] = $r["image_json"] ? json_decode($r["image_json"], true) : [];
  $r["flaggedWords"] = $r["flagged_words"] ? json_decode($r["flagged_words"], true) : [];
  $r["authorEmail"] = $r["author_email"];
}
respond(["ok" => true, "pending" => $rows]);

