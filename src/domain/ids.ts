export function uid(prefix = ''): string {
  const c = globalThis.crypto;
  const core = c && 'randomUUID' in c ? c.randomUUID().replace(/-/g, '').slice(0, 12) : Math.random().toString(36).slice(2, 14);
  return prefix + core;
}
