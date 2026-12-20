//SETTLEJ  JOB (ACCT),'SETTLE',CLASS=A,MSGCLASS=X,NOTIFY=&SYSUID
//*--------------------------------------------------------------------
//* COMPILE + LINK SETTLE, THEN RUN IT AGAINST THE SAMPLE TRANSACTIONS.
//* STARTING POINT FOR IBM Z XPLORE - CHECK THE DATASET NAMES AGAINST
//* WHAT YOU ALLOCATED (SEE README "RUN IT ON z/OS").
//*
//*  &SYSUID..SETTLE.CBL(SETTLE)  PDS, FB 80   - src/SETTLE.cbl
//*  &SYSUID..SETTLE.CPY          PDS, FB 80   - TXNREC, SETLREC
//*  &SYSUID..SETTLE.TXNS         PS,  FB 33   - data/txns.txt
//*  &SYSUID..LOAD                PDSE, U      - load module output
//*--------------------------------------------------------------------
//COMPLINK EXEC IGYWCL
//COBOL.SYSIN  DD DSN=&SYSUID..SETTLE.CBL(SETTLE),DISP=SHR
//COBOL.SYSLIB DD DSN=&SYSUID..SETTLE.CPY,DISP=SHR
//LKED.SYSLMOD DD DSN=&SYSUID..LOAD(SETTLE),DISP=SHR
//*--------------------------------------------------------------------
//* DELETE YESTERDAY'S OUTPUT SO THE RUN STEP CAN RE-CREATE IT
//*--------------------------------------------------------------------
//CLEANUP  EXEC PGM=IEFBR14
//OLDOUT   DD DSN=&SYSUID..SETTLE.OUT,DISP=(MOD,DELETE,DELETE),
//            SPACE=(TRK,(1,1)),UNIT=SYSDA
//*--------------------------------------------------------------------
//* RUN ONLY IF THE COMPILE/LINK ENDED WITH RC <= 4
//*--------------------------------------------------------------------
//RUN      EXEC PGM=SETTLE,
//            COND=((4,LT,COMPLINK.COBOL),(4,LT,COMPLINK.LKED))
//STEPLIB  DD DSN=&SYSUID..LOAD,DISP=SHR
//TXNIN    DD DSN=&SYSUID..SETTLE.TXNS,DISP=SHR
//SETLOUT  DD DSN=&SYSUID..SETTLE.OUT,
//            DISP=(NEW,CATLG,DELETE),
//            SPACE=(TRK,(1,1)),UNIT=SYSDA,
//            DCB=(RECFM=FB,LRECL=43,BLKSIZE=0)
//SYSOUT   DD SYSOUT=*
