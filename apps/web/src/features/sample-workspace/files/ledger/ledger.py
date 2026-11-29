from decimal import Decimal


def total(amounts):
    """Sum decimal amounts denominated in the same currency."""
    return sum((Decimal(amount) for amount in amounts), Decimal("0.00"))
