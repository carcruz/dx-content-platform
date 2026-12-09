import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

// Same values the stack was started with: the repo-root .env (copied from .env.example).
const envFile = path.join(repoRoot, '.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

const required = (name: string): string => {
  const value = process.env[name];
  if (!value) throw new Error(`Missing env var ${name}: run \`make env\` first`);
  return value;
};

export type Role = 'anonymous' | 'reader' | 'editor' | 'admin';
export type SignedInRole = Exclude<Role, 'anonymous'>;

export const env = {
  // Overridable so suites can run inside the Compose network (e.g. http://frontend:3000).
  frontendUrl:
    process.env.TEST_FRONTEND_URL ?? process.env.FRONTEND_PUBLIC_URL ?? 'http://localhost:3000',
  cmsUrl: process.env.TEST_CMS_URL ?? process.env.CMS_PUBLIC_URL ?? 'http://localhost:8080',
  prometheusUrl:
    process.env.TEST_PROMETHEUS_URL ?? `http://localhost:${process.env.PROMETHEUS_PORT ?? '9090'}`,
  grafanaUrl:
    process.env.TEST_GRAFANA_URL ?? `http://localhost:${process.env.GRAFANA_PORT ?? '3001'}`,
  /** Host ports from .env (S01 contract). */
  ports: {
    frontend: Number(process.env.FRONTEND_PORT ?? 3000),
    grafana: Number(process.env.GRAFANA_PORT ?? 3001),
    cms: Number(process.env.CMS_PORT ?? 8080),
    prometheus: Number(process.env.PROMETHEUS_PORT ?? 9090),
  },
  get frontendOrigin(): string {
    return required('FRONTEND_PUBLIC_URL');
  },
  credentials(role: SignedInRole): { username: string; password: string } {
    const passwordVar = {
      admin: 'DRUPAL_ADMIN_PASSWORD',
      editor: 'DRUPAL_EDITOR_PASSWORD',
      reader: 'DRUPAL_READER_PASSWORD',
    }[role];
    return { username: role, password: required(passwordVar) };
  },
  oauthClient(which: 'bff' | 'other'): { id: string; secret: string } {
    return which === 'bff'
      ? { id: required('OAUTH_CLIENT_ID'), secret: required('OAUTH_CLIENT_SECRET') }
      : { id: required('OAUTH_OTHER_CLIENT_ID'), secret: required('OAUTH_OTHER_CLIENT_SECRET') };
  },
  grafanaAuth(): string {
    const user = required('GRAFANA_ADMIN_USER');
    const pass = required('GRAFANA_ADMIN_PASSWORD');
    return 'Basic ' + Buffer.from(`${user}:${pass}`).toString('base64');
  },
};
