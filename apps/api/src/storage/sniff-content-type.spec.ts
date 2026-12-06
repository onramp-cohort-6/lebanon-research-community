import { sniffContentType } from './sniff-content-type';

const bytes = (...b: number[]) =>
  Uint8Array.from([...b, ...new Array<number>(16).fill(0)]);

describe('sniffContentType', () => {
  it.each([
    ['application/pdf', bytes(0x25, 0x50, 0x44, 0x46, 0x2d, 0x31)],
    ['image/png', bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)],
    ['image/jpeg', bytes(0xff, 0xd8, 0xff, 0xe0)],
    [
      'image/webp',
      bytes(0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50),
    ],
  ])('recognises %s', (type, head) => {
    expect(sniffContentType(head)).toBe(type);
  });

  it.each([
    ['HTML', new TextEncoder().encode('<html><script>')],
    ['SVG', new TextEncoder().encode('<svg xmlns=')],
    [
      'a WAV file (RIFF but not WEBP)',
      bytes(0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x41, 0x56, 0x45),
    ],
    ['an empty file', new Uint8Array()],
  ])('rejects %s', (_label, head) => {
    expect(sniffContentType(head)).toBeNull();
  });
});
