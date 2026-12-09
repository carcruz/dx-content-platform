<?php

declare(strict_types=1);

namespace Drupal\knowledge_access\Hook;

use Drupal\Core\Access\AccessResult;
use Drupal\Core\Access\AccessResultInterface;
use Drupal\Core\Entity\EntityTypeInterface;
use Drupal\Core\Hook\Attribute\Hook;
use Drupal\Core\Session\AccountInterface;
use Drupal\jsonapi\Query\Filter as JsonApiFilter;
use Drupal\node\NodeInterface;

/**
 * Node grants for Knowledge Content (spec S05, decisions D3 and D11).
 *
 * Every knowledge_content node gets exactly one view grant:
 * - published + public      -> realm knowledge_public
 * - published + restricted  -> realm knowledge_restricted
 * - unpublished (any level) -> realm knowledge_unpublished.
 *
 * Users hold:
 * - knowledge_public: everyone, including anonymous;
 * - knowledge_restricted: accounts with "view restricted knowledge content";
 * - knowledge_unpublished: accounts with "view any unpublished content".
 *
 * Grants are enforced by Drupal itself (entity access and the node_access
 * query tag), so JSON:API, entity queries, views and private file downloads
 * all give the same answer. The frontend never decides access.
 *
 * The unpublished realm is a deliberate extension of the S05 design: without
 * it an unpublished node has no grant row at all, so even editors would never
 * see drafts in a collection (the node_access query only returns rows with a
 * matching grant). Single-item access for editors already worked through
 * content_moderation; the realm makes listings agree with it.
 */
final class KnowledgeAccessHooks {

  public const BUNDLE = 'knowledge_content';
  public const PERMISSION = 'view restricted knowledge content';
  public const UNPUBLISHED_PERMISSION = 'view any unpublished content';
  public const REALM_PUBLIC = 'knowledge_public';
  public const REALM_RESTRICTED = 'knowledge_restricted';
  public const REALM_UNPUBLISHED = 'knowledge_unpublished';
  public const GID = 1;
  public const RESTRICTED_REASON = 'This content is restricted to signed-in readers.';

  /**
   * Implements hook_node_access_records().
   *
   * @return list<array<string, mixed>>
   *   The grant records for the node.
   */
  #[Hook('node_access_records')]
  public function nodeAccessRecords(NodeInterface $node): array {
    if ($node->bundle() !== self::BUNDLE) {
      return [];
    }
    return [
      [
        'realm' => self::realmFor($node),
        'gid' => self::GID,
        'grant_view' => 1,
        'grant_update' => 0,
        'grant_delete' => 0,
        'langcode' => $node->language()->getId(),
      ],
    ];
  }

  /**
   * Implements hook_node_grants().
   *
   * @return array<string, list<int>>
   *   Realm => grant IDs held by the account.
   */
  #[Hook('node_grants')]
  public function nodeGrants(AccountInterface $account, string $operation): array {
    if ($operation !== 'view') {
      return [];
    }
    $grants = [self::REALM_PUBLIC => [self::GID]];
    if ($account->hasPermission(self::PERMISSION)) {
      $grants[self::REALM_RESTRICTED] = [self::GID];
    }
    if ($account->hasPermission(self::UNPUBLISHED_PERMISSION)) {
      $grants[self::REALM_UNPUBLISHED] = [self::GID];
    }
    return $grants;
  }

  /**
   * Implements hook_node_access().
   *
   * Grants already deny a published restricted item to users without the
   * permission. This makes the denial explicit and gives it a reason that
   * says "restricted", so consumers (the BFF) can tell "sign in to see this"
   * (401) apart from "does not exist for you" (404, drafts) without a second
   * request (D15). Drafts never get this reason: their existence stays hidden.
   */
  #[Hook('node_access')]
  public function nodeAccess(NodeInterface $node, string $operation, AccountInterface $account): AccessResultInterface {
    if ($operation !== 'view' || $node->bundle() !== self::BUNDLE || self::realmFor($node) !== self::REALM_RESTRICTED) {
      return AccessResult::neutral();
    }
    return AccessResult::forbiddenIf(
      !$account->hasPermission(self::PERMISSION),
      self::RESTRICTED_REASON,
    )->cachePerPermissions()->addCacheableDependency($node);
  }

  /**
   * Implements hook_jsonapi_ENTITY_TYPE_filter_access() for node.
   *
   * Lets accounts that may view any unpublished content filter among all
   * nodes in JSON:API collections. Which rows they actually get is still
   * decided by the node grants above.
   *
   * @return array<string, \Drupal\Core\Access\AccessResultInterface>
   *   Access results keyed by JSON:API filter subset.
   */
  #[Hook('jsonapi_node_filter_access')]
  public function jsonapiNodeFilterAccess(EntityTypeInterface $entity_type, AccountInterface $account): array {
    return [
      JsonApiFilter::AMONG_ALL => AccessResult::allowedIfHasPermission($account, self::UNPUBLISHED_PERMISSION),
    ];
  }

  /**
   * The single realm a knowledge_content node is granted under.
   */
  public static function realmFor(NodeInterface $node): string {
    if (!$node->isPublished()) {
      return self::REALM_UNPUBLISHED;
    }
    $level = $node->hasField('field_access_level') ? $node->get('field_access_level')->value : NULL;
    // Anything other than an explicit "public" is treated as restricted, so a
    // missing or unexpected value fails closed.
    return $level === 'public' ? self::REALM_PUBLIC : self::REALM_RESTRICTED;
  }

}
