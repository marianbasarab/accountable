"""What the invoices' events post to the books (J7 to J9): issuing, voiding, and a payment and its deletion."""

from datetime import date, datetime

from sqlalchemy import Connection

from accountable.books import accounts
from accountable.books.posting import Entry, Line, live, post, reverse


def issued_entry(invoice_id: int, on: date, subtotal_cents: int, tax_cents: int, total_cents: int) -> Entry:
    """Receivable for the total, Revenue for the subtotal and Tax payable for the tax, on the issue date."""
    return Entry(
        on=on,
        kind="invoice_issued",
        source_type="invoice",
        source_id=invoice_id,
        document_type="invoice",
        document_id=invoice_id,
        lines=[
            Line(accounts.RECEIVABLE, debit_cents=total_cents),
            Line(accounts.REVENUE, credit_cents=subtotal_cents),
            Line(accounts.TAX_PAYABLE, credit_cents=tax_cents),
        ],
    )


def payment_entry(payment_id: int, invoice_id: int, on: date, amount_cents: int) -> Entry:
    """Cash in and Receivable down, on the payment's date. It links to its invoice's page."""
    return Entry(
        on=on,
        kind="payment_recorded",
        source_type="payment",
        source_id=payment_id,
        document_type="invoice",
        document_id=invoice_id,
        lines=[Line(accounts.CASH, debit_cents=amount_cents), Line(accounts.RECEIVABLE, credit_cents=amount_cents)],
    )


def post_issued(
    conn: Connection, invoice_id: int, issue_date: date, totals: tuple[int, int, int], user: str, now: datetime
) -> None:
    subtotal_cents, tax_cents, total_cents = totals
    post(conn, issued_entry(invoice_id, issue_date, subtotal_cents, tax_cents, total_cents), user, now)


def post_payment(
    conn: Connection, payment_id: int, invoice_id: int, on: date, amount_cents: int, user: str, now: datetime
) -> None:
    post(conn, payment_entry(payment_id, invoice_id, on, amount_cents), user, now)


def reverse_issued(conn: Connection, invoice_id: int, user: str, now: datetime) -> None:
    for entry in live(conn, "invoice", invoice_id):
        reverse(conn, entry.id, "invoice_voided", user, now)


def reverse_payment(conn: Connection, payment_id: int, user: str, now: datetime) -> None:
    for entry in live(conn, "payment", payment_id):
        reverse(conn, entry.id, "payment_deleted", user, now)
