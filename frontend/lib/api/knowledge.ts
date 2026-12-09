// In-process content API used by pages (S09) and /api/v1 route handlers (S07).
// CONTRACT STUBS: the signatures are fixed; spec S07 implements the bodies.
// Every function throws ApiError for error outcomes (see docs/specs/S05 matrix).
import { ApiError } from './errors';
import type { Auth, KnowledgeDetail, KnowledgeList, KnowledgeQuery, Term } from './types';

const notImplemented = (): never => {
  throw new ApiError(503, 'upstream_unavailable', 'Content API not implemented yet (spec S07)');
};

export async function listKnowledge(query: KnowledgeQuery, auth: Auth): Promise<KnowledgeList> {
  void query;
  void auth;
  return notImplemented();
}

export async function getKnowledge(id: string, auth: Auth): Promise<KnowledgeDetail> {
  void id;
  void auth;
  return notImplemented();
}

export async function listCategories(): Promise<Term[]> {
  return notImplemented();
}

export async function listTags(): Promise<Term[]> {
  return notImplemented();
}
