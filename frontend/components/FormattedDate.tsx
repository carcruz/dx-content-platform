const formatter = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

/** A machine-readable `<time>` with a human date, e.g. "12 March 2026" (WCAG: dates in `<time datetime>`). */
export function FormattedDate({ value, className }: { value: string; className?: string }) {
  const date = new Date(value.length === 10 ? `${value}T00:00:00Z` : value);
  if (Number.isNaN(date.getTime())) return <span className={className}>{value}</span>;
  return (
    <time dateTime={value} className={className}>
      {formatter.format(date)}
    </time>
  );
}
