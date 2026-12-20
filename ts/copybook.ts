/**
 * The SETLREC copybook expressed as data, plus a generic record decoder.
 * Keep this in lockstep with copybooks/SETLREC.cpy - the contract test
 * fails loudly if the COBOL output and this layout ever drift apart.
 */
import { decodePacked, encodePacked, formatDecimal, packedLength, parseDecimal } from './comp3.ts';
import { ebcdicToString } from './ebcdic.ts';

export type FieldDef =
  | { cobolName: string; jsonName: string; kind: 'alnum'; length: number }
  | { cobolName: string; jsonName: string; kind: 'packed'; digits: number; scale: number };

export type TextEncoding = 'ascii' | 'ebcdic';

/** JSON-safe record: text stays text, money stays an exact decimal string. */
export type DecodedRecord = Record<string, string>;

export const SETLREC: readonly FieldDef[] = [
  { cobolName: 'SETL-MERCHANT-ID', jsonName: 'merchantId', kind: 'alnum', length: 8 },
  { cobolName: 'SETL-TXN-COUNT', jsonName: 'txnCount', kind: 'packed', digits: 7, scale: 0 },
  { cobolName: 'SETL-GROSS-SALES', jsonName: 'grossSales', kind: 'packed', digits: 13, scale: 2 },
  { cobolName: 'SETL-REFUNDS', jsonName: 'refunds', kind: 'packed', digits: 13, scale: 2 },
  { cobolName: 'SETL-FEE-AMOUNT', jsonName: 'feeAmount', kind: 'packed', digits: 13, scale: 2 },
  { cobolName: 'SETL-NET-AMOUNT', jsonName: 'netAmount', kind: 'packed', digits: 13, scale: 2 },
  { cobolName: 'SETL-CURRENCY', jsonName: 'currency', kind: 'alnum', length: 3 },
];

export function fieldLength(field: FieldDef): number {
  return field.kind === 'alnum' ? field.length : packedLength(field.digits);
}

export function recordLength(layout: readonly FieldDef[]): number {
  return layout.reduce((sum, f) => sum + fieldLength(f), 0);
}

export function decodeRecord(
  buf: Uint8Array,
  offset: number,
  layout: readonly FieldDef[],
  encoding: TextEncoding = 'ascii',
): DecodedRecord {
  const record: DecodedRecord = {};
  let pos = offset;
  for (const field of layout) {
    const len = fieldLength(field);
    if (field.kind === 'alnum') {
      const bytes = buf.subarray(pos, pos + len);
      const text = encoding === 'ebcdic' ? ebcdicToString(bytes) : new TextDecoder('latin1').decode(bytes);
      record[field.jsonName] = text.trimEnd();
    } else {
      try {
        record[field.jsonName] = formatDecimal(decodePacked(buf, pos, len), field.scale);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        throw new Error(`${field.cobolName} at record offset ${pos - offset}: ${msg}`);
      }
    }
    pos += len;
  }
  return record;
}

/** Split a whole file of fixed-length records (RECFM=FB) into decoded records. */
export function decodeFile(
  buf: Uint8Array,
  layout: readonly FieldDef[],
  encoding: TextEncoding = 'ascii',
): DecodedRecord[] {
  const lrecl = recordLength(layout);
  if (buf.length % lrecl !== 0) {
    throw new Error(`file is ${buf.length} bytes, not a multiple of LRECL ${lrecl} - wrong layout or text-mode transfer?`);
  }
  const records: DecodedRecord[] = [];
  for (let offset = 0; offset < buf.length; offset += lrecl) {
    records.push(decodeRecord(buf, offset, layout, encoding));
  }
  return records;
}

/** Inverse of decodeRecord (ASCII text). Used to build test fixtures. */
export function encodeRecord(record: DecodedRecord, layout: readonly FieldDef[]): Uint8Array {
  const out = new Uint8Array(recordLength(layout));
  let pos = 0;
  for (const field of layout) {
    const value = record[field.jsonName] ?? '';
    if (field.kind === 'alnum') {
      out.set(new TextEncoder().encode(value.padEnd(field.length, ' ').slice(0, field.length)), pos);
      pos += field.length;
    } else {
      const len = packedLength(field.digits);
      out.set(encodePacked(parseDecimal(value, field.scale), len), pos);
      pos += len;
    }
  }
  return out;
}
