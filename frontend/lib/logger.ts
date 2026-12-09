// Structured JSON logging to stdout (spec S11, "Logging").
// One line per event: { ts, level, service, requestId?, msg, ...fields }.
// Docker collects stdout; `docker compose logs frontend | grep <requestId>`
// follows one request.
import { currentRequestId } from './request-id';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const LEVELS: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };
const SERVICE = 'frontend';

const threshold = (): number => {
  const configured = process.env.LOG_LEVEL as LogLevel | undefined;
  return LEVELS[configured ?? 'info'] ?? LEVELS.info;
};

type Fields = Record<string, unknown>;

/** Serialises Error objects, which JSON.stringify would turn into {}. */
const normalise = (fields: Fields): Fields =>
  Object.fromEntries(
    Object.entries(fields).map(([k, v]) =>
      v instanceof Error ? [k, { name: v.name, message: v.message, stack: v.stack }] : [k, v],
    ),
  );

/** Formats one log line. Exported for tests. */
export function formatLine(level: LogLevel, msg: string, fields: Fields = {}): string {
  const requestId = currentRequestId();
  return JSON.stringify({
    ts: new Date().toISOString(),
    level,
    service: SERVICE,
    ...(requestId ? { requestId } : {}),
    msg,
    ...normalise(fields),
  });
}

function write(level: LogLevel, msg: string, fields?: Fields): void {
  if (LEVELS[level] < threshold()) return;
  const line = formatLine(level, msg, fields);
  if (level === 'error' || level === 'warn') process.stderr.write(line + '\n');
  else process.stdout.write(line + '\n');
}

export const logger = {
  debug: (msg: string, fields?: Fields) => write('debug', msg, fields),
  info: (msg: string, fields?: Fields) => write('info', msg, fields),
  warn: (msg: string, fields?: Fields) => write('warn', msg, fields),
  error: (msg: string, fields?: Fields) => write('error', msg, fields),
};
