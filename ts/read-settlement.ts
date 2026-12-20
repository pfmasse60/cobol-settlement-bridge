/**
 * CLI: decode a SETLREC binary file into JSON.
 *
 *   node ts/read-settlement.ts data/settle.dat
 *   node ts/read-settlement.ts settle-from-zos.bin --ebcdic
 */
import { readFileSync } from 'node:fs';
import { decodeFile, SETLREC } from './copybook.ts';

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--'));
if (!file) {
  console.error('usage: node ts/read-settlement.ts <file> [--ebcdic]');
  process.exit(2);
}

const records = decodeFile(readFileSync(file), SETLREC, args.includes('--ebcdic') ? 'ebcdic' : 'ascii');
console.log(JSON.stringify(records, null, 2));
