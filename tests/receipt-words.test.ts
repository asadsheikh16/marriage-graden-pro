import { describe, expect, it } from 'vitest';
import { amountWordsEnglish, amountWordsHindi } from '../lib/receipt-words';

describe('amountWordsEnglish', () => {
  it('round thousands and lakhs', () => {
    expect(amountWordsEnglish(20000)).toBe('twenty thousand rupees only');
    expect(amountWordsEnglish(5000)).toBe('five thousand rupees only');
    expect(amountWordsEnglish(100000)).toBe('one lakh rupees only');
    expect(amountWordsEnglish(120000)).toBe('one lakh twenty thousand rupees only');
  });
  it('mixed amounts', () => {
    expect(amountWordsEnglish(7500)).toBe('seven thousand five hundred rupees only');
    expect(amountWordsEnglish(123456)).toBe('one lakh twenty three thousand four hundred fifty six rupees only');
    expect(amountWordsEnglish(999)).toBe('nine hundred ninety nine rupees only');
  });
  it('zero', () => {
    expect(amountWordsEnglish(0)).toBe('zero rupees only');
  });
});

describe('amountWordsHindi', () => {
  it('round thousands and lakhs', () => {
    expect(amountWordsHindi(20000)).toBe('बीस हज़ार रुपये मात्र');
    expect(amountWordsHindi(5000)).toBe('पांच हज़ार रुपये मात्र');
    expect(amountWordsHindi(100000)).toBe('एक लाख रुपये मात्र');
    expect(amountWordsHindi(120000)).toBe('एक लाख बीस हज़ार रुपये मात्र');
  });
  it('mixed amounts', () => {
    expect(amountWordsHindi(7500)).toBe('सात हज़ार पांच सौ रुपये मात्र');
    expect(amountWordsHindi(123456)).toBe('एक लाख तेईस हज़ार चार सौ छप्पन रुपये मात्र');
  });
  it('zero', () => {
    expect(amountWordsHindi(0)).toBe('शून्य रुपये मात्र');
  });
});
