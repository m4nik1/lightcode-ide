import { useEffect, useState } from "react";
import { relativeTime } from "@/lib/relativeTime";

type RelativeTimeProps = {
  /** Milliseconds since the epoch. */
  timestamp: number;
  className?: string;
};

/** A short "1h"-style age that keeps itself current. */
export function RelativeTime({ timestamp, className }: RelativeTimeProps) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  return (
    <time dateTime={new Date(timestamp).toISOString()} className={className}>
      {relativeTime(timestamp, now)}
    </time>
  );
}
