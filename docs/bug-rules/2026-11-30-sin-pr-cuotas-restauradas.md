# Installments reset to three after selecting one

**Symptom:** Returning from the installment screen could show three installments after explicitly choosing one, or substitute a credit card the user did not choose.

**Cause:** An effect rewrote the shared draft's installment count and another picked the first available credit card.

**Prevention:** The installment screen reads the chosen credit card and never writes a default count back into the shared draft. The purchase UI regression test checks opening the installment flow and returning to one.

**PR:** Not opened.
