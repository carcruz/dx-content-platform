/**
 * Shared layout for full-page states: 404, the restricted-content sign-in prompt,
 * and the error / service-unavailable pages. Exactly one h1 per page.
 */
export function StatusPage({
  eyebrow,
  title,
  children,
  tone = 'neutral',
}: {
  eyebrow?: string;
  title: string;
  children: React.ReactNode;
  tone?: 'neutral' | 'warning';
}) {
  return (
    <section className={`kh-status kh-status--${tone}`} aria-labelledby="status-title">
      {eyebrow && <p className="kh-status__eyebrow">{eyebrow}</p>}
      <h1 id="status-title" className="vf-text vf-text-heading--1 kh-status__title">
        {title}
      </h1>
      <div className="kh-status__body | vf-stack vf-stack--400">{children}</div>
    </section>
  );
}
