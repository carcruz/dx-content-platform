<?php

declare(strict_types=1);

namespace Drupal\platform_health\Controller;

use Drupal\Core\Database\Connection;
use Drupal\Core\DependencyInjection\AutowireTrait;
use Drupal\Core\DependencyInjection\ContainerInjectionInterface;
use Psr\Log\LoggerInterface;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Component\HttpFoundation\JsonResponse;

/**
 * Reports whether Drupal can serve requests and reach its database.
 */
final class HealthController implements ContainerInjectionInterface {

  use AutowireTrait;

  public function __construct(
    private readonly Connection $database,
    #[Autowire(service: 'logger.channel.platform_health')]
    private readonly LoggerInterface $logger,
  ) {}

  /**
   * Returns 200 when every check passes, 503 otherwise.
   */
  public function check(): JsonResponse {
    $checks = ['database' => 'ok'];
    try {
      $this->database->query('SELECT 1')->fetchField();
    }
    catch (\Throwable $e) {
      $checks['database'] = 'error';
      $this->logger->error('Health check: database query failed: @message', ['@message' => $e->getMessage()]);
    }
    $healthy = !in_array('error', $checks, TRUE);
    return self::response($healthy, $checks);
  }

  /**
   * Builds the uncacheable health response.
   *
   * @param bool $healthy
   *   Whether every check passed.
   * @param array<string, string> $checks
   *   Check name => "ok" or "error".
   */
  public static function response(bool $healthy, array $checks): JsonResponse {
    $response = new JsonResponse(
      ['status' => $healthy ? 'ok' : 'error', 'checks' => $checks],
      $healthy ? 200 : 503,
    );
    $response->headers->set('Cache-Control', 'no-store, max-age=0');
    return $response;
  }

}
