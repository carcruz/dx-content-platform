#!/usr/bin/env bash
# Deletes every Knowledge Content item the test suites created (titles start with
# "[test]"), drafts included, so the editor dashboard shows only seeded content after a
# test run. The API has no DELETE (the brief does not ask for one), so this goes through
# Drush in the running cms container. Test-only: `make test-stack` runs it at the end.
set -euo pipefail
cd "$(dirname "$0")/.."

docker compose exec -T cms drush php:eval '
$storage = \Drupal::entityTypeManager()->getStorage("node");
$ids = $storage->getQuery()->accessCheck(FALSE)
  ->condition("type", "knowledge_content")
  ->condition("title", "[test]", "STARTS_WITH")
  ->execute();
$storage->delete($storage->loadMultiple($ids));
print "delete-test-content: removed " . count($ids) . " [test] items\n";
'
