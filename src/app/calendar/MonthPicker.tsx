"use client";

import { usePathname, useRouter } from "next/navigation";
import { useOptimistic, useTransition } from "react";

const SELECT_CLASS =
  "rounded border border-zinc-300 bg-white px-2 py-1 text-base font-semibold dark:border-zinc-700 dark:bg-zinc-900";

/** Direkter Sprung zu einem Monat; Monat und Jahr stehen wie bei den Pfeil-Links in der URL. */
export default function MonthPicker({
  year,
  month,
  years,
  monthLabels,
}: {
  year: number;
  month: number;
  years: number[];
  monthLabels: string[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const [shown, setShown] = useOptimistic({ year, month });

  function show(next: { year: number; month: number }) {
    startTransition(() => {
      setShown(next);
      router.push(`${pathname}?year=${next.year}&month=${next.month}`);
    });
  }

  return (
    <div className={`flex items-center gap-2 ${pending ? "opacity-60" : ""}`} aria-busy={pending}>
      <select
        aria-label="Monat"
        value={shown.month}
        onChange={(e) => show({ ...shown, month: Number(e.target.value) })}
        className={SELECT_CLASS}
      >
        {monthLabels.map((label, i) => (
          <option key={label} value={i + 1}>
            {label}
          </option>
        ))}
      </select>
      <select
        aria-label="Jahr"
        value={shown.year}
        onChange={(e) => show({ ...shown, year: Number(e.target.value) })}
        className={SELECT_CLASS}
      >
        {years.map((y) => (
          <option key={y} value={y}>
            {y}
          </option>
        ))}
      </select>
    </div>
  );
}
