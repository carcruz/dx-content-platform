import { execFileSync } from 'node:child_process';
import { repoRoot } from './env.js';

const compose = (...args: string[]): string =>
  execFileSync('docker', ['compose', ...args], { cwd: repoRoot, encoding: 'utf8' });

export interface ServiceState {
  Service: string;
  State: string;
  Health: string;
  Publishers: { URL: string; TargetPort: number; PublishedPort: number }[] | null;
}

/** `docker compose ps` for every service, parsed. */
export function composePs(): ServiceState[] {
  return compose('ps', '--all', '--format', 'json')
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line) as ServiceState);
}

export interface ComposeConfig {
  services: Record<
    string,
    {
      ports?: { target: number; published?: string }[];
      depends_on?: Record<string, { condition: string }>;
    }
  >;
}

/** The fully resolved compose model. */
export function composeConfig(): ComposeConfig {
  return JSON.parse(compose('config', '--format', 'json')) as ComposeConfig;
}

export function composeConfigWarnings(): string {
  // `config -q` prints warnings on stderr and nothing on stdout when valid.
  return execFileSync('docker', ['compose', 'config', '-q'], {
    cwd: repoRoot,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

export function composeLogs(service: string, since = '5m'): string {
  return compose('logs', '--no-color', '--since', since, service);
}
