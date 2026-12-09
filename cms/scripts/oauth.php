<?php

/**
 * @file
 * OAuth signing keys and consumers (spec S06, Drupal side; decision D5).
 *
 * Run by init.sh on every start (`drush php:script`), idempotent:
 * - generates the RSA key pair into the cms-keys volume if it is missing
 *   (keys are never in the image or in git: AC-S06-09);
 * - creates or updates the two confidential consumers from the environment:
 *   OAUTH_CLIENT_ID (the frontend BFF) and OAUTH_OTHER_CLIENT_ID (a second
 *   channel, proving other consumers can use the platform), both with the
 *   password and refresh_token grants and the reader and editor scopes.
 *   A token only ever carries the roles its user actually has.
 */

declare(strict_types=1);

use Drupal\consumers\Entity\Consumer;
use Drupal\simple_oauth\Entity\Oauth2Scope;

$env = static function (string $name): string {
  $value = getenv($name);
  if ($value === FALSE || $value === '') {
    throw new \RuntimeException("Missing environment variable $name");
  }
  return $value;
};

// 1. Keys.
$config = \Drupal::config('simple_oauth.settings');
$public = $config->get('public_key');
$private = $config->get('private_key');
if (!is_file($public) || !is_file($private)) {
  $dir = dirname($private);
  \Drupal::service('simple_oauth.key.generator')->generateKeys($dir);
  // league/oauth2-server refuses keys that others can read.
  chmod($private, 0600);
  chmod($public, 0644);
  echo "oauth: generated a new key pair in $dir\n";
}
else {
  echo "oauth: key pair present\n";
}

// 2. Consumers.
$scope_refs = static fn (array $ids): array => array_map(
  static fn (string $id): array => ['scope_id' => $id],
  array_keys(Oauth2Scope::loadMultiple($ids)),
);
// Only the BFF also gets the administrator scope: it needs to see that a
// login is an administrator in order to refuse it (403 admin_use_cms,
// R-AUTH-02). Other channels can never obtain an administrator token.
$consumers = [
  [
    $env('OAUTH_CLIENT_ID'),
    $env('OAUTH_CLIENT_SECRET'),
    'Knowledge Hub frontend (BFF)',
    $scope_refs(['knowledge_reader', 'knowledge_editor', 'knowledge_administrator']),
  ],
  [
    $env('OAUTH_OTHER_CLIENT_ID'),
    $env('OAUTH_OTHER_CLIENT_SECRET'),
    'Other channel (example consumer)',
    $scope_refs(['knowledge_reader', 'knowledge_editor']),
  ],
];
$storage = \Drupal::entityTypeManager()->getStorage('consumer');
$password = \Drupal::service('password');
foreach ($consumers as [$client_id, $secret, $label, $scopes]) {
  $existing = $storage->loadByProperties(['client_id' => $client_id]);
  /** @var \Drupal\consumers\Entity\ConsumerInterface $consumer */
  $consumer = $existing ? reset($existing) : Consumer::create(['client_id' => $client_id]);
  // 15 minutes for access tokens, 14 days for refresh tokens.
  $wanted = [
    'label' => $label,
    'confidential' => TRUE,
    'third_party' => FALSE,
    'grant_types' => ['password', 'refresh_token'],
    'scopes' => $scopes,
    'access_token_expiration' => 900,
    'refresh_token_expiration' => 1209600,
  ];
  $before = [];
  foreach (array_keys($wanted) as $field) {
    $before[$field] = $consumer->get($field)->getValue();
    $consumer->set($field, $wanted[$field]);
  }
  $changed = !$existing;
  foreach (array_keys($wanted) as $field) {
    $changed = $changed || $before[$field] != $consumer->get($field)->getValue();
  }
  $stored_secret = (string) $consumer->get('secret')->value;
  if (!$existing || !$password->check($secret, $stored_secret)) {
    $consumer->set('secret', $secret);
    $changed = TRUE;
  }
  // Saving a consumer makes Simple OAuth revoke all of its tokens, which would sign
  // every user out on each restart. Save only when something actually changed.
  if ($changed) {
    $consumer->save();
  }
  echo sprintf("oauth: consumer %s %s\n", $client_id, !$existing ? 'created' : ($changed ? 'updated' : 'unchanged'));
}

// The consumers module installs a "Default Consumer"; it has no secret and
// no grants, so remove it to keep the client list explicit.
foreach ($storage->loadByProperties(['is_default' => TRUE]) as $default) {
  if (!in_array($default->get('client_id')->value, array_column($consumers, 0), TRUE)) {
    $default->delete();
    echo "oauth: removed the default consumer\n";
  }
}
