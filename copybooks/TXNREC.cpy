      *================================================================
      * TXNREC - Card transaction input record (33 bytes, DISPLAY)
      * One line per transaction, sorted by merchant id.
      *   cols  1-12  transaction id
      *   cols 13-20  merchant id
      *   col  21     type: S = sale, R = refund
      *   cols 22-30  amount, 9 digits, implied 2 decimals (V99)
      *   cols 31-33  ISO currency code
      *================================================================
       01  TXN-RECORD.
           05  TXN-ID              PIC X(12).
           05  TXN-MERCHANT-ID     PIC X(8).
           05  TXN-TYPE            PIC X.
               88  TXN-IS-SALE         VALUE "S".
               88  TXN-IS-REFUND       VALUE "R".
           05  TXN-AMOUNT          PIC 9(7)V99.
      *    Same 9 bytes viewed as text, for logging bad data safely
           05  TXN-AMOUNT-X REDEFINES TXN-AMOUNT
                                   PIC X(9).
           05  TXN-CURRENCY        PIC X(3).
