/**
 * Independent TypeScript implementation of the SETTLE business rules.
 *
 * This is the "migration validation" half of the project: run the COBOL
 * job, run this, and prove they agree to the cent. Same idea you'd use
 * when a bank replaces (or wraps) a COBOL program and has to show the
 * new code produces identical results.
 */
import { formatDecimal } from './comp3.ts';
import type { DecodedRecord } from './copybook.ts';

const FEE_RATE_THOUSANDTHS = 29n; // 2.9% = 0.029

export interface SettlementRun {
  settlements: DecodedRecord[];
  recordsRead: number;
  rejected: { txnId: string; reason: string }[];
}

/** Round half up (away from zero), matching COBOL's default ROUNDED. */
function divRoundHalfUp(numerator: bigint, denominator: bigint): bigint {
  const negative = numerator < 0n;
  const abs = negative ? -numerator : numerator;
  const q = (abs * 2n + denominator) / (denominator * 2n);
  return negative ? -q : q;
}

export function computeSettlement(txnFileText: string): SettlementRun {
  const lines = txnFileText.split(/\r?\n/).filter((l) => l.length > 0);
  const run: SettlementRun = { settlements: [], recordsRead: 0, rejected: [] };

  let current: { merchantId: string; currency: string; count: bigint; sales: bigint; refunds: bigint } | null = null;

  const flush = (): void => {
    if (!current) return;
    const fee = divRoundHalfUp(current.sales * FEE_RATE_THOUSANDTHS, 1000n);
    run.settlements.push({
      merchantId: current.merchantId,
      txnCount: current.count.toString(),
      grossSales: formatDecimal(current.sales, 2),
      refunds: formatDecimal(current.refunds, 2),
      feeAmount: formatDecimal(fee, 2),
      netAmount: formatDecimal(current.sales - current.refunds - fee, 2),
      currency: current.currency,
    });
  };

  for (const raw of lines) {
    run.recordsRead++;
    const line = raw.padEnd(33, ' ');
    const txnId = line.slice(0, 12);
    const merchantId = line.slice(12, 20);
    const type = line.slice(20, 21);
    const amount = line.slice(21, 30);
    const currency = line.slice(30, 33);

    if (!/^\d{9}$/.test(amount) || (type !== 'S' && type !== 'R')) {
      run.rejected.push({ txnId, reason: `amount=[${amount}] type=[${type}]` });
      continue;
    }
    if (current && merchantId < current.merchantId) {
      throw new Error(`input out of sequence at ${txnId}`);
    }
    if (!current || merchantId !== current.merchantId) {
      flush();
      current = { merchantId, currency, count: 0n, sales: 0n, refunds: 0n };
    }
    current.count++;
    if (type === 'S') current.sales += BigInt(amount);
    else current.refunds += BigInt(amount);
  }
  flush();
  return run;
}
