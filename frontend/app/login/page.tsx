import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { LoginForm } from '@/components/forms/LoginForm';
import { currentUser } from '@/lib/content';
import { safeNext } from '@/lib/safe-next';

export const metadata: Metadata = { title: 'Sign in', robots: { index: false } };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/** Sign in (S10). Already signed in: straight on to `next`. */
export default async function LoginPage({ searchParams }: Props) {
  await connection();
  const next = safeNext((await searchParams).next);
  if (await currentUser()) redirect(next);
  return (
    <div className="kh-container kh-narrow">
      <h1 className="vf-text vf-text-heading--1">Sign in</h1>
      <p className="vf-text-body vf-text-body--2">
        Sign in to read restricted content, or to create and edit content if you are an editor. CMS
        administrators sign in to the CMS directly.
      </p>
      <LoginForm next={next} />
    </div>
  );
}
