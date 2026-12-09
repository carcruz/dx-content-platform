// Runtime settings for the content API, read at call time (container env, test overrides).

/** Base URL of Drupal inside the Compose network. Never sent to browsers. */
export const cmsInternalUrl = (): string => process.env.CMS_INTERNAL_URL ?? 'http://cms:8080';

/** Base URL browsers use for public CMS assets (featured images, inline images). */
export const cmsPublicUrl = (): string => process.env.CMS_PUBLIC_URL ?? 'http://localhost:8080';

/** Upper bound for one upstream call, so a hung CMS gives 503 within 5s (AC-S07-09). */
export const upstreamTimeoutMs = (): number => Number(process.env.CMS_TIMEOUT_MS ?? 4000);
