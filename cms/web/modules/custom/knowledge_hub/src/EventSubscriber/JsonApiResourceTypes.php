<?php

declare(strict_types=1);

namespace Drupal\knowledge_hub\EventSubscriber;

use Drupal\jsonapi\ResourceType\ResourceTypeBuildEvent;
use Drupal\jsonapi\ResourceType\ResourceTypeBuildEvents;
use Symfony\Component\EventDispatcher\EventSubscriberInterface;

/**
 * Exposes only the JSON:API resource types consumers need (AC-S03-08).
 *
 * JSON:API is internal (the public contract is /api/v1), so everything not
 * on this allowlist (config entities, consumers, tokens, other bundles) is
 * disabled. Access to what remains is still enforced per entity and field:
 * for example, user e-mail addresses stay hidden by core field access.
 */
final class JsonApiResourceTypes implements EventSubscriberInterface {

  /**
   * Resource types that stay enabled.
   */
  public const ALLOWED = [
    'node--knowledge_content',
    'taxonomy_term--category',
    'taxonomy_term--tags',
    // Featured images and supporting documents are file relationships.
    'file--file',
    // Node author (uid) relationship; core field access hides e-mail etc.
    'user--user',
  ];

  /**
   * {@inheritdoc}
   */
  public static function getSubscribedEvents(): array {
    return [ResourceTypeBuildEvents::BUILD => 'onBuild'];
  }

  /**
   * Disables every resource type that is not allowlisted.
   */
  public function onBuild(ResourceTypeBuildEvent $event): void {
    if (!in_array($event->getResourceTypeName(), self::ALLOWED, TRUE)) {
      $event->disableResourceType();
    }
  }

}
