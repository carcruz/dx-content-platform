const formatter = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

const parse = (value: string) => new Date(value.length === 10 ? `${value}T00:00:00Z` : value);

/** A date as text, e.g. "12 March 2026", for use inside a sentence. */
export function formatDate(value: string): string {
  const date = parse(value);
  return Number.isNaN(date.getTime()) ? value : formatter.format(date);
}

/** A machine-readable `<time>` with a human date, e.g. "12 March 2026" (WCAG: dates in `<time datetime>`). */
export function FormattedDate({ value, className }: { value: string; className?: string }) {
  const date = parse(value);
  if (Number.isNaN(date.getTime())) return <span className={className}>{value}</span>;
  return (
    <time dateTime={value} className={className}>
      {formatter.format(date)}
    </time>
  );
}
