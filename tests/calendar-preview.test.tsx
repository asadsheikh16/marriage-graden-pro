// Sirf screenshot ke liye: CalendarGrid ko nakli (demo) data se HTML mein likhta hai. Database nahi chhuta.
import { it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { writeFileSync } from 'node:fs';
import { CalendarGrid } from '../components/CalendarGrid';
import { summarizeDays } from '../lib/calendar';

it('renders demo calendar html', () => {
  const ym = '2026-12';
  const rows = [
    { event_date: '2026-12-05', slot: 'din', status: 'confirmed', event_type: 'engagement', customer_name: 'Aarti' },
    { event_date: '2026-12-12', slot: 'raat', status: 'confirmed', event_type: 'shaadi', customer_name: 'Ramesh' },
    { event_date: '2026-12-12', slot: 'din', status: 'hold', event_type: 'tilak', customer_name: 'Mohan' },
    { event_date: '2026-12-18', slot: 'full', status: 'confirmed', event_type: 'reception', customer_name: 'Sunita' },
    { event_date: '2026-12-22', slot: 'din', status: 'hold', event_type: 'birthday_other', customer_name: 'Vikas' },
    { event_date: '2026-12-25', slot: 'din', status: 'confirmed', event_type: 'shaadi', customer_name: 'A' },
    { event_date: '2026-12-25', slot: 'raat', status: 'confirmed', event_type: 'reception', customer_name: 'B' },
    { event_date: '2026-12-25', slot: 'full', status: 'hold', event_type: 'tilak', customer_name: 'C' },
  ];
  const lead = new Date(Date.UTC(2026, 11, 1)).getUTCDay();
  const cells = [...Array(lead).fill(null), ...Array.from({ length: 31 }, (_, i) => i + 1)];
  const html = renderToStaticMarkup(<CalendarGrid ym={ym} cells={cells} summary={summarizeDays(rows)} sel="2026-12-12" today="2026-12-01" />);
  expect(html).toContain('data-status="booked"');
  writeFileSync('/tmp/cal-grid.html', html);
});
