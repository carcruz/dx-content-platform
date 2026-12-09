'use client';

/**
 * Footer link to bring the welcome tips back (D34). A form post to /tips; `next` is the
 * current page when JavaScript runs, the home page otherwise.
 */
export function ShowTipsAgain() {
  return (
    <form
      method="post"
      action="/tips"
      className="kh-footer__tips"
      onSubmit={(event) => {
        const next = event.currentTarget.elements.namedItem('next') as HTMLInputElement;
        next.value = `${window.location.pathname}${window.location.search}`;
      }}
    >
      <input type="hidden" name="action" value="show" />
      <input type="hidden" name="next" value="/" />
      <button type="submit" className="kh-footer__tips-button">
        Show welcome tips again
      </button>
    </form>
  );
}
