<?php

/**
 * @file
 * Drupal settings, driven entirely by environment variables (spec S02).
 *
 * No secrets live in this file. Values come from the container environment,
 * which Docker Compose fills from .env (local defaults in .env.example).
 */

// /health must answer 503 even when the database is down (AC-S02-06).
include $app_root . '/modules/custom/platform_health/health_preflight.php';

/**
 * Reads a required environment variable.
 */
$kh_env = static function (string $name, ?string $default = NULL): string {
  $value = getenv($name);
  if ($value === FALSE || $value === '') {
    if ($default !== NULL) {
      return $default;
    }
    throw new \RuntimeException("Missing required environment variable $name");
  }
  return $value;
};

$databases['default']['default'] = [
  'driver' => 'mysql',
  'namespace' => 'Drupal\\mysql\\Driver\\Database\\mysql',
  'autoload' => 'core/modules/mysql/src/Driver/Database/mysql/',
  'host' => $kh_env('MARIADB_HOST', 'db'),
  'port' => $kh_env('MARIADB_PORT', '3306'),
  'database' => $kh_env('MARIADB_DATABASE'),
  'username' => $kh_env('MARIADB_USER'),
  'password' => $kh_env('MARIADB_PASSWORD'),
  'prefix' => '',
  'collation' => 'utf8mb4_general_ci',
  'init_commands' => [
    'isolation_level' => 'SET SESSION TRANSACTION ISOLATION LEVEL READ COMMITTED',
  ],
];

$settings['hash_salt'] = $kh_env('DRUPAL_HASH_SALT');
$settings['config_sync_directory'] = '../config/sync';

// Files: public images on the cms-files-public volume, supporting PDFs on the
// cms-files-private volume, served only through access-checked routes (D14).
$settings['file_public_path'] = 'sites/default/files';
$settings['file_private_path'] = '/var/www/private';
$settings['file_temp_path'] = '/tmp';

// The application code is read-only and owned by root inside the image.
$settings['skip_permissions_hardening'] = TRUE;
$settings['update_free_access'] = FALSE;
$settings['allow_authorize_operations'] = FALSE;

// Browsers reach the CMS at localhost:<CMS_PORT>; containers reach it as "cms".
$settings['trusted_host_patterns'] = [
  '^localhost$',
  '^127\.0\.0\.1$',
  '^cms$',
];
$kh_public_host = parse_url($kh_env('CMS_PUBLIC_URL', 'http://localhost:8080'), PHP_URL_HOST);
if ($kh_public_host && !in_array($kh_public_host, ['localhost', '127.0.0.1', 'cms'], TRUE)) {
  $settings['trusted_host_patterns'][] = '^' . preg_quote($kh_public_host) . '$';
}

$settings['entity_update_batch_size'] = 50;
$settings['entity_update_backup'] = TRUE;
$settings['state_cache'] = TRUE;
$settings['file_scan_ignore_directories'] = ['node_modules', 'bower_components'];

// Errors are logged, never shown to API consumers.
$config['system.logging']['error_level'] = 'hide';

// OAuth signing keys live on the cms-keys volume, generated on first install
// and never baked into the image or committed (AC-S06-09).
$config['simple_oauth.settings']['public_key'] = '/var/www/keys/public.key';
$config['simple_oauth.settings']['private_key'] = '/var/www/keys/private.key';

$config['system.site']['name'] = $kh_env('DRUPAL_SITE_NAME', 'Knowledge Hub');
