# cobol-settlement-bridge

A small card-payment settlement batch written in COBOL, plus a TypeScript layer that reads its packed-decimal output and proves, to the cent, that it matches an independent implementation.

The point is to show both halves of mainframe modernization work in one repo:

| COBOL / z/OS side | TypeScript / Node side |
|---|---|
| Copybooks (`TXNREC`, `SETLREC`) | The same layout expressed as data (`ts/copybook.ts`) |
| Control-break batch with file status checks and return codes | COMP-3 encoder/decoder on `bigint`, no floats (`ts/comp3.ts`) |
| `NUMERIC` validation before arithmetic (prevents S0C7) | Bad nibbles throw, same failure that causes S0C7 |
| `COMPUTE ... ROUNDED` (half up) | Reference implementation of the same rules (`ts/reference.ts`) |
| JCL to compile, link and run on z/OS | Contract test: COBOL output == reference output |

## What SETTLE does

Reads card transactions sorted by merchant, skips invalid records (and logs them), totals sales and refunds per merchant, charges a 2.9% fee on gross sales, and writes one 43-byte record per merchant with every money field in `S9(11)V99 COMP-3`.

## Quick start on a Mac

```bash
brew install gnucobol      # cobc
npm install                # typescript + @types/node (only needed for typecheck)

make run                   # compile with cobc, run SETTLE -> data/settle.dat
make hex                   # look at the raw packed bytes
npm run read               # decode data/settle.dat to JSON
npm test                   # unit tests + the COBOL-vs-TypeScript contract test
npm run typecheck
```

Node 22.18+ runs the `.ts` files directly (type stripping). On an older Node 22, use `node --experimental-strip-types`.

`make run` reports `SETTLE RC=4` on purpose: the sample input has two bad records, and a non-zero but tolerable RC is how a batch job says "finished, check the log."

## Expected results

From `data/txns.txt` (10 records, 2 rejected):

| Merchant | Count | Gross sales | Refunds | Fee (2.9%) | Net |
|---|---|---|---|---|---|
| MRCH0001 | 4 | 1750.98 | 100.00 | 50.78 | 1600.20 |
| MRCH0002 | 2 | 20.00 | 50.00 | 0.58 | **-30.58** |
| MRCH0003 | 2 | 5.00 | 0.00 | **0.15** | 4.85 |

- MRCH0002 has a negative net, so you can see the `D` sign nibble.
- MRCH0003's fee is exactly 0.145 before rounding. COBOL `ROUNDED` gives 0.15 (half up); banker's rounding would give 0.14. That one cent is the kind of mismatch that breaks a migration.
- `TXN000000007` has `0001A2550` as its amount. Without the `NUMERIC` check, adding it would abend with S0C7 on z/OS.

`make hex` (which uses `xxd`, built into macOS) should start like this:

```
00000000: 4d 52 43 48 30 30 30 31 00 00 00 4c 00 00 00 01 75 09 8c ...
```

`4d 52 43 48 30 30 30 31` is "MRCH0001", `00 00 00 4c` is a count of +4, and `00 00 00 01 75 09 8c` is +1750.98.

## Run it on z/OS (IBM Z Xplore)

Two lines change for z/OS, because the input becomes a fixed-length dataset instead of a text file with newlines:

```cobol
           SELECT TXN-FILE ASSIGN TO TXNIN
               FILE STATUS IS WS-TXN-STATUS.
           SELECT SETL-FILE ASSIGN TO SETLOUT
               ORGANIZATION IS SEQUENTIAL
               FILE STATUS IS WS-SETL-STATUS.
```

Then, with Zowe CLI (set `ZUSER` to your Z Xplore user ID; dataset names match `jcl/SETTLE.jcl`):

```bash
zowe files create pds    "$ZUSER.SETTLE.CBL"
zowe files create pds    "$ZUSER.SETTLE.CPY"
zowe files create ps     "$ZUSER.SETTLE.TXNS" --recfm FB --record-length 33
zowe files upload ftds src/SETTLE.cbl          "$ZUSER.SETTLE.CBL(SETTLE)"
zowe files upload ftds copybooks/TXNREC.cpy    "$ZUSER.SETTLE.CPY(TXNREC)"
zowe files upload ftds copybooks/SETLREC.cpy   "$ZUSER.SETTLE.CPY(SETLREC)"
zowe files upload ftds data/txns.txt           "$ZUSER.SETTLE.TXNS"
zowe jobs submit local-file jcl/SETTLE.jcl --view-all-spool-content

# Pull the packed output back in BINARY (text mode would mangle COMP-3)
zowe files download ds "$ZUSER.SETTLE.OUT" --binary -f settle-from-zos.bin
node ts/read-settlement.ts settle-from-zos.bin --ebcdic
```

On z/OS the text fields are EBCDIC, so use `--ebcdic`. The COMP-3 bytes are identical on both platforms, which is why packed decimal survives a binary transfer and text doesn't. You may also need a `LOAD` library (`zowe files create pds "$ZUSER.LOAD" --data-set-type LIBRARY --record-format U`) if your Z Xplore account doesn't have one.

## Ideas to extend it

1. Put SETTLE behind CICS and expose it with z/OS Connect as `GET /merchants/{id}/settlement`, then call it from a TypeScript Lambda.
2. Replace the `LINE SEQUENTIAL` input with a VSAM KSDS keyed on merchant ID.
3. Have the contract test also check the job's return code and the rejected transaction IDs from SYSOUT.

`.github/workflows/ci.yml` already installs GnuCOBOL, runs the batch and runs the contract test on every push, so both sides have to keep agreeing.
