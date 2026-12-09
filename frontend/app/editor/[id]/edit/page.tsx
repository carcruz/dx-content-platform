import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { KnowledgeForm } from '@/components/forms/KnowledgeForm';
import { ApiError } from '@/lib/api/errors';
import { getKnowledge, listCategories } from '@/lib/content';
import { requireEditorPage } from '@/lib/editor-guard';

export const metadata: Metadata = { title: 'Edit content', robots: { index: false } };

type Props = { params: Promise<{ id: string }> };

/** Edit Knowledge Content, prefilled (S10). Editors only; drafts included. */
export default async function EditContentPage({ params }: Props) {
  await connection();
  const { id } = await params;
  const auth = await requireEditorPage(`/editor/${id}/edit`);
  const [item, categories] = await Promise.all([
    getKnowledge(id, auth).catch((error: unknown) => {
      if (error instanceof ApiError && (error.status === 404 || error.status === 400)) notFound();
      throw error;
    }),
    listCategories(),
  ]);
  return (
    <div className="kh-container kh-narrow">
      <p className="kh-detail__back">
        <Link className="vf-link" href={`/knowledge/${item.id}`}>
          ← Back to the item
        </Link>
      </p>
      <h1 className="vf-text vf-text-heading--1">Edit: {item.title}</h1>
      <KnowledgeForm categories={categories} item={item} />
    </div>
  );
}
