import { describe, expect, it } from 'vitest';
import { composeConfig, composeConfigWarnings, composePs } from '../support/docker.js';
import { env } from '../support/env.js';

// Spec S01: docs/specs/S01-platform-compose.md
describe('S01 platform', () => {
  it('[AC-S01-01] every service is running, and healthy where it has a healthcheck', () => {
    const services = composePs();
    expect(services.map((s) => s.Service).sort()).toEqual(
      [
        'blackbox',
        'cadvisor',
        'cms',
        'db',
        'frontend',
        'grafana',
        'mysqld-exporter',
        'prometheus',
      ].sort(),
    );
    const notHealthy = services
      .filter((s) => s.State !== 'running' || (s.Health !== '' && s.Health !== 'healthy'))
      .map((s) => `${s.Service}: ${s.State}/${s.Health}`);
    expect(notHealthy).toEqual([]);
  });

  it('[AC-S01-02] docker compose config validates without warnings', () => {
    expect(composeConfigWarnings().trim()).toBe('');
  });

  it('[AC-S01-03] only the frontend, Grafana, CMS and Prometheus ports are published', () => {
    const published = Object.values(composeConfig().services)
      .flatMap((s) => s.ports ?? [])
      .map((p) => Number(p.published))
      .sort((a, b) => a - b);
    const { frontend, grafana, cms, prometheus } = env.ports;
    expect(published).toEqual([frontend, grafana, cms, prometheus].sort((a, b) => a - b));
  });

  it('[AC-S01-04] the database is not published on the host', () => {
    expect(composeConfig().services.db?.ports ?? []).toEqual([]);
  });

  it('[AC-S01-07] services start in dependency order, gated on health', () => {
    const { services } = composeConfig();
    expect(services.cms?.depends_on?.db?.condition).toBe('service_healthy');
    expect(services.frontend?.depends_on?.cms?.condition).toBe('service_healthy');
    expect(services.grafana?.depends_on?.prometheus?.condition).toBe('service_healthy');
  });
});
