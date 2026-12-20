      *================================================================
      * SETLREC - Merchant settlement output record (43 bytes, binary)
      *   offset  len  field
      *        0    8  merchant id           (text)
      *        8    4  transaction count     S9(7)      COMP-3
      *       12    7  gross sales           S9(11)V99  COMP-3
      *       19    7  refunds               S9(11)V99  COMP-3
      *       26    7  processing fee        S9(11)V99  COMP-3
      *       33    7  net payout            S9(11)V99  COMP-3
      *       40    3  currency              (text)
      * COMP-3 = packed decimal: two digits per byte, sign in the
      * last nibble (C = +, D = -). n digits take n/2 + 1 bytes.
      *================================================================
       01  SETL-RECORD.
           05  SETL-MERCHANT-ID    PIC X(8).
           05  SETL-TXN-COUNT      PIC S9(7)        COMP-3.
           05  SETL-GROSS-SALES    PIC S9(11)V99    COMP-3.
           05  SETL-REFUNDS        PIC S9(11)V99    COMP-3.
           05  SETL-FEE-AMOUNT     PIC S9(11)V99    COMP-3.
           05  SETL-NET-AMOUNT     PIC S9(11)V99    COMP-3.
           05  SETL-CURRENCY       PIC X(3).
