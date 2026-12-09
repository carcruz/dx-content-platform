<?php

declare(strict_types=1);

namespace Drupal\Tests\knowledge_access\Kernel;

use Drupal\field\Entity\FieldConfig;
use Drupal\field\Entity\FieldStorageConfig;
use Drupal\KernelTests\KernelTestBase;
use Drupal\knowledge_access\Hook\KnowledgeAccessHooks;
use Drupal\node\Entity\Node;
use Drupal\node\Entity\NodeType;
use Drupal\Tests\user\Traits\UserCreationTrait;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\Attributes\Group;

/**
 * AC-S05-07: grants for every access level and status combination.
 */
#[Group('knowledge_access')]
final class KnowledgeAccessGrantsTest extends KernelTestBase {

  use UserCreationTrait;

  /**
   * {@inheritdoc}
   */
  protected static $modules = [
    'system',
    'user',
    'field',
    'text',
    'filter',
    'options',
    'node',
    'workflows',
    'content_moderation',
    'knowledge_access',
  ];

  /**
   * {@inheritdoc}
   */
  protected function setUp(): void {
    parent::setUp();
    $this->installEntitySchema('user');
    $this->installEntitySchema('node');
    $this->installSchema('node', ['node_access']);
    $this->installConfig(['filter', 'node']);
    NodeType::create(['type' => 'knowledge_content', 'name' => 'Knowledge Content'])->save();
    NodeType::create(['type' => 'page', 'name' => 'Page'])->save();
    FieldStorageConfig::create([
      'field_name' => 'field_access_level',
      'entity_type' => 'node',
      'type' => 'list_string',
      'settings' => ['allowed_values' => ['public' => 'Public', 'restricted' => 'Restricted']],
    ])->save();
    FieldConfig::create([
      'field_name' => 'field_access_level',
      'entity_type' => 'node',
      'bundle' => 'knowledge_content',
      'label' => 'Access level',
    ])->save();
    // Take uid 1 so no test account is the superuser.
    $this->createUser();
  }

  /**
   * Access level, published flag, expected realm.
   *
   * @return array<string, array{string, bool, string}>
   *   The cases.
   */
  public static function combinations(): array {
    return [
      'public published' => ['public', TRUE, KnowledgeAccessHooks::REALM_PUBLIC],
      'restricted published' => ['restricted', TRUE, KnowledgeAccessHooks::REALM_RESTRICTED],
      'public draft' => ['public', FALSE, KnowledgeAccessHooks::REALM_UNPUBLISHED],
      'restricted draft' => ['restricted', FALSE, KnowledgeAccessHooks::REALM_UNPUBLISHED],
    ];
  }

  /**
   * Each node gets exactly one view grant in the expected realm (AC-S05-07).
   */
  #[DataProvider('combinations')]
  public function testGrantRecords(string $level, bool $published, string $realm): void {
    $node = Node::create([
      'type' => 'knowledge_content',
      'title' => "$level item",
      'field_access_level' => $level,
      'status' => (int) $published,
    ]);
    $node->save();

    $rows = \Drupal::database()->select('node_access', 'na')
      ->fields('na', ['realm', 'gid', 'grant_view', 'grant_update', 'grant_delete'])
      ->condition('nid', $node->id())
      ->execute()
      ->fetchAll(\PDO::FETCH_ASSOC);

    $this->assertSame([
      [
        'realm' => $realm,
        'gid' => '1',
        'grant_view' => '1',
        'grant_update' => '0',
        'grant_delete' => '0',
      ],
    ], $rows);
  }

  /**
   * Who can view each combination, through node access (AC-S05-07).
   */
  public function testViewAccessMatrix(): void {
    $reader = $this->createUser(['access content', 'view restricted knowledge content']);
    $editor = $this->createUser(['access content', 'view restricted knowledge content', 'view any unpublished content']);
    $plain = $this->createUser(['access content']);

    $expected = [
      // [level, published] => [no permission, reader, editor].
      'public:1' => [TRUE, TRUE, TRUE],
      'restricted:1' => [FALSE, TRUE, TRUE],
      'public:0' => [FALSE, FALSE, TRUE],
      'restricted:0' => [FALSE, FALSE, TRUE],
    ];
    foreach ($expected as $key => [$plain_can, $reader_can, $editor_can]) {
      [$level, $published] = explode(':', $key);
      $node = Node::create([
        'type' => 'knowledge_content',
        'title' => $key,
        'field_access_level' => $level,
        'status' => (int) $published,
      ]);
      $node->save();
      \Drupal::entityTypeManager()->getAccessControlHandler('node')->resetCache();
      $this->assertSame($plain_can, $node->access('view', $plain), "$key: user without the permission");
      $this->assertSame($reader_can, $node->access('view', $reader), "$key: reader");
      // The editor's draft access in the full site also comes from
      // content_moderation; here the grant realm alone must allow it.
      $this->assertSame($editor_can, $node->access('view', $editor), "$key: editor");
    }
  }

  /**
   * Restricted denials give a "restricted" reason, drafts do not (AC-S05-07).
   */
  public function testRestrictedReason(): void {
    $plain = $this->createUser(['access content']);
    $restricted = $this->knowledgeNode('restricted', TRUE);
    $draft = $this->knowledgeNode('restricted', FALSE);

    $result = $restricted->access('view', $plain, TRUE);
    $this->assertTrue($result->isForbidden());
    $this->assertStringContainsString('restricted', $result->getReason());

    $result = $draft->access('view', $plain, TRUE);
    $this->assertFalse($result->isAllowed());
    $this->assertStringNotContainsString('restricted', (string) ($result->getReason() ?? ''));
  }

  /**
   * Saving rewrites the grant (AC-S05-07, AC-S05-05).
   */
  public function testGrantFollowsChanges(): void {
    $node = $this->knowledgeNode('restricted', TRUE);
    $this->assertSame(KnowledgeAccessHooks::REALM_RESTRICTED, $this->realm((int) $node->id()));
    $node->set('field_access_level', 'public')->save();
    $this->assertSame(KnowledgeAccessHooks::REALM_PUBLIC, $this->realm((int) $node->id()));
    $node->setUnpublished()->save();
    $this->assertSame(KnowledgeAccessHooks::REALM_UNPUBLISHED, $this->realm((int) $node->id()));
  }

  /**
   * Other content types are left to core (AC-S05-07).
   */
  public function testOtherBundlesUntouched(): void {
    $page = Node::create(['type' => 'page', 'title' => 'p', 'status' => 1]);
    $page->save();
    $this->assertSame('all', $this->realm((int) $page->id()));
  }

  /**
   * Creates and saves a knowledge_content node.
   */
  private function knowledgeNode(string $level, bool $published): Node {
    $node = Node::create([
      'type' => 'knowledge_content',
      'title' => "$level item",
      'field_access_level' => $level,
      'status' => (int) $published,
    ]);
    $node->save();
    return $node;
  }

  /**
   * The single realm stored for a node.
   */
  private function realm(int $nid): string {
    return (string) \Drupal::database()->select('node_access', 'na')
      ->fields('na', ['realm'])
      ->condition('nid', $nid)
      ->execute()
      ->fetchField();
  }

}
