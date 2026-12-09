// Content facade for pages: the in-process content API (@/lib/api/knowledge, spec S07),
// or the seed-backed mock when API_MOCK=1 (frontend development without the CMS).
// Both expose identical signatures; pages import from here only.
import * as api from '@/lib/api/knowledge';
import type { Auth } from '@/lib/api/types';
import * as mock from '@/lib/mock/knowledge';

export const isMock = (): boolean => process.env.API_MOCK === '1';
// Only the fixed contract functions (spec S07); the API module may export more helpers.
type ContentApi = Pick<typeof api, 'listKnowledge' | 'getKnowledge' | 'listCategories'>;
const impl = (): ContentApi => (isMock() ? mock : api);

export const listKnowledge: typeof api.listKnowledge = (query, auth) =>
  impl().listKnowledge(query, auth);
export const getKnowledge: typeof api.getKnowledge = (id, auth) => impl().getKnowledge(id, auth);
export const listCategories: typeof api.listCategories = () => impl().listCategories();

/**
 * Who is browsing. Anonymous until the BFF session lands (spec S06/S10); then this
 * resolves the session cookie into a bearer token on the server.
 */
export async function currentAuth(): Promise<Auth> {
  return { kind: 'anonymous' };
}
