// Health contract (docs/specs/S01-platform-compose.md, "Health endpoints").

export interface ReadinessResult {
  status: 'ok' | 'degraded';
  checks: { cms: 'ok' | 'fail' };
}

/** Readiness: the CMS answers its own /health within the timeout. */
export async function checkReadiness(
  cmsUrl: string,
  fetchImpl: typeof fetch = fetch,
  timeoutMs = 3000,
): Promise<ReadinessResult> {
  try {
    const res = await fetchImpl(`${cmsUrl}/health`, {
      signal: AbortSignal.timeout(timeoutMs),
      cache: 'no-store',
    });
    return res.ok
      ? { status: 'ok', checks: { cms: 'ok' } }
      : { status: 'degraded', checks: { cms: 'fail' } };
  } catch {
    return { status: 'degraded', checks: { cms: 'fail' } };
  }
}
