import type { AccessLevel } from '@/lib/api/types';

/** Who can read a published item, as a sentence subject ("Everyone can read it"). */
export const audience = (access: AccessLevel): string =>
  access === 'restricted' ? 'Only signed-in users' : 'Everyone';
