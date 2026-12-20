/**
 * COMP-3 (packed decimal) encode/decode.
 *
 * Layout: two decimal digits per byte, one per 4-bit nibble. The last
 * nibble is the sign: C (or A, E, F) = positive, D (or B) = negative.
 * F is "unsigned" (what an unsigned PIC 9 COMP-3 field gets).
 *
 *   PIC S9(5)        +12345   -> 12 34 5C            (3 bytes)
 *   PIC S9(11)V99  -1234.56   -> 00 00 00 01 23 45 6D (7 bytes)
 *
 * Values come back as bigint "unscaled" integers (cents, for V99) so we
 * never touch IEEE-754 floats. Use formatDecimal() to render them.
 */

export class PackedDecimalError extends Error {
  readonly offset: number;

  constructor(message: string, offset: number) {
    super(message);
    this.name = 'PackedDecimalError';
    this.offset = offset;
  }
}

const POSITIVE_SIGNS = new Set([0xa, 0xc, 0xe, 0xf]);
const NEGATIVE_SIGNS = new Set([0xb, 0xd]);

/** Bytes needed for a COMP-3 field with `digits` total digits (integer + decimal). */
export function packedLength(digits: number): number {
  return Math.floor(digits / 2) + 1;
}

/**
 * Decode a packed field. Throws PackedDecimalError on a bad digit or sign
 * nibble - the same condition that makes z/OS raise an S0C7 data exception.
 */
export function decodePacked(buf: Uint8Array, offset: number, length: number): bigint {
  if (offset + length > buf.length) {
    throw new PackedDecimalError(`field runs past end of buffer (${offset}+${length} > ${buf.length})`, offset);
  }
  let value = 0n;
  for (let i = 0; i < length; i++) {
    const at = offset + i;
    const byte = buf[at];
    const hi = byte >> 4;
    const lo = byte & 0x0f;

    if (hi > 9) throw new PackedDecimalError(`invalid digit nibble 0x${hi.toString(16)} at byte ${at}`, at);
    value = value * 10n + BigInt(hi);

    if (i < length - 1) {
      if (lo > 9) throw new PackedDecimalError(`invalid digit nibble 0x${lo.toString(16)} at byte ${at}`, at);
      value = value * 10n + BigInt(lo);
    } else if (NEGATIVE_SIGNS.has(lo)) {
      value = -value;
    } else if (!POSITIVE_SIGNS.has(lo)) {
      throw new PackedDecimalError(`invalid sign nibble 0x${lo.toString(16)} at byte ${at}`, at);
    }
  }
  return value;
}

/** Encode an unscaled integer into a packed field of `length` bytes. */
export function encodePacked(value: bigint, length: number, options: { unsigned?: boolean } = {}): Uint8Array {
  const negative = value < 0n;
  if (negative && options.unsigned) throw new RangeError('negative value for unsigned field');

  const capacity = length * 2 - 1;
  const digits = (negative ? -value : value).toString();
  if (digits.length > capacity) {
    throw new RangeError(`${value} needs ${digits.length} digits; field holds ${capacity}`);
  }

  const sign = options.unsigned ? 0xf : negative ? 0xd : 0xc;
  const nibbles = [...digits.padStart(capacity, '0')].map(Number);
  nibbles.push(sign);

  const out = new Uint8Array(length);
  for (let i = 0; i < length; i++) {
    out[i] = (nibbles[i * 2] << 4) | nibbles[i * 2 + 1];
  }
  return out;
}

/** Render an unscaled integer with an implied decimal point: (-123456n, 2) -> "-1234.56". */
export function formatDecimal(unscaled: bigint, scale: number): string {
  const negative = unscaled < 0n;
  const digits = (negative ? -unscaled : unscaled).toString().padStart(scale + 1, '0');
  const whole = scale === 0 ? digits : digits.slice(0, -scale);
  const frac = scale === 0 ? '' : `.${digits.slice(-scale)}`;
  return `${negative ? '-' : ''}${whole}${frac}`;
}

/** Parse "1234.56" into an unscaled bigint at the given scale. Rejects extra precision. */
export function parseDecimal(text: string, scale: number): bigint {
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(text);
  if (!match) throw new SyntaxError(`not a decimal: ${text}`);
  const [, sign, whole, frac = ''] = match;
  if (frac.length > scale) throw new RangeError(`${text} has more than ${scale} decimal places`);
  const unscaled = BigInt(whole + frac.padEnd(scale, '0'));
  return sign ? -unscaled : unscaled;
}

/** Hex dump helper for logs and test failures: [0x12,0x3c] -> "12 3C". */
export function toHex(bytes: Uint8Array): string {
  return [...bytes].map((b) => b.toString(16).padStart(2, '0').toUpperCase()).join(' ');
}
