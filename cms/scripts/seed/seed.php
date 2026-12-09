<?php

/**
 * @file
 * Seeds the deterministic sample content from content.json (spec S04).
 *
 * Usage: drush php:script scripts/seed/seed.php
 *
 * Idempotent: categories and items are keyed by their fixed UUIDs and skipped
 * when they already exist; tags are matched by name. Tests import the same
 * JSON file, so it is the single source of truth for expected data.
 */

declare(strict_types=1);

use Drupal\Core\File\FileExists;
use Drupal\Core\File\FileSystemInterface;
use Drupal\file\Entity\File;
use Drupal\node\Entity\Node;
use Drupal\taxonomy\Entity\Term;

$base = __DIR__;
$data = json_decode((string) file_get_contents("$base/content.json"), TRUE, 512, JSON_THROW_ON_ERROR);

$etm = \Drupal::entityTypeManager();
$terms = $etm->getStorage('taxonomy_term');
$nodes = $etm->getStorage('node');
$file_system = \Drupal::service('file_system');

$by_uuid = static function (string $storage_id, string $uuid) use ($etm) {
  $found = $etm->getStorage($storage_id)->loadByProperties(['uuid' => $uuid]);
  return $found ? reset($found) : NULL;
};

// Categories, with fixed UUIDs.
$category_ids = [];
foreach ($data['categories'] as $weight => $category) {
  $term = $by_uuid('taxonomy_term', $category['uuid']);
  if (!$term) {
    $term = Term::create([
      'uuid' => $category['uuid'],
      'vid' => 'category',
      'name' => $category['name'],
      'weight' => $weight,
    ]);
    $term->save();
  }
  $category_ids[$category['name']] = $term->id();
}

// Tags, matched by name.
$tag_id = static function (string $name) use ($terms): int|string {
  $found = $terms->loadByProperties(['vid' => 'tags', 'name' => $name]);
  if ($found) {
    return reset($found)->id();
  }
  $term = Term::create(['vid' => 'tags', 'name' => $name]);
  $term->save();
  return $term->id();
};

// Copies a fixture file into Drupal's file system and returns the file entity.
$add_file = static function (string $relative, string $directory) use ($base, $file_system): File {
  $source = "$base/files/$relative";
  if (!is_file($source)) {
    throw new \RuntimeException("Seed file missing: $source");
  }
  $file_system->prepareDirectory($directory, FileSystemInterface::CREATE_DIRECTORY | FileSystemInterface::MODIFY_PERMISSIONS);
  $uri = $file_system->copy($source, $directory . '/' . basename($relative), FileExists::Replace);
  $existing = \Drupal::entityTypeManager()->getStorage('file')->loadByProperties(['uri' => $uri]);
  if ($existing) {
    return reset($existing);
  }
  // Like an upload: temporary and owned by the current (editor) account until
  // the node that references it is saved, which records usage and makes it
  // permanent. A permanent but unreferenced private file would fail the
  // reference access check.
  $file = File::create(['uri' => $uri, 'uid' => \Drupal::currentUser()->id()]);
  $file->setTemporary();
  $file->save();
  return $file;
};

// Content is created as the editor, so every item passes the same validation
// (workflow transitions, text format access) as an editor's own edits.
$owner = user_load_by_name('editor');
if (!$owner) {
  throw new \RuntimeException('Run scripts/users.php before seeding: user "editor" is missing.');
}
\Drupal::service('account_switcher')->switchTo($owner);
$created = 0;
$skipped = 0;

foreach ($data['items'] as $item) {
  if ($by_uuid('node', $item['uuid'])) {
    $skipped++;
    continue;
  }
  $published_at = strtotime($item['publishedDate'] . 'T09:00:00Z');
  $values = [
    'uuid' => $item['uuid'],
    'type' => 'knowledge_content',
    'title' => $item['title'],
    'uid' => $owner->id(),
    'created' => $published_at,
    'field_summary' => ['value' => $item['summary'], 'format' => 'plain_text'],
    'body' => ['value' => $item['body'], 'format' => 'basic_html'],
    'field_category' => ['target_id' => $category_ids[$item['category']]],
    'field_tags' => array_map(static fn (string $t): array => ['target_id' => $tag_id($t)], $item['tags']),
    'field_content_owner' => $item['contentOwner'],
    'field_published_date' => $item['publishedDate'],
    'field_access_level' => $item['accessLevel'],
    'moderation_state' => $item['status'],
  ];
  if ($item['featuredImage']) {
    $image = $add_file($item['featuredImage']['file'], 'public://knowledge/images');
    $values['field_featured_image'] = ['target_id' => $image->id(), 'alt' => $item['featuredImage']['alt']];
  }
  if ($item['supportingDocument']) {
    $document = $add_file($item['supportingDocument']['file'], 'private://knowledge/docs');
    $values['field_supporting_document'] = ['target_id' => $document->id(), 'display' => 1];
  }
  $node = Node::create($values);
  $violations = $node->validate();
  if ($violations->count() > 0) {
    $messages = [];
    foreach ($violations as $violation) {
      $messages[] = $violation->getPropertyPath() . ': ' . strip_tags((string) $violation->getMessage());
    }
    throw new \RuntimeException("Seed item {$item['key']} is invalid: " . implode('; ', $messages));
  }
  $node->setRevisionLogMessage('Seeded from content.json');
  $node->save();
  $created++;
}

\Drupal::service('account_switcher')->switchBack();
echo sprintf("seed: %d items created, %d already present\n", $created, $skipped);
