type Reading = {
  id: string;
  measuredAt: string;
  source: string;
  value: number;
};

export function VitalTrend({
  label,
  readings,
  date,
}: {
  label: string;
  readings: Reading[];
  date: Intl.DateTimeFormat;
}) {
  if (readings.length < 2) return null;

  const values = readings.map(({ value }) => value);
  const minimum = Math.min(...values);
  const maximum = Math.max(...values);
  const positions = readings.map(({ value }, index) => ({
    x: 16 + (288 * index) / (readings.length - 1),
    y:
      maximum === minimum
        ? 54
        : 92 - (76 * (value - minimum)) / (maximum - minimum),
  }));

  return (
    <figure className="min-w-0 space-y-2 rounded-lg border border-border p-3">
      <figcaption className="font-semibold">{label}</figcaption>
      <p className="text-xs text-muted-foreground">
        Observed range {minimum} to {maximum} · Oldest to newest
      </p>
      <svg
        aria-hidden="true"
        viewBox="0 0 320 108"
        className="block w-full text-primary"
      >
        <path
          d="M16 16H304 M16 54H304 M16 92H304"
          stroke="currentColor"
          opacity=".16"
        />
        <polyline
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          points={positions.map(({ x, y }) => `${x},${y}`).join(" ")}
        />
        {positions.map(({ x, y }, index) => (
          <circle
            key={readings[index].id}
            cx={x}
            cy={y}
            r={4}
            fill="currentColor"
          />
        ))}
      </svg>
      <table className="w-full text-left text-xs">
        <caption className="sr-only">{label} measurements</caption>
        <thead>
          <tr>
            <th scope="col">Recorded</th>
            <th scope="col">Value</th>
            <th scope="col">Source</th>
          </tr>
        </thead>
        <tbody>
          {readings.map(({ id, measuredAt, source, value }) => (
            <tr key={id} className="border-t border-border">
              <td className="py-1">
                <time dateTime={measuredAt}>
                  {date.format(new Date(measuredAt))}
                </time>
              </td>
              <td>{value}</td>
              <td>{source}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
