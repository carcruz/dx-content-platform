<?php

declare(strict_types=1);

namespace Drupal\knowledge_hub\OAuth;

use Drupal\simple_oauth\Entities\ClientEntityInterface as DrupalClientEntityInterface;
use Drupal\simple_oauth\Entities\ScopeEntity;
use League\OAuth2\Server\Entities\ClientEntityInterface;
use League\OAuth2\Server\Entities\ScopeEntityInterface;
use League\OAuth2\Server\Repositories\ScopeRepositoryInterface;

/**
 * Uses the consumer's scopes when a password grant request names none.
 *
 * In simple_oauth 6 a token's roles come only from its scopes. Our scopes map
 * one-to-one to the reader and editor roles, and simple_oauth intersects them
 * with the user's own roles, so a reader's token never gains editor rights.
 * Without this, clients (the BFF, other channels) would have to know the
 * scope names; with it they just send username and password.
 */
final class PasswordGrantDefaultScopes implements ScopeRepositoryInterface {

  public function __construct(
    private readonly ScopeRepositoryInterface $inner,
  ) {}

  /**
   * {@inheritdoc}
   */
  public function getScopeEntityByIdentifier(string $identifier): ?ScopeEntityInterface {
    return $this->inner->getScopeEntityByIdentifier($identifier);
  }

  /**
   * {@inheritdoc}
   */
  public function finalizeScopes(array $scopes, string $grantType, ClientEntityInterface $clientEntity, string|null $userIdentifier = NULL, ?string $authCodeId = NULL): array {
    if ($grantType === 'password' && $scopes === [] && $clientEntity instanceof DrupalClientEntityInterface) {
      $consumer = $clientEntity->getDrupalEntity();
      if ($consumer->hasField('scopes')) {
        foreach ($consumer->get('scopes')->getScopes() as $scope) {
          $scopes[] = new ScopeEntity($scope);
        }
      }
    }
    return $this->inner->finalizeScopes($scopes, $grantType, $clientEntity, $userIdentifier, $authCodeId);
  }

}
