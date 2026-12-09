<?php

/**
 * @file
 * Pre-bootstrap database check for GET /health (AC-S02-06).
 *
 * Drupal cannot boot without its database (the service container itself is
 * cached there), so with the database down a request would end in a generic
 * 500 before any route runs. settings.php includes this file for /health
 * requests only: if the database is unreachable it answers 503 with the same
 * JSON shape as the HealthController and stops. When the database is up it
 * returns and the normal route serves the full check.
 */

declare(strict_types=1);

(static function (): void {
  $path = parse_url($_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH);
  if (PHP_SAPI === 'cli' || $path !== '/health') {
    return;
  }
  $dsn = sprintf(
    'mysql:host=%s;port=%s;dbname=%s',
    getenv('MARIADB_HOST') ?: 'db',
    getenv('MARIADB_PORT') ?: '3306',
    getenv('MARIADB_DATABASE') ?: '',
  );
  try {
    new \PDO($dsn, getenv('MARIADB_USER') ?: '', getenv('MARIADB_PASSWORD') ?: '', [
      \PDO::ATTR_TIMEOUT => 2,
      \PDO::ATTR_ERRMODE => \PDO::ERRMODE_EXCEPTION,
    ]);
  }
  catch (\Throwable $e) {
    http_response_code(503);
    header('Content-Type: application/json');
    header('Cache-Control: no-store, max-age=0');
    echo json_encode(['status' => 'error', 'checks' => ['database' => 'error']]);
    error_log('platform_health: database unreachable: ' . $e->getMessage());
    exit;
  }
})();
