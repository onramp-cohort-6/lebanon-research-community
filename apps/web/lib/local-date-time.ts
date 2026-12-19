import type { DateField } from '@repo/contracts';

// <input type="datetime-local"> speaks the viewer's own clock with no time
// zone; the API speaks ISO times with one.

const pad = (n: number) => String(n).padStart(2, '0');

/** An API time as the input's value, on the viewer's clock. */
export function toDateTimeInput(value: DateField): string {
  const d = new Date(value);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** The input's value as an ISO time; empty when no full date is picked. */
export function fromDateTimeInput(value: string): string {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString();
}
