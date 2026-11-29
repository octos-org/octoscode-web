import invoice from "./files/invoice.txt?raw";
import expenses from "./files/expenses.csv?raw";
import meeting from "./files/meeting.md?raw";
import readme from "./files/ledger/README.md?raw";
import ledger from "./files/ledger/ledger.py?raw";
import report from "./files/ledger/report.py?raw";

export const files = {
  "invoice.txt": invoice,
  "expenses.csv": expenses,
  "meeting.md": meeting,
  "ledger/README.md": readme,
  "ledger/ledger.py": ledger,
  "ledger/report.py": report,
};
