'use client';

import { useEffect, useState } from 'react';

interface Shown {
  title: string;
  meta: string;
}

/**
 * Names the band under the pointer or with keyboard focus (spec S14). It is a line of text
 * in the page, not a tooltip over the chart, so it covers nothing (WCAG 1.4.13). Hidden from
 * screen readers: each band's link already carries the same words as its name.
 */
export function GelCaption({ gelId }: { gelId: string }) {
  const [shown, setShown] = useState<Shown | null>(null);

  useEffect(() => {
    const gel = document.getElementById(gelId);
    if (!gel) return;
    const show = (event: Event) => {
      const band = (event.target as Element | null)?.closest<HTMLElement>('[data-title]');
      if (band) setShown({ title: band.dataset.title ?? '', meta: band.dataset.meta ?? '' });
    };
    gel.addEventListener('focusin', show);
    gel.addEventListener('pointerover', show);
    return () => {
      gel.removeEventListener('focusin', show);
      gel.removeEventListener('pointerover', show);
    };
  }, [gelId]);

  return (
    <p className="kh-gel-caption" aria-hidden="true" data-testid="gel-caption">
      {shown ? (
        <>
          <strong className="kh-gel-caption__title">{shown.title}</strong>
          <span className="kh-gel-caption__meta">{shown.meta}</span>
        </>
      ) : (
        <span className="kh-gel-caption__meta">
          Point at a band, or move to it with Tab, to see its title here.
        </span>
      )}
    </p>
  );
}
