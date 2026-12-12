'use client';

// Booking ka form (naya ya edit). Staff ko paisa wala hissa nahi dikhta.
// Client component: event type badalte hi rate items ka auto-fill adjust hota hai.
// Shaadi/Reception: purana behavior - sab items bhare aate hain (event=1, plate=guests).
// Baaki types (tilak, engagement, birthday/other): sab khaali se shuru, sirf chahiye wali cheez bharte hain.
// Rate box (sirf owner): khaali = season rate apne aap; bhara = wahi rate is booking me.
import { useState } from 'react';
import { EVENT_LABEL, SLOT_LABEL, formatINR } from '@/lib/format';
import { seasonFor } from '@/lib/money';
import { isSmallFunction } from '@/lib/function-types';

export interface RateRow { id: string; name: string; unit_type: string; peak_rate: number; off_rate: number }

export function BookingFields({ v, owner, items, qty, rates = {}, autoFill = false, guests = '', seasons = [], showAdvance = false }: {
  v: Record<string, string | undefined>;
  owner: boolean;
  items: RateRow[];
  qty: Record<string, string>;   // rate item id -> quantity (URL ya saved booking se; owner ke liye)
  rates?: Record<string, string>; // rate item id -> custom rate (edit page par booking ka saved rate)
  autoFill?: boolean;            // naya booking: bade functions me items pehle se bhare aate hain
  guests?: string;               // naya booking: plate items ka default (guests)
  seasons?: { start_date: string; end_date: string }[]; // peak season dates (live total ke liye)
  showAdvance?: boolean;         // naya booking: yahin advance jama kar sakte hain
}) {
  const val = (k: string) => v[k] ?? '';
  // Purani booking ka pehle ka jama (advance + balance jama) - sirf dikhane ke liye, badalta ledger se hai
  const oldAdvance = Number(val('advance')) || 0;
  const oldBalance = Number(val('balance_paid')) || 0;
  const [eventType, setEventType] = useState(val('event_type') || 'shaadi');
  // Live hisaab ke liye: date, quantity, rate aur discount ka current value (form bharte waqt hi total dikhe)
  const [dateISO, setDateISO] = useState(val('event_date') || val('date') || '');
  const [liveQty, setLiveQty] = useState<Record<string, string>>({});
  const [included, setIncluded] = useState<Record<string, boolean>>({});
  const [liveRate, setLiveRate] = useState<Record<string, string>>({});
  const [discountInput, setDiscountInput] = useState(val('discount'));
  const num = (x: string | undefined) => {
    const n = Number(String(x ?? '').replace(/,/g, ''));
    return Number.isFinite(n) && n > 0 ? n : 0;
  };
  const small = isSmallFunction(eventType);
  // Event type badalne par items wala hissa remount hota hai, taaki defaults sahi lag jayein
  const defaultQty = (it: RateRow) => qty[it.id] ?? (autoFill ? (small ? '' : it.unit_type === 'plate' ? guests : '1') : '');
  // "Shaamil" tick: jo item bill me hai wo saaf dikhe; tick hatao to wo line nahi banti.
  const qtyOf = (it: RateRow) => liveQty[it.id] ?? defaultQty(it);
  const isIncluded = (it: RateRow) => included[it.id] ?? (qtyOf(it) !== '' && Number(qtyOf(it)) > 0);
  const toggleItem = (it: RateRow, on: boolean) => {
    setIncluded((m) => ({ ...m, [it.id]: on }));
    if (on) {
      if (!(Number(qtyOf(it)) > 0)) setLiveQty((m) => ({ ...m, [it.id]: m[it.id] || '1' }));
    } else {
      setLiveQty((m) => ({ ...m, [it.id]: '' }));   // tick hataya = quantity khaali
    }
  };
  // Quantity type karte hi item khud "shaamil" ho jata hai (owner ko pehle tick dhundhna na pade)
  const setQty = (it: RateRow, v: string) => {
    setLiveQty((m) => ({ ...m, [it.id]: v }));
    if (Number(v) > 0) setIncluded((m) => ({ ...m, [it.id]: true }));
  };
  // Live hisaab: rate khaali ho to us date ke season ka rate
  const season = seasonFor(dateISO, seasons);
  const liveLines = items.map((it) => {
    const q = isIncluded(it) ? num(qtyOf(it)) : 0;
    const typed = String(liveRate[it.id] ?? rates[it.id] ?? '').trim();
    const r = typed === '' ? Number(season === 'peak' ? it.peak_rate : it.off_rate) : num(typed);
    return { q, r, total: q * r };
  });
  const liveSubtotal = liveLines.reduce((sum, l) => sum + l.total, 0);
  const liveDiscount = num(discountInput);
  const liveTotal = liveSubtotal - liveDiscount;
  return (
    <div className="space-y-4">
      {/* ₹0 wali booking: pehle error, phir is hidden field ke saath dobara save = confirm */}
      {val('zero_ok') === '1' && <input type="hidden" name="confirm_zero" value="1" />}
      {/* Purani date ka confirm: pehle warning, phir is hidden field ke saath dobara save = haan */}
      {val('past_ok') === '1' && <input type="hidden" name="past_ok" value="1" />}
      <fieldset className="grid gap-3 md:grid-cols-2">
        <label className="space-y-1 text-sm">Customer ka naam *
          <input name="customer_name" required minLength={2} defaultValue={val('customer_name')} className="w-full rounded border p-3" />
        </label>
        <label className="space-y-1 text-sm">Phone *
          <input name="phone" inputMode="tel" required defaultValue={val('phone')} placeholder="98765 43210" className="w-full rounded border p-3" />
        </label>
        <label className="space-y-1 text-sm">Event *
          <select name="event_type" required value={eventType} onChange={(e) => setEventType(e.target.value)} className="w-full rounded border p-3">
            {Object.entries(EVENT_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </label>
        <label className="space-y-1 text-sm">Date *
          <input type="date" name="event_date" required value={dateISO} onChange={(e) => setDateISO(e.target.value)} className="w-full rounded border p-3" />
        </label>
        <label className="space-y-1 text-sm">Slot *
          <select name="slot" required defaultValue={val('slot') || 'din'} className="w-full rounded border p-3">
            {Object.entries(SLOT_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </label>
        <label className="space-y-1 text-sm">Guests
          <input name="guests" inputMode="numeric" defaultValue={val('guests') || '0'} className="w-full rounded border p-3" />
        </label>
        <label className="space-y-1 text-sm">Status
          <select name="status" defaultValue={val('status') || 'confirmed'} className="w-full rounded border p-3">
            <option value="confirmed">Confirmed (booked)</option>
            <option value="hold">Hold (tentative)</option>
          </select>
        </label>
        <label className="space-y-1 text-sm">Hold ki aakhri date
          <input type="date" name="hold_until" defaultValue={val('hold_until')} className="w-full rounded border p-3" />
          <span className="text-xs text-stone-500">Sirf Hold chunne par kaam karti hai. Is date ke baad hold &quot;expired&quot; dikhata hai (data delete nahi hota). Khaali = kabhi expire nahi.</span>
        </label>
        <label className="space-y-1 text-sm md:col-span-2">Notes
          <textarea name="notes" rows={2} defaultValue={val('notes')} className="w-full rounded border p-3" />
        </label>
      </fieldset>

      {owner && (
        <fieldset className="scroll-mt-24 space-y-3 rounded-lg border border-gold/60 bg-amber-50/40 p-4">
          <legend className="px-1 font-semibold">Rate aur paisa (sirf owner)</legend>
          <p className="text-xs text-stone-600">
            Pehla dabba <b>Qty</b> (kitne), doosra <b>Rate (₹)</b>. Tick hataao to item bill se bahar.
          </p>
          <div key={small ? 'small' : 'big'} className="space-y-2">
            {/* Column ke naam: dono dabbe ek jaise lagte hain, isliye upar Qty aur Rate likha hai. */}
            <div aria-hidden="true" className="flex items-center gap-2 px-1 text-[11px] font-semibold uppercase tracking-wide text-stone-500">
              <span className="w-5 shrink-0 text-center">✓</span>
              <span className="min-w-0 flex-1">Samaan</span>
              <span className="w-20 text-center">Qty</span>
              <span className="w-24 text-center">Rate (₹)</span>
            </div>
            {items.map((it) => {
              const on = isIncluded(it);
              const seasonRate = season === 'peak' ? it.peak_rate : it.off_rate;
              return (
                <div key={it.id} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={on} onChange={(e) => toggleItem(it, e.target.checked)}
                    aria-label={`${it.name} shaamil`} className="h-5 w-5 shrink-0 rounded border-gold" />
                  <span className={`min-w-0 flex-1 ${on ? '' : 'text-stone-400'}`}>{it.name} <span className="text-xs text-stone-500">({it.unit_type === 'plate' ? 'per plate' : 'per event'})</span></span>
                  <input name={`qty_${it.id}`} inputMode="decimal" value={qtyOf(it)}
                    onChange={(e) => setQty(it, e.currentTarget.value)}
                    placeholder={it.unit_type === 'plate' ? 'plates' : 'qty'} aria-label={`${it.name} quantity`}
                    className="w-20 rounded border p-2 text-right disabled:bg-stone-100 disabled:text-stone-400" />
                  <input name={`rate_${it.id}`} inputMode="decimal" value={liveRate[it.id] ?? rates[it.id] ?? ''}
                    onChange={(e) => { const v = e.currentTarget.value; setLiveRate((m) => ({ ...m, [it.id]: v })); }}
                    placeholder={formatINR(Number(seasonRate)).replace('₹', '')} aria-label={`${it.name} rate (₹)`}
                    className="w-24 rounded border p-2 text-right text-xs disabled:bg-stone-100 disabled:text-stone-400" />
                </div>
              );
            })}
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            <label className="space-y-1 text-sm">Discount (₹)
              <input name="discount" inputMode="decimal" defaultValue={val('discount')} onInput={(e) => setDiscountInput(e.currentTarget.value)} className="w-full rounded border p-3" />
            </label>
            {showAdvance && (
              <label className="space-y-1 text-sm">Abhi jama (₹)
                <input name="advance_now" inputMode="decimal" defaultValue={val('advance_now')} placeholder="0" className="w-full rounded border p-3" />
                <span className="text-xs text-stone-500">Booking save hote hi ye rakam ledger me Cash payment ban jayegi.</span>
              </label>
            )}
          </div>
          {/* Live hisaab: form bharte waqt hi total dikhe, save ke baad ka intezaar nahi */}
          <div className="rounded-lg border border-navy/20 bg-white p-3 text-sm" aria-live="polite">
            <p className="flex justify-between"><span>Kul rate</span><b>{formatINR(liveSubtotal)}</b></p>
            {liveDiscount > 0 && <p className="flex justify-between text-stone-600"><span>Discount</span><span>- {formatINR(liveDiscount)}</span></p>}
            <p className="mt-1 flex justify-between border-t pt-1 text-base"><span className="font-semibold">Kul rakam</span><b>{formatINR(liveTotal)}</b></p>
            <p className="mt-1 text-xs text-stone-500">
              Rate khaali = {season === 'peak' ? 'peak' : 'off'} season ka rate{dateISO ? ` (${dateISO})` : ' - pehle date chuniye'}.
            </p>
          </div>
          <div className="rounded-lg border border-gold/50 bg-white/70 p-3 text-xs text-stone-700">
            <p className="font-semibold text-navy">Advance yahan, baaki payment baad me</p>
            <p className="mt-1">
              Booking save karne ke baad booking page par <b>Payment jodein</b> se jama karein: har payment ki alag line,
              tareekh, Cash/UPI/Bank aur receipt number milta hai. (Pehle ke &quot;Advance&quot; aur &quot;Balance jama&quot; dabbe hata diye - dono ka kaam ab ye ek ledger karta hai.)
            </p>
            {oldAdvance + oldBalance > 0 && (
              <p className="mt-1">
                Is booking ka pehle ka jama <b>{formatINR(oldAdvance + oldBalance)}</b>
                {oldAdvance > 0 && <> (advance {formatINR(oldAdvance)}{oldBalance > 0 ? ' + ' : ''}</>}
                {oldBalance > 0 && <>balance jama {formatINR(oldBalance)}</>}
                {oldAdvance > 0 && oldBalance > 0 && ')'}
                {' '}history ke liye rakha hai - ledger mein &quot;Pehle ka jama&quot; ke roop me dikhega, kam ya zyada nahi hoga.
              </p>
            )}
          </div>
        </fieldset>
      )}
    </div>
  );
}
