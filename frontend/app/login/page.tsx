import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { LoginForm } from '@/components/forms/LoginForm';
import { currentUser } from '@/lib/content';
import { demoAccounts } from '@/lib/demo-accounts';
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
        Sign in to read signed-in only content, or to create and edit content if you are an editor.
        CMS administrators sign in to the CMS directly.
      </p>
      <DemoAccounts />
      <LoginForm next={next} />
    </div>
  );
}

/** Public demo only (DEMO_ACCOUNTS, decision D33): the throwaway logins, so visitors can try each role. */
function DemoAccounts() {
  const accounts = demoAccounts();
  if (accounts.length === 0) return null;
  return (
    <section className="kh-demo-accounts" aria-labelledby="demo-accounts-title">
      <h2 id="demo-accounts-title" className="kh-demo-accounts__title">
        Demo accounts
      </h2>
      <p className="kh-demo-accounts__note">
        Try each role. Content goes back to the sample set every night.
      </p>
      <dl className="kh-demo-accounts__list">
        {accounts.map((account) => (
          <div key={account.username}>
            <dt>
              Username <code>{account.username}</code>, password <code>{account.password}</code>
            </dt>
            <dd>{account.canDo}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
