export const TZ = 'America/Sao_Paulo';

const dateFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const timeFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false });

/** Data local (Brasília) no formato YYYY-MM-DD. */
export function localDate(now: Date): string {
  return dateFmt.format(now);
}

/** Hora local (Brasília) no formato HH:MM. */
export function localTime(now: Date): string {
  const t = timeFmt.format(now);
  return t.startsWith('24') ? '00' + t.slice(2) : t;
}

export function iso(d: Date): string {
  return d.toISOString();
}

export function addMinutes(d: Date, minutes: number): Date {
  return new Date(d.getTime() + minutes * 60_000);
}

export function minutesBetween(a: string | Date, b: string | Date): number {
  return (new Date(b).getTime() - new Date(a).getTime()) / 60_000;
}

export function isValidDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export function isValidHHMM(s: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
}

export function hhmmToMinutes(s: string): number {
  const [h, m] = s.split(':').map(Number);
  return h * 60 + m;
}

/** Verdadeiro se `t` (HH:MM) está na janela [start, end]; aceita janelas que cruzam a meia-noite. */
export function inWindow(t: string, start: string, end: string): boolean {
  const x = hhmmToMinutes(t), s = hhmmToMinutes(start), e = hhmmToMinutes(end);
  return s <= e ? x >= s && x <= e : x >= s || x <= e;
}

/** Chaves de janela de consumo (UTC). */
export function usageWindows(now: Date): { hour: string; day: string; month: string } {
  const s = now.toISOString();
  return { hour: s.slice(0, 13), day: s.slice(0, 10), month: s.slice(0, 7) };
}
