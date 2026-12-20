/**
 * Minimal EBCDIC (code page 037, US) to ASCII for PIC X fields.
 *
 * GnuCOBOL on your Mac writes text fields in ASCII. A dataset downloaded
 * from z/OS in binary mode (e.g. `zowe files download ds ... --binary`)
 * keeps them in EBCDIC, while COMP-3 bytes are identical either way.
 * Covers letters, digits, space and common punctuation; anything else -> '?'.
 */

const CP037: Record<number, string> = {
  0x40: ' ', 0x4a: '¢', 0x4b: '.', 0x4c: '<', 0x4d: '(', 0x4e: '+', 0x4f: '|',
  0x50: '&', 0x5a: '!', 0x5b: '$', 0x5c: '*', 0x5d: ')', 0x5e: ';',
  0x60: '-', 0x61: '/', 0x6b: ',', 0x6c: '%', 0x6d: '_', 0x6e: '>', 0x6f: '?',
  0x7a: ':', 0x7b: '#', 0x7c: '@', 0x7d: "'", 0x7e: '=', 0x7f: '"',
};

function addRange(start: number, chars: string): void {
  [...chars].forEach((ch, i) => {
    CP037[start + i] = ch;
  });
}

addRange(0x81, 'abcdefghi');
addRange(0x91, 'jklmnopqr');
addRange(0xa2, 'stuvwxyz');
addRange(0xc1, 'ABCDEFGHI');
addRange(0xd1, 'JKLMNOPQR');
addRange(0xe2, 'STUVWXYZ');
addRange(0xf0, '0123456789');

export function ebcdicToString(bytes: Uint8Array): string {
  return [...bytes].map((b) => CP037[b] ?? '?').join('');
}
