// lib/function-types.ts — function (event) type ke naam ka EK hi source. Dashboard, calendar, bookings,
// enquiries, booking details aur public /venues sab yahin se naam lete hain (Phase 1: "same look everywhere").
// Keys database ki values hain (schema.sql ka check constraint): inhe mat badlo.
// Phase 1 change: pehle do alag maps the (format.ts aur venues.ts); ab ek map, ek hi spelling.
// Note: "Mehndi" abhi database mein ek allowed function type nahi hai (check constraint mein nahi),
// isliye ise yahan nahi jodha. Jodne ke liye alag migration chahiye (developer/owner ka faisla).

export const FUNCTION_TYPE_LABEL: Readonly<Record<string, string>> = {
  shaadi: 'Shaadi',
  reception: 'Reception',
  engagement: 'Engagement',
  tilak: 'Tilak',
  birthday_other: 'Birthday / other',
};

export const FUNCTION_TYPE_KEYS = Object.keys(FUNCTION_TYPE_LABEL) as readonly string[];

// BOOKING FORM KA AUTO-FILL CONFIG (Asad ka faisla, 2 Dec 2026):
// Sirf yahan likhe function types me rate items apne aap bhare aate hain (jaisa pehle tha).
// Baaki sab types (tilak, engagement, birthday_other...) khaali form se shuru hote hain -
// owner sirf chahiye wali cheez ki quantity bharta hai.
// Naya type ka behavior badalna ho to bas is list me jodo ya hatao. Bas yahi ek jagah hai.
export const AUTOFILL_FUNCTION_TYPES: readonly string[] = ['shaadi', 'reception'];

/** Is function type me booking form ke items auto-fill hote hain? */
export function hasAutoFill(eventType: string | null | undefined): boolean {
  return !!eventType && AUTOFILL_FUNCTION_TYPES.includes(eventType);
}

/** Khaali-start function hai? (booking form isi par chalta hai) */
export function isSmallFunction(eventType: string | null | undefined): boolean {
  return !hasAutoFill(eventType);
}

/** Function type ka naam. Ajnaat key aaye to wahi key dikhti hai (kuch khaali nahi). */
export function functionTypeLabel(key: string | null | undefined): string {
  if (!key) return '';
  return FUNCTION_TYPE_LABEL[key] ?? key;
}
