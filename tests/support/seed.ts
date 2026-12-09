import { readFileSync } from 'node:fs';
import path from 'node:path';
import { repoRoot, type Role } from './env.js';

// The seed fixture is the single source of truth for expected data (spec S04).
export interface SeedItem {
  uuid: string;
  key: string;
  title: string;
  summary: string;
  category: string;
  tags: string[];
  contentOwner: string;
  publishedDate: string;
  accessLevel: 'public' | 'restricted';
  status: 'published' | 'draft';
  featuredImage: { file: string; alt: string } | null;
  supportingDocument: { file: string } | null;
}

interface SeedFile {
  searchFixtures: {
    keyword: string;
    expected: Record<'anonymous' | 'reader' | 'editor' | 'editorAny', number>;
    noResultsKeyword: string;
  };
  categories: { uuid: string; name: string }[];
  items: SeedItem[];
}

export const seed: SeedFile = JSON.parse(
  readFileSync(path.join(repoRoot, 'cms/scripts/seed/content.json'), 'utf8'),
);

/** Items a role can see in the default (published) listing. */
export const visibleTo = (role: Role): SeedItem[] =>
  seed.items.filter(
    (i) =>
      i.status === 'published' &&
      (i.accessLevel === 'public' || role === 'reader' || role === 'editor' || role === 'admin'),
  );

/** First seeded item with the given access level and status (PP, RP, PD, RD in S05). */
export const sample = (
  accessLevel: SeedItem['accessLevel'],
  status: SeedItem['status'],
): SeedItem => {
  const item = seed.items.find((i) => i.accessLevel === accessLevel && i.status === status);
  if (!item) throw new Error(`No seeded item with ${accessLevel}/${status}`);
  return item;
};

export const categoryId = (name: string): string => {
  const cat = seed.categories.find((c) => c.name === name);
  if (!cat) throw new Error(`Unknown seeded category ${name}`);
  return cat.uuid;
};
