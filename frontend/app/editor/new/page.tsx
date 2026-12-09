import type { Metadata } from 'next';
import { connection } from 'next/server';
import { KnowledgeForm } from '@/components/forms/KnowledgeForm';
import { listCategories } from '@/lib/content';
import { requireEditorPage } from '@/lib/editor-guard';

export const metadata: Metadata = { title: 'New content', robots: { index: false } };

/** Create Knowledge Content (S10). Editors only. */
export default async function NewContentPage() {
  await connection();
  await requireEditorPage('/editor/new');
  const categories = await listCategories();
  return (
    <div className="kh-container kh-narrow">
      <h1 className="vf-text vf-text-heading--1">New content</h1>
      <p className="vf-text-body vf-text-body--2">
        Fields marked (required) must be filled in. Drafts are visible to editors only.
      </p>
      <KnowledgeForm categories={categories} />
    </div>
  );
}
