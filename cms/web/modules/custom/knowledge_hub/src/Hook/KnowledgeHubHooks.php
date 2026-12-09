<?php

declare(strict_types=1);

namespace Drupal\knowledge_hub\Hook;

use Drupal\Core\Entity\EntityTypeInterface;
use Drupal\Core\Hook\Attribute\Hook;

/**
 * Content model rules that config alone cannot express (spec S03).
 */
final class KnowledgeHubHooks {

  /**
   * Maximum length of the plain-text summary.
   */
  public const SUMMARY_MAX_LENGTH = 1000;

  /**
   * Implements hook_entity_bundle_field_info_alter().
   *
   * @param \Drupal\Core\Field\FieldDefinitionInterface[] $fields
   *   The bundle's field definitions.
   * @param \Drupal\Core\Entity\EntityTypeInterface $entity_type
   *   The entity type.
   * @param string $bundle
   *   The bundle.
   */
  #[Hook('entity_bundle_field_info_alter')]
  public function entityBundleFieldInfoAlter(array &$fields, EntityTypeInterface $entity_type, string $bundle): void {
    if ($entity_type->id() === 'node' && $bundle === 'knowledge_content' && isset($fields['field_summary'])) {
      /** @var \Drupal\field\FieldConfigInterface $summary */
      $summary = $fields['field_summary'];
      $summary->addPropertyConstraints('value', [
        'Length' => ['max' => self::SUMMARY_MAX_LENGTH],
      ]);
    }
  }

}
