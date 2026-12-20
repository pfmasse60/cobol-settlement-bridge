import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  decodePacked,
  encodePacked,
  formatDecimal,
  packedLength,
  PackedDecimalError,
  parseDecimal,
  toHex,
} from '../ts/comp3.ts';

const bytes = (hex: string): Uint8Array => Uint8Array.from(hex.split(' ').map((h) => parseInt(h, 16)));

test('known COMP-3 vectors decode correctly', () => {
  assert.equal(decodePacked(bytes('12 34 5C'), 0, 3), 12345n); //            PIC S9(5)
  assert.equal(decodePacked(bytes('12 34 5D'), 0, 3), -12345n);
  assert.equal(decodePacked(bytes('12 3F'), 0, 2), 123n); //                 PIC 9(3) unsigned
  assert.equal(decodePacked(bytes('00 00 00 01 23 45 6D'), 0, 7), -123456n); // S9(11)V99 = -1234.56
  assert.equal(decodePacked(bytes('00 00 0C'), 0, 3), 0n);
});

test('encode produces the bytes a COBOL compiler would', () => {
  assert.equal(toHex(encodePacked(12345n, 3)), '12 34 5C');
  assert.equal(toHex(encodePacked(-123456n, 7)), '00 00 00 01 23 45 6D');
  assert.equal(toHex(encodePacked(123n, 2, { unsigned: true })), '12 3F');
});

test('field sizes follow n/2 + 1', () => {
  assert.equal(packedLength(7), 4); //  S9(7)
  assert.equal(packedLength(13), 7); // S9(11)V99
  assert.equal(packedLength(4), 3); //  S9(4) - even digit count gets a leading zero nibble
});

test('bad nibbles throw, like an S0C7 data exception', () => {
  // "40 40 40" is three EBCDIC spaces - the classic uninitialized-field S0C7
  assert.throws(() => decodePacked(bytes('40 40 40'), 0, 3), PackedDecimalError);
  assert.throws(() => decodePacked(bytes('1A 3C'), 0, 2), /invalid digit nibble/);
  assert.throws(() => decodePacked(bytes('12 33'), 0, 2), /invalid sign nibble/);
});

test('overflow is refused instead of silently truncated', () => {
  assert.throws(() => encodePacked(123456n, 3), RangeError); // S9(5) holds 5 digits
});

test('round-trips every value across the S9(11)V99 range edges', () => {
  const samples = [0n, 1n, -1n, 99n, -100n, 9_999_999_999_999n, -9_999_999_999_999n];
  for (let i = 0; i < 500; i++) {
    samples.push(BigInt(Math.floor(Math.random() * 1e12)) * (Math.random() < 0.5 ? -1n : 1n));
  }
  for (const v of samples) {
    assert.equal(decodePacked(encodePacked(v, 7), 0, 7), v);
  }
});

test('decimal formatting and parsing stay exact', () => {
  assert.equal(formatDecimal(-123456n, 2), '-1234.56');
  assert.equal(formatDecimal(5n, 2), '0.05');
  assert.equal(formatDecimal(-5n, 2), '-0.05');
  assert.equal(formatDecimal(42n, 0), '42');
  assert.equal(parseDecimal('-1234.5', 2), -123450n);
  assert.throws(() => parseDecimal('1.005', 2), RangeError);
});

test('why money never goes through Number', () => {
  // Adding ten 10-cent transactions as floats does not give exactly $1.00
  let float = 0;
  for (let i = 0; i < 10; i++) float += 0.1;
  assert.notEqual(float, 1);

  // The same sum in packed/bigint cents is exact
  let cents = 0n;
  for (let i = 0; i < 10; i++) cents += decodePacked(encodePacked(10n, 2), 0, 2);
  assert.equal(formatDecimal(cents, 2), '1.00');
});
