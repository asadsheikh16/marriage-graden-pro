// tests/pwa.test.ts — PWA (Phase 6) ke tests: manifest sahi hai, icons aur sw.js maujood hain.
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import manifest from '../app/manifest';

describe('PWA manifest', () => {
  const m = manifest();
  it('naam, start_url aur standalone display', () => {
    expect(m.name).toBe('Marriage Garden Pro');
    expect(m.start_url).toBe('/');
    expect(m.display).toBe('standalone');
  });
  it('192 aur 512 icons hain, aur files bhi maujood', () => {
    const srcs = (m.icons ?? []).map((i) => i.src);
    expect(srcs).toContain('/icons/icon-192.png');
    expect(srcs).toContain('/icons/icon-512.png');
    for (const src of srcs) {
      expect(existsSync(join(__dirname, '..', 'public', src)), `${src} file missing`).toBe(true);
    }
  });
  it('maskable icon alag se hai (Android adaptive icon ke liye)', () => {
    expect((m.icons ?? []).some((i) => i.purpose === 'maskable')).toBe(true);
  });
});

describe('service worker', () => {
  it('public/sw.js maujood hai aur register/fetch logic hai', () => {
    const sw = readFileSync(join(__dirname, '..', 'public', 'sw.js'), 'utf8');
    expect(sw).toContain("addEventListener('fetch'");
    expect(sw).toContain("addEventListener('install'");
    // pages network-first: navigate requests cache-first nahi hone chahiye
    expect(sw).toContain("req.mode === 'navigate'");
  });
  it('layout mein ServiceWorkerRegister juda hai', () => {
    const layout = readFileSync(join(__dirname, '..', 'app', 'layout.tsx'), 'utf8');
    expect(layout).toContain('ServiceWorkerRegister');
  });
  it('apple touch icon maujood hai (iPhone ke liye)', () => {
    expect(existsSync(join(__dirname, '..', 'public', 'icons', 'apple-touch-icon.png'))).toBe(true);
  });
});
