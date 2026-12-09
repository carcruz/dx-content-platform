<?php

/**
 * @file
 * Ensures the three platform users exist with passwords from the environment.
 *
 * Spec S04. Run by init.sh on every start (`drush php:script`), so it is
 * idempotent: existing accounts are updated, never duplicated.
 */

declare(strict_types=1);

use Drupal\user\Entity\User;

$users = [
  'admin' => ['DRUPAL_ADMIN_PASSWORD', 'administrator'],
  'editor' => ['DRUPAL_EDITOR_PASSWORD', 'editor'],
  'reader' => ['DRUPAL_READER_PASSWORD', 'reader'],
];

foreach ($users as $name => [$password_var, $role]) {
  $password = getenv($password_var);
  if ($password === FALSE || $password === '') {
    throw new \RuntimeException("Missing environment variable $password_var");
  }
  $existing = \Drupal::entityTypeManager()->getStorage('user')->loadByProperties(['name' => $name]);
  /** @var \Drupal\user\UserInterface $account */
  $account = $existing ? reset($existing) : User::create(['name' => $name]);
  $platform_roles = array_intersect($account->getRoles(), ['administrator', 'editor', 'reader']);
  $up_to_date = $existing
    && $account->getEmail() === "$name@example.com"
    && $account->isActive()
    && array_values($platform_roles) === [$role]
    && \Drupal::service('password')->check($password, (string) $account->getPassword());
  // Saving a user makes Simple OAuth revoke all of their tokens, which would sign them
  // out on every restart. Save only when something actually changed.
  if (!$up_to_date) {
    $account->setEmail("$name@example.com");
    $account->setPassword($password);
    $account->activate();
    // Exactly one platform role per user.
    foreach (['administrator', 'editor', 'reader'] as $platform_role) {
      $account->removeRole($platform_role);
    }
    $account->addRole($role);
    $account->save();
  }
  echo sprintf("user %s (uid %d): role %s, %s\n", $name, $account->id(), $role, $up_to_date ? 'unchanged' : 'updated');
}
