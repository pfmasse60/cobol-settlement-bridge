      *================================================================
      * SETTLE - Daily merchant settlement batch
      *
      * Reads card transactions sorted by merchant (TXNIN), applies a
      * 2.9% processing fee to gross sales, and writes one packed-
      * decimal settlement record per merchant (SETLOUT, copybook
      * SETLREC). Classic control-break pattern.
      *
      * Return codes:  0 = clean run
      *                4 = finished, but some records were rejected
      *               12 = input out of merchant sequence
      *               16 = file open/read/write failure
      *================================================================
       IDENTIFICATION DIVISION.
       PROGRAM-ID. SETTLE.

       ENVIRONMENT DIVISION.
       INPUT-OUTPUT SECTION.
       FILE-CONTROL.
      *    GnuCOBOL looks up env var DD_TXNIN (or TXNIN) for the real
      *    path - the same idea as a //TXNIN DD statement in JCL.
      *    For z/OS, see README: use ASSIGN TO TXNIN (no quotes) and
      *    drop LINE SEQUENTIAL (input becomes a RECFM=FB dataset).
           SELECT TXN-FILE ASSIGN TO "TXNIN"
               ORGANIZATION IS LINE SEQUENTIAL
               FILE STATUS IS WS-TXN-STATUS.
           SELECT SETL-FILE ASSIGN TO "SETLOUT"
               ORGANIZATION IS SEQUENTIAL
               FILE STATUS IS WS-SETL-STATUS.

       DATA DIVISION.
       FILE SECTION.
       FD  TXN-FILE.
       COPY TXNREC.

       FD  SETL-FILE.
       COPY SETLREC.

       WORKING-STORAGE SECTION.
       01  WS-TXN-STATUS           PIC XX.
           88  TXN-OK                  VALUE "00".
           88  TXN-EOF                 VALUE "10".
       01  WS-SETL-STATUS          PIC XX.
           88  SETL-OK                 VALUE "00".
       01  WS-EOF-FLAG             PIC X VALUE "N".
           88  END-OF-INPUT            VALUE "Y".

       01  WS-FEE-RATE             PIC V999 VALUE .029.
       01  WS-CURRENT-MERCHANT     PIC X(8) VALUE SPACES.
       01  WS-CURRENT-CURRENCY     PIC X(3) VALUE SPACES.

      *    Per-merchant accumulators (reset after each control break)
       01  WS-ACCUM.
           05  WS-TXN-COUNT        PIC S9(7)        COMP-3 VALUE 0.
           05  WS-GROSS-SALES      PIC S9(11)V99    COMP-3 VALUE 0.
           05  WS-REFUNDS          PIC S9(11)V99    COMP-3 VALUE 0.

      *    Run totals for the job log
       01  WS-RUN-TOTALS.
           05  WS-RECS-READ        PIC 9(7) VALUE 0.
           05  WS-RECS-REJECTED    PIC 9(7) VALUE 0.
           05  WS-MERCHANTS-OUT    PIC 9(7) VALUE 0.

       PROCEDURE DIVISION.
       0000-MAIN.
           PERFORM 1000-INITIALIZE
           PERFORM 2000-PROCESS-RECORD
               UNTIL END-OF-INPUT
           PERFORM 3000-FINALIZE
           STOP RUN.

       1000-INITIALIZE.
           OPEN INPUT TXN-FILE
           IF NOT TXN-OK
               DISPLAY "SETTLE: OPEN TXNIN FAILED, STATUS="
                   WS-TXN-STATUS
               MOVE 16 TO RETURN-CODE
               STOP RUN
           END-IF
           OPEN OUTPUT SETL-FILE
           IF NOT SETL-OK
               DISPLAY "SETTLE: OPEN SETLOUT FAILED, STATUS="
                   WS-SETL-STATUS
               MOVE 16 TO RETURN-CODE
               STOP RUN
           END-IF
           PERFORM 8000-READ-TXN.

       2000-PROCESS-RECORD.
      *    Validate BEFORE any arithmetic. Adding a non-numeric
      *    DISPLAY field is what causes an S0C7 abend on z/OS.
           IF TXN-AMOUNT IS NOT NUMERIC
              OR NOT (TXN-IS-SALE OR TXN-IS-REFUND)
               ADD 1 TO WS-RECS-REJECTED
               DISPLAY "SETTLE: REJECTED " TXN-ID
                   " AMOUNT=[" TXN-AMOUNT-X "]"
                   " TYPE=[" TXN-TYPE "]"
           ELSE
               IF TXN-MERCHANT-ID < WS-CURRENT-MERCHANT
                   DISPLAY "SETTLE: INPUT OUT OF SEQUENCE AT "
                       TXN-ID
                   MOVE 12 TO RETURN-CODE
                   STOP RUN
               END-IF
               IF TXN-MERCHANT-ID NOT = WS-CURRENT-MERCHANT
                   IF WS-CURRENT-MERCHANT NOT = SPACES
                       PERFORM 4000-WRITE-SETTLEMENT
                   END-IF
                   MOVE TXN-MERCHANT-ID TO WS-CURRENT-MERCHANT
                   MOVE TXN-CURRENCY    TO WS-CURRENT-CURRENCY
               END-IF
               ADD 1 TO WS-TXN-COUNT
               IF TXN-IS-SALE
                   ADD TXN-AMOUNT TO WS-GROSS-SALES
               ELSE
                   ADD TXN-AMOUNT TO WS-REFUNDS
               END-IF
           END-IF
           PERFORM 8000-READ-TXN.

       3000-FINALIZE.
           IF WS-CURRENT-MERCHANT NOT = SPACES
               PERFORM 4000-WRITE-SETTLEMENT
           END-IF
           CLOSE TXN-FILE
                 SETL-FILE
           DISPLAY "SETTLE: RECORDS READ      " WS-RECS-READ
           DISPLAY "SETTLE: RECORDS REJECTED  " WS-RECS-REJECTED
           DISPLAY "SETTLE: MERCHANTS WRITTEN " WS-MERCHANTS-OUT
           IF WS-RECS-REJECTED > 0
               MOVE 4 TO RETURN-CODE
           END-IF.

       4000-WRITE-SETTLEMENT.
           MOVE WS-CURRENT-MERCHANT TO SETL-MERCHANT-ID
           MOVE WS-CURRENT-CURRENCY TO SETL-CURRENCY
           MOVE WS-TXN-COUNT        TO SETL-TXN-COUNT
           MOVE WS-GROSS-SALES      TO SETL-GROSS-SALES
           MOVE WS-REFUNDS          TO SETL-REFUNDS
      *    ROUNDED = round half up, in exact decimal. No floats here.
           COMPUTE SETL-FEE-AMOUNT ROUNDED =
               WS-GROSS-SALES * WS-FEE-RATE
           COMPUTE SETL-NET-AMOUNT =
               WS-GROSS-SALES - WS-REFUNDS - SETL-FEE-AMOUNT
           WRITE SETL-RECORD
           IF NOT SETL-OK
               DISPLAY "SETTLE: WRITE FAILED, STATUS="
                   WS-SETL-STATUS
               MOVE 16 TO RETURN-CODE
               STOP RUN
           END-IF
           ADD 1 TO WS-MERCHANTS-OUT
           INITIALIZE WS-ACCUM.

       8000-READ-TXN.
           READ TXN-FILE
               AT END
                   SET END-OF-INPUT TO TRUE
               NOT AT END
                   ADD 1 TO WS-RECS-READ
           END-READ
           IF NOT TXN-OK AND NOT TXN-EOF
               DISPLAY "SETTLE: READ FAILED, STATUS="
                   WS-TXN-STATUS
               MOVE 16 TO RETURN-CODE
               STOP RUN
           END-IF.
