import csv
from pathlib import Path
from ledger import total


def report(csv_path):
    with csv_path.open(encoding="utf-8", newline="") as source:
        amounts = {}
        for row in csv.DictReader(source):
            amounts.setdefault(row["currency"], []).append(row["amount"])
    return {currency: total(values) for currency, values in amounts.items()}


if __name__ == "__main__":
    sheet = Path(__file__).resolve().parents[1] / "expenses.csv"
    for currency, amount in report(sheet).items():
        print(f"{currency} {amount:.2f}")
