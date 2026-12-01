// components/CalendarGrid.tsx — month ke din-box: har din ek box, upar tareekh, neeche function ka naam,
// rang se status: Booked (burgundy), Hold (peela/gold), Available (hara). Din par tap = us din ka haal.
import Link from 'next/link';
import { type DaySummary, STATUS_TEXT } from '../lib/calendar';

const BOX: Record<string, string> = {
  booked: 'bg-burgundy text-ivory',
  hold: 'bg-gold-light text-brown',
  free: 'bg-success/10 text-brown',
};

export function CalendarGrid({ ym, cells, summary, sel, today }: {
  ym: string; cells: (number | null)[]; summary: Map<string, DaySummary>; sel: string | null; today: string;
}) {
  return (
    <div className="grid grid-cols-7 gap-1">
      {cells.map((day, i) => {
        if (day === null) return <div key={`b${i}`} />;
        const date = `${ym}-${String(day).padStart(2, '0')}`;
        const s = summary.get(date);
        const status = s?.status ?? 'free';
        const ring = sel === date ? 'ring-2 ring-wine ring-offset-1' : today === date ? 'ring-1 ring-gold' : '';
        const names = s ? s.items.map((x) => x.label).join('; ') + (s.extra ? ` aur ${s.extra} aur` : '') : '';
        return (
          <Link key={date} href={`?m=${ym}&d=${date}`} data-status={status}
            aria-label={`${date.split('-').reverse().join('-')}, ${STATUS_TEXT[status]}${names ? ': ' + names : ''}`}
            className={`flex min-h-[76px] flex-col items-stretch overflow-hidden rounded-lg p-1 text-left tracking-tight ${BOX[status]} ${ring}`}>
            <span className="text-[15px] font-bold leading-none">{day}</span>
            <span className="mt-1 flex flex-col gap-0.5">
              {s?.items.map((x, k) => (
                <span key={k} data-item={x.status}
                  className={`truncate text-[10px] font-semibold leading-tight ${x.status === 'hold' && status === 'booked' ? 'rounded bg-gold-light px-0.5 text-brown' : ''}`}>{x.text}</span>
              ))}
              {s && s.extra > 0 && <span className="text-[10px] font-bold leading-tight">+{s.extra}</span>}
              {!s && <span className="text-[10px] leading-tight opacity-70">Khaali</span>}
            </span>
          </Link>
        );
      })}
    </div>
  );
}
