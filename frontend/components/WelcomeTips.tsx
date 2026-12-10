import Link from 'next/link';
import { cookies } from 'next/headers';
import { DEMO_LINKS, isPublicDemo } from '@/lib/demo-accounts';
import { parseHiddenTips, TIPS_COOKIE, type TipsRole } from '@/lib/tips';
import { DismissibleTips } from './DismissibleTips';

/**
 * First-run guidance for each role (D34): what this person can do and where to start.
 * The title is not a heading: the strip comes before the page's h1, and heading order
 * stays h1 first. The section is labelled by it instead.
 * It only describes what the role can do in general; it never names or counts items the
 * person cannot see, so it reveals nothing the server would not show them.
 */
export async function WelcomeTips({ role, next }: { role: TipsRole; next: string }) {
  if (parseHiddenTips((await cookies()).get(TIPS_COOKIE)?.value).has(role)) return null;
  const titleId = `tips-${role}-title`;
  return (
    <DismissibleTips role={role} next={next} titleId={titleId}>
      {role === 'visitor' && (
        <>
          <p id={titleId} className="kh-tips__title">
            New here? Start with a search
          </p>
          <p className="kh-tips__text">
            Anyone can read the published news, guidance, policies and reports below. Staff and
            partners can{' '}
            <Link className="vf-link" href="/login">
              sign in
            </Link>{' '}
            to also read items marked Signed-in only.
          </p>
          {isPublicDemo() && (
            <p className="kh-tips__text">
              This site is the live demo of a technical assessment. Read{' '}
              <a className="vf-link" href={DEMO_LINKS.docs}>
                how it was built
              </a>
              , browse{' '}
              <a className="vf-link" href={DEMO_LINKS.repo}>
                the code on GitHub
              </a>
              , or sign in with a demo account to try each role.
            </p>
          )}
        </>
      )}
      {role === 'reader' && (
        <>
          <p id={titleId} className="kh-tips__title">
            You are signed in, so you can read more
          </p>
          <p className="kh-tips__text">
            Items marked <span className="vf-badge vf-badge--secondary">Signed-in only</span> now
            appear in the listing and in search, next to public content. They are for signed-in
            readers, not the public.
          </p>
        </>
      )}
      {role === 'editor' && (
        <>
          <p id={titleId} className="kh-tips__title">
            How publishing works
          </p>
          <p className="kh-tips__text">Nothing goes public until you choose Publish.</p>
          <ol className="kh-tips__steps">
            <li>
              <strong>Write a draft.</strong> Drafts are visible to editors only.
            </li>
            <li>
              <strong>Check it.</strong> The item page says exactly who can see it.
            </li>
            <li>
              <strong>Publish</strong> to everyone, or to signed-in readers only. Edit it again at
              any time.
            </li>
          </ol>
          <p className="kh-tips__text">
            <Link className="vf-button vf-button--primary vf-button--sm" href="/editor/new">
              Create a draft
            </Link>
          </p>
        </>
      )}
    </DismissibleTips>
  );
}
