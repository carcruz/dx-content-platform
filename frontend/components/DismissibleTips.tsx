'use client';

import { useRef, useState } from 'react';
import type { TipsRole } from '@/lib/tips';

/**
 * The welcome strip's frame (D34): inline in the page, never a modal, so it blocks nothing
 * and there is no focus to trap. "Hide these tips" is a real form post to /tips (works
 * without JavaScript). With JavaScript it hides in place, moves focus to the page heading
 * and says what happened in a live region that stays in the page.
 */
export function DismissibleTips({
  role,
  next,
  titleId,
  children,
}: {
  role: TipsRole;
  next: string;
  titleId: string;
  children: React.ReactNode;
}) {
  const [hidden, setHidden] = useState(false);
  const [message, setMessage] = useState('');
  const form = useRef<HTMLFormElement>(null);

  async function hide(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      const res = await fetch('/tips', {
        method: 'POST',
        body: new FormData(form.current!),
        headers: { Accept: 'application/json' },
        credentials: 'same-origin',
      });
      if (!res.ok) throw new Error(String(res.status));
    } catch {
      form.current?.submit(); // the plain form post still works
      return;
    }
    setHidden(true);
    setMessage('Tips hidden. You can show them again from the link at the bottom of the page.');
    const heading = document.querySelector<HTMLElement>('main h1');
    if (heading) {
      heading.tabIndex = -1;
      heading.focus();
    }
  }

  return (
    <div className="kh-tips-slot">
      <p className="vf-u-sr-only" role="status">
        {message}
      </p>
      {!hidden && (
        <section className={`kh-tips kh-tips--${role}`} aria-labelledby={titleId}>
          <div className="kh-container kh-tips__inner">
            <div className="kh-tips__content">{children}</div>
            <form ref={form} method="post" action="/tips" className="kh-tips__hide" onSubmit={hide}>
              <input type="hidden" name="role" value={role} />
              <input type="hidden" name="next" value={next} />
              <button type="submit" className="kh-tips__hide-button">
                Hide these tips
              </button>
            </form>
          </div>
        </section>
      )}
    </div>
  );
}
