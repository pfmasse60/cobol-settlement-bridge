import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { decodeFile, encodeRecord, recordLength, SETLREC } from '../ts/copybook.ts';
import { computeSettlement } from '../ts/reference.ts';

const dataPath = (name: string): string => fileURLToPath(new URL(`../data/${name}`, import.meta.url));
const sampleText = readFileSync(dataPath('txns.txt'), 'utf8');

// Worked out by hand from data/txns.txt - see README "Expected results"
const EXPECTED = [
  { merchantId: 'MRCH0001', txnCount: '4', grossSales: '1750.98', refunds: '100.00', feeAmount: '50.78', netAmount: '1600.20', currency: 'USD' },
  { merchantId: 'MRCH0002', txnCount: '2', grossSales: '20.00', refunds: '50.00', feeAmount: '0.58', netAmount: '-30.58', currency: 'USD' },
  { merchantId: 'MRCH0003', txnCount: '2', grossSales: '5.00', refunds: '0.00', feeAmount: '0.15', netAmount: '4.85', currency: 'USD' },
];

test('SETLREC layout matches the copybook (LRECL 43)', () => {
  assert.equal(recordLength(SETLREC), 43);
});

test('reference implementation matches hand-checked totals', () => {
  const run = computeSettlement(sampleText);
  assert.equal(run.recordsRead, 10);
  assert.deepEqual(run.rejected.map((r) => r.txnId), ['TXN000000007', 'TXN000000008']);
  assert.deepEqual(run.settlements, EXPECTED);
});

test('fee uses COBOL ROUNDED (half up), not banker\'s rounding', () => {
  // $5.00 * 2.9% = 0.145 exactly -> half up gives 0.15 (half-even would give 0.14)
  const mrch3 = computeSettlement(sampleText).settlements.find((s) => s.merchantId === 'MRCH0003');
  assert.equal(mrch3?.feeAmount, '0.15');
});

test('out-of-sequence input is refused', () => {
  const unsorted = 'TXN000000001MRCH0002S000000100USD\nTXN000000002MRCH0001S000000100USD\n';
  assert.throws(() => computeSettlement(unsorted), /out of sequence/);
});

test('binary fixture round-trips through the decoder', () => {
  const buf = Buffer.concat(EXPECTED.map((r) => encodeRecord(r, SETLREC)));
  assert.equal(buf.length, 43 * 3);
  assert.deepEqual(decodeFile(buf, SETLREC), EXPECTED);
});

test('decoder rejects a file that is not a whole number of records', () => {
  assert.throws(() => decodeFile(new Uint8Array(44), SETLREC), /not a multiple of LRECL 43/);
});

// The real proof: COBOL output == TypeScript reference, to the cent.
// Produced by `make run` (GnuCOBOL) or downloaded from z/OS in binary.
const cobolOutput = dataPath('settle.dat');
test('CONTRACT: COBOL SETTLE output matches the TypeScript reference', { skip: !existsSync(cobolOutput) && 'run `make run` first to produce data/settle.dat' }, () => {
  const fromCobol = decodeFile(readFileSync(cobolOutput), SETLREC);
  assert.deepEqual(fromCobol, computeSettlement(sampleText).settlements);
});
