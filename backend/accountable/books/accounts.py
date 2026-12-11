"""The chart of accounts (J2), and the one place its codes are written."""

from dataclasses import dataclass

DEBIT, CREDIT = "debit", "credit"

CASH = "1000"
RECEIVABLE = "1100"
PAYABLE = "2000"
TAX_PAYABLE = "2100"
OWNERS_EQUITY = "3000"
REVENUE = "4000"


@dataclass(frozen=True)
class Account:
    code: str
    name: str
    type: str
    normal_side: str


CHART = (
    Account(CASH, "Cash", "asset", DEBIT),
    Account(RECEIVABLE, "Receivable", "asset", DEBIT),
    Account(PAYABLE, "Payable", "liability", CREDIT),
    Account(TAX_PAYABLE, "Tax payable", "liability", CREDIT),
    Account(OWNERS_EQUITY, "Owner's equity", "equity", CREDIT),
    Account(REVENUE, "Revenue", "revenue", CREDIT),
    Account("5100", "Software", "expense", DEBIT),
    Account("5200", "Contractors", "expense", DEBIT),
    Account("5300", "Travel", "expense", DEBIT),
    Account("5400", "Office", "expense", DEBIT),
    Account("5500", "Marketing", "expense", DEBIT),
    Account("5900", "Other", "expense", DEBIT),
)

# In the order of the bill categories (E6), so each expense account follows its category.
_EXPENSE_CODES = {
    "software": "5100",
    "contractors": "5200",
    "travel": "5300",
    "office": "5400",
    "marketing": "5500",
    "other": "5900",
}


def expense_for(category: str) -> str:
    """The expense account's code for a bill category."""
    return _EXPENSE_CODES[category]
