# Build and run the COBOL side locally with GnuCOBOL (brew install gnucobol)

COBC    ?= cobc
BIN     := bin/settle

.PHONY: all run hex test clean

all: $(BIN)

$(BIN): src/SETTLE.cbl copybooks/TXNREC.cpy copybooks/SETLREC.cpy
	@mkdir -p bin
	$(COBC) -x -Wall -I copybooks -o $(BIN) src/SETTLE.cbl

# DD_TXNIN / DD_SETLOUT play the role of //TXNIN and //SETLOUT DD cards.
# SETTLE ends with RC=4 on purpose: the sample data has 2 bad records.
run: $(BIN)
	DD_TXNIN=data/txns.txt DD_SETLOUT=data/settle.dat ./$(BIN); \
	  rc=$$?; echo "SETTLE RC=$$rc"; [ $$rc -le 4 ]

hex:
	xxd -c 43 -g 1 data/settle.dat

test:
	npm test

clean:
	rm -rf bin data/settle.dat
