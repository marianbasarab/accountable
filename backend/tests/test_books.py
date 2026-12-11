"""The books' postings (J1 to J14): the rules of posting, then each event's entries."""

import re
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta
from pathlib import Path

import pytest
from accountable import db, users
from accountable.books import accounts
from accountable.books.posting import Entry, Line, live, post, post_many, reverse
from accountable.books.tables import accounts as accounts_table
from accountable.books.tables import journal_entries, journal_lines
from books_view import balance, booked, net
from conftest import TODAY
from sqlalchemy import func, select

DANA, ALEX = users.TEAMMATES[0].id, users.TEAMMATES[1].id
LATER = datetime(2026, 12, 25, 9, 0, 0)
ON = date(2026, 9, 14)


def entry(*lines: Line, on: date = ON, source_id: int | None = 7) -> Entry:
    return Entry(on, "invoice_issued", "invoice", source_id, "invoice", source_id, lines)


def sale(total: int = 1089, tax: int = 89) -> Entry:
    return entry(
        Line(accounts.RECEIVABLE, debit_cents=total),
        Line(accounts.REVENUE, credit_cents=total - tax),
        Line(accounts.TAX_PAYABLE, credit_cents=tax),
    )


def put(conn, new: Entry, user: str | None, now: datetime) -> int:
    entry_id = post(conn, new, user, now)
    assert entry_id is not None
    return entry_id


def counts() -> tuple[int, int]:
    with db.reading() as conn:
        entries = conn.execute(select(func.count()).select_from(journal_entries)).scalar_one()
        return entries, conn.execute(select(func.count()).select_from(journal_lines)).scalar_one()


def lines_of(entry_id: int | None) -> list[tuple[str, int, int]]:
    assert entry_id is not None
    with db.reading() as conn:
        rows = conn.execute(
            select(accounts_table.c.code, journal_lines.c.debit_cents, journal_lines.c.credit_cents)
            .join(accounts_table, accounts_table.c.id == journal_lines.c.account_id)
            .where(journal_lines.c.entry_id == entry_id)
            .order_by(journal_lines.c.id)
        )
        return [tuple(row) for row in rows]


@pytest.fixture(autouse=True)
def teammates(database):
    with db.writing() as conn:
        users.add_missing_teammates(conn)


def test_a_balanced_entry_is_written_with_its_lines_in_cents(database, now=LATER):
    with db.writing() as conn:
        entry_id = post(conn, sale(), DANA, now)
    assert counts() == (1, 3)
    assert lines_of(entry_id) == [("1100", 1089, 0), ("4000", 0, 1000), ("2100", 0, 89)]
    with db.reading() as conn:
        row = conn.execute(select(journal_entries)).one()
    assert (row.entry_date, row.kind, row.source_type, row.source_id) == (ON, "invoice_issued", "invoice", 7)
    assert (row.document_type, row.document_id, row.created_by, row.created_at) == ("invoice", 7, DANA, LATER)
    assert row.reverses_id is None


def test_an_entry_that_does_not_balance_is_refused_and_nothing_is_written(database):
    unbalanced = entry(Line(accounts.CASH, debit_cents=100), Line(accounts.RECEIVABLE, credit_cents=99))
    with pytest.raises(ValueError, match="balance"), db.writing() as conn:
        post(conn, unbalanced, None, LATER)
    assert counts() == (0, 0)


@pytest.mark.parametrize(
    "line",
    [Line(accounts.CASH, debit_cents=-5), Line(accounts.CASH, debit_cents=5, credit_cents=5)],
    ids=["below zero", "both sides"],
)
def test_a_line_must_take_one_side_in_cents_above_zero(database, line):
    with pytest.raises(ValueError, match="one side"), db.writing() as conn:
        post(conn, entry(line, Line(accounts.RECEIVABLE, credit_cents=5)), None, LATER)
    assert counts() == (0, 0)


def test_lines_of_zero_are_left_out(database):
    with db.writing() as conn:
        entry_id = post(conn, sale(total=1000, tax=0), None, LATER)
    assert lines_of(entry_id) == [("1100", 1000, 0), ("4000", 0, 1000)]


def test_an_entry_of_nothing_is_not_posted(database):
    with db.writing() as conn:
        posted = post(conn, entry(Line(accounts.CASH), Line(accounts.OWNERS_EQUITY)), None, LATER)
    assert posted is None
    assert counts() == (0, 0)


def test_a_reversal_swaps_every_line_and_keeps_the_date_source_and_a_link_back(database):
    with db.writing() as conn:
        original = put(conn, sale(), DANA, LATER)
        reversal = reverse(conn, original, "invoice_voided", ALEX, LATER)
    assert lines_of(reversal) == [("1100", 0, 1089), ("4000", 1000, 0), ("2100", 89, 0)]
    with db.reading() as conn:
        row = conn.execute(select(journal_entries).where(journal_entries.c.id == reversal)).one()
    assert (row.entry_date, row.kind, row.source_type, row.source_id) == (ON, "invoice_voided", "invoice", 7)
    assert (row.document_type, row.document_id, row.reverses_id, row.created_by) == (
        "invoice",
        7,
        original,
        ALEX,
    )


def test_a_reversal_is_dated_as_the_entry_was_not_as_the_day_it_was_made(database):
    with db.writing() as conn:
        original = put(conn, sale(), None, datetime(2026, 9, 14, 8, 0))
        reversal = reverse(conn, original, "invoice_voided", None, datetime(2026, 12, 25, 8, 0))
        dates = conn.execute(select(journal_entries.c.entry_date).where(journal_entries.c.id == reversal)).scalar_one()
    assert dates == ON


def test_an_entry_is_reversed_at_most_once(database):
    with db.writing() as conn:
        original = put(conn, sale(), None, LATER)
        reverse(conn, original, "invoice_voided", None, LATER)
    with pytest.raises(ValueError, match="already reversed"), db.writing() as conn:
        reverse(conn, original, "invoice_voided", None, LATER)
    assert counts()[0] == 2


def test_live_gives_what_has_not_been_reversed_and_is_not_a_reversal(database):
    with db.writing() as conn:
        first = put(conn, sale(), None, LATER)
        reverse(conn, first, "invoice_voided", None, LATER)
        second = put(conn, sale(total=500, tax=0), None, LATER)
        other = put(conn, entry(Line(accounts.CASH, 1), Line(accounts.RECEIVABLE, 0, 1), source_id=8), None, LATER)
        found = live(conn, "invoice", 7)
    assert [posted.id for posted in found] == [second]
    assert found[0].lines[0].account == accounts.RECEIVABLE
    assert found[0].touches(accounts.REVENUE) and not found[0].touches(accounts.CASH)
    with db.reading() as conn:
        assert [posted.id for posted in live(conn, "invoice", 8)] == [other]
        assert live(conn, "invoice", 9) == []


def test_post_many_writes_a_list_in_order_and_says_which_were_left_out(database):
    entries = [sale(), entry(Line(accounts.CASH), Line(accounts.OWNERS_EQUITY)), sale(total=500, tax=0)]
    with db.writing() as conn:
        ids = post_many(conn, entries, lambda _entry: DANA, LATER)
    assert ids[1] is None
    assert lines_of(ids[0]) == [("1100", 1089, 0), ("4000", 0, 1000), ("2100", 0, 89)]
    assert lines_of(ids[2]) == [("1100", 500, 0), ("4000", 0, 500)]
    assert counts() == (2, 5)


def test_post_many_refuses_an_unbalanced_entry_and_writes_none(database):
    bad = entry(Line(accounts.CASH, debit_cents=1))
    with pytest.raises(ValueError, match="balance"), db.writing() as conn:
        post_many(conn, [sale(), bad], lambda _entry: None, LATER)
    assert counts() == (0, 0)


def test_post_many_of_nothing_writes_nothing(database):
    with db.writing() as conn:
        assert post_many(conn, [], lambda _entry: None, LATER) == []
    assert post_many_none() == [None]


def post_many_none() -> list:
    with db.writing() as conn:
        return post_many(conn, [entry()], lambda _entry: None, LATER)


def test_the_chart_has_twelve_accounts_with_the_six_bill_categories_in_order(database):
    from accountable.bills.tables import CATEGORIES

    assert [account.code for account in accounts.CHART] == [
        "1000", "1100", "2000", "2100", "3000", "4000", "5100", "5200", "5300", "5400", "5500", "5900",
    ]  # fmt: skip
    assert [accounts.expense_for(category) for category in CATEGORIES] == [
        account.code for account in accounts.CHART[6:]
    ]


# What each event posts (J7 to J14), through the routes

TOTAL = 391950  # One annual support plan, $3,600.00, and 8.875% tax of $319.50.
ALEX_ID = users.TEAMMATES[0].id  # The api client signs in as Alex.
TEN_DAYS_AGO = TODAY - timedelta(days=10)


def invoice_entries(invoice_id: int):
    return booked("invoice", invoice_id)


def an_invoice(billing, on: date = TEN_DAYS_AGO) -> dict:
    return billing.issued(billing.line("Annual support plan"), on=on)


def test_issuing_posts_receivable_revenue_and_tax_on_the_issue_date_by_the_person(billing):
    invoice = an_invoice(billing)
    [entry] = invoice_entries(invoice["id"])
    assert entry.lines == (("1100", TOTAL, 0), ("4000", 0, 360000), ("2100", 0, 31950))
    assert (entry.on, entry.kind, entry.created_by, entry.reverses_id) == (
        TEN_DAYS_AGO,
        "invoice_issued",
        ALEX_ID,
        None,
    )
    assert (entry.source_type, entry.source_id, entry.document_type, entry.document_id) == (
        "invoice",
        invoice["id"],
        "invoice",
        invoice["id"],
    )


def test_an_invoice_with_no_tax_has_no_tax_line(billing):
    assert billing.api.patch("/api/settings", json={"tax_rate": "0"}).status_code == 200
    invoice = an_invoice(billing)
    [entry] = invoice_entries(invoice["id"])
    assert entry.lines == (("1100", 360000, 0), ("4000", 0, 360000))


def test_what_the_invoice_says_is_what_is_posted(billing):
    invoice = billing.issued(billing.line("Pro license", quantity=3), billing.line("Training day"))
    [entry] = invoice_entries(invoice["id"])
    assert entry.lines[0] == ("1100", invoice["total_cents"], 0)
    assert entry.lines[1] == ("4000", 0, invoice["subtotal_cents"])
    assert entry.lines[2] == ("2100", 0, invoice["tax_cents"])


def test_a_draft_saved_changed_and_deleted_posts_nothing(billing):
    draft = billing.draft()
    saved = billing.api.patch(f"/api/invoices/{draft['id']}", json={"lines": [billing.line("Pro license")]})
    assert saved.status_code == 200
    billing.api.patch(f"/api/invoices/{draft['id']}", json={"lines": [billing.line("Training day")]})
    assert billing.api.delete(f"/api/invoices/{draft['id']}").status_code == 204
    assert booked() == []


def test_a_refused_issue_posts_nothing(billing):
    draft = billing.draft()
    reply = billing.api.post(f"/api/invoices/{draft['id']}/issue", json={"lines": []})
    assert reply.status_code == 422
    assert booked() == []


def test_voiding_reverses_the_entry_dated_as_it_was_and_the_invoices_lines_cancel(billing):
    invoice = an_invoice(billing)
    assert billing.api.post(f"/api/invoices/{invoice['id']}/void", json={}).status_code == 200
    issued, reversal = invoice_entries(invoice["id"])
    assert reversal.lines == (("1100", 0, TOTAL), ("4000", 360000, 0), ("2100", 31950, 0))
    assert (reversal.on, reversal.kind, reversal.reverses_id, reversal.created_by) == (
        TEN_DAYS_AGO,
        "invoice_voided",
        issued.id,
        ALEX_ID,
    )
    assert net("invoice", invoice["id"]) == {}


def test_a_refused_void_posts_nothing_more(billing):
    invoice = an_invoice(billing)
    billing.pay(invoice, 100, on=TODAY)
    assert billing.api.post(f"/api/invoices/{invoice['id']}/void", json={}).status_code == 409
    assert len(booked()) == 2


def test_a_payment_posts_cash_and_receivable_on_its_date_linked_to_its_invoice(billing):
    invoice = an_invoice(billing)
    paid = billing.pay(invoice, 150000, on=TODAY - timedelta(days=4))
    [entry] = booked("payment", paid["payments"][0]["id"])
    assert entry.lines == (("1000", 150000, 0), ("1100", 0, 150000))
    assert (entry.on, entry.kind, entry.created_by) == (TODAY - timedelta(days=4), "payment_recorded", ALEX_ID)
    assert (entry.document_type, entry.document_id) == ("invoice", invoice["id"])


def test_deleting_a_payment_reverses_it_dated_as_the_payment_was_not_today(billing):
    invoice = an_invoice(billing)
    paid = billing.pay(invoice, 150000, on=TODAY - timedelta(days=4))
    payment_id = paid["payments"][0]["id"]
    with billing.on(TODAY + timedelta(days=30)):
        reply = billing.api.delete(f"/api/invoices/{invoice['id']}/payments/{payment_id}")
    assert reply.status_code == 200
    original, reversal = booked("payment", payment_id)
    assert reversal.lines == (("1000", 0, 150000), ("1100", 150000, 0))
    assert (reversal.on, reversal.kind, reversal.reverses_id) == (original.on, "payment_deleted", original.id)
    assert reversal.on == TODAY - timedelta(days=4)
    assert net("payment", payment_id) == {}


def test_a_refused_payment_posts_nothing(billing):
    invoice = an_invoice(billing)
    body = {"paid_on": TODAY.isoformat(), "amount_cents": TOTAL + 1, "method": "card"}
    assert billing.api.post(f"/api/invoices/{invoice['id']}/payments", json=body).status_code == 422
    assert len(booked()) == 1


def test_a_payment_deleted_before_a_void_leaves_the_invoice_at_nothing_in_receivable(billing):
    invoice = an_invoice(billing)
    paid = billing.pay(invoice, 1000)
    billing.api.delete(f"/api/invoices/{invoice['id']}/payments/{paid['payments'][0]['id']}")
    billing.api.post(f"/api/invoices/{invoice['id']}/void", json={})
    assert balance("1100") == 0
    assert balance("1000") == 0


def test_twenty_payments_at_once_all_post_and_the_books_balance(billing):
    invoice = an_invoice(billing)
    body = {"paid_on": TODAY.isoformat(), "amount_cents": 100, "method": "card"}
    with ThreadPoolExecutor(max_workers=8) as pool:
        replies = list(
            pool.map(lambda _: billing.api.post(f"/api/invoices/{invoice['id']}/payments", json=body), range(20))
        )
    assert {reply.status_code for reply in replies} == {201}
    assert balance("1000") == 2000
    assert balance("1100") == TOTAL - 2000
    assert sum(sum(debit - credit for _, debit, credit in entry.lines) for entry in booked()) == 0


# Bills (J10 to J12)


def a_bill(api, supplier: int, **values) -> dict:
    body = {
        "organization_id": supplier,
        "bill_number": "INV-0042",
        "bill_date": "2026-10-01",
        "amount_cents": 124000,
        "tax_cents": 11005,
        "category": "software",
        **values,
    }
    reply = api.post("/api/bills", json=body)
    assert reply.status_code == 201, reply.text
    return reply.json()


def change(api, bill: dict, **values) -> dict:
    reply = api.patch(f"/api/bills/{bill['id']}", json=values)
    assert reply.status_code == 200, reply.text
    return reply.json()


@pytest.fixture
def supplier(make) -> int:
    return make.organization("Northwind Software")


BILL_TOTAL = 135005


def live_lines(bill: dict) -> dict[str, int]:
    return net("bill", bill["id"])


@pytest.mark.parametrize(
    ("category", "code"),
    [
        ("software", "5100"),
        ("contractors", "5200"),
        ("travel", "5300"),
        ("office", "5400"),
        ("marketing", "5500"),
        ("other", "5900"),
    ],
)
def test_each_category_debits_its_own_expense_account_at_amount_plus_tax_on_the_bill_date(
    api, supplier, category, code
):
    bill = a_bill(api, supplier, category=category)
    [entry] = booked("bill", bill["id"])
    assert entry.lines == ((code, BILL_TOTAL, 0), ("2000", 0, BILL_TOTAL))
    assert (entry.on, entry.kind, entry.created_by) == (date(2026, 10, 1), "bill_added", ALEX_ID)
    assert (entry.document_type, entry.document_id) == ("bill", bill["id"])


def test_a_bill_added_already_paid_has_both_entries(api, supplier):
    bill = a_bill(api, supplier, paid_on="2026-10-20")
    bill_entry, paid_entry = booked("bill", bill["id"])
    assert bill_entry.lines == (("5100", BILL_TOTAL, 0), ("2000", 0, BILL_TOTAL))
    assert paid_entry.lines == (("2000", BILL_TOTAL, 0), ("1000", 0, BILL_TOTAL))
    assert (paid_entry.on, paid_entry.kind) == (date(2026, 10, 20), "bill_added")


def test_marking_a_bill_paid_posts_payable_and_cash_on_the_paid_date(api, supplier):
    bill = a_bill(api, supplier)
    change(api, bill, paid_on="2026-10-20")
    _, paid = booked("bill", bill["id"])
    assert paid.lines == (("2000", BILL_TOTAL, 0), ("1000", 0, BILL_TOTAL))
    assert (paid.on, paid.kind, paid.created_by) == (date(2026, 10, 20), "bill_paid", ALEX_ID)


def test_marking_a_bill_unpaid_reverses_the_paid_entry_dated_as_it_was(api, supplier):
    bill = a_bill(api, supplier)
    change(api, bill, paid_on="2026-10-20")
    change(api, bill, paid_on=None)
    _, paid, reversal = booked("bill", bill["id"])
    assert (reversal.on, reversal.kind, reversal.reverses_id) == (date(2026, 10, 20), "bill_unpaid", paid.id)
    assert live_lines(bill) == {"5100": BILL_TOTAL, "2000": -BILL_TOTAL}


def test_paid_again_with_a_new_date_posts_a_new_paid_entry(api, supplier):
    bill = a_bill(api, supplier)
    change(api, bill, paid_on="2026-10-20")
    change(api, bill, paid_on=None)
    change(api, bill, paid_on="2026-10-25")
    last = booked("bill", bill["id"])[-1]
    assert (last.on, last.kind) == (date(2026, 10, 25), "bill_paid")
    assert live_lines(bill) == {"5100": BILL_TOTAL, "1000": -BILL_TOTAL}


def test_a_changed_paid_date_reverses_the_paid_entry_and_posts_it_again_and_leaves_the_bills_entry(api, supplier):
    bill = a_bill(api, supplier, paid_on="2026-10-20")
    change(api, bill, paid_on="2026-10-22")
    entries = booked("bill", bill["id"])
    assert [entry.kind for entry in entries] == ["bill_added", "bill_added", "bill_changed", "bill_changed"]
    assert [entry.on for entry in entries] == [
        date(2026, 10, 1),
        date(2026, 10, 20),
        date(2026, 10, 20),
        date(2026, 10, 22),
    ]


def test_a_changed_category_reverses_only_the_bills_entry_and_posts_one_for_the_new_category(api, supplier):
    bill = a_bill(api, supplier, category="travel")
    change(api, bill, category="office")
    added, reversal, new = booked("bill", bill["id"])
    assert (reversal.reverses_id, reversal.on, reversal.kind) == (added.id, date(2026, 10, 1), "bill_changed")
    assert new.lines == (("5400", BILL_TOTAL, 0), ("2000", 0, BILL_TOTAL))
    assert new.on == date(2026, 10, 1)
    assert live_lines(bill) == {"5400": BILL_TOTAL, "2000": -BILL_TOTAL}


def test_a_changed_total_on_a_paid_bill_reverses_and_posts_both_entries(api, supplier):
    bill = a_bill(api, supplier, paid_on="2026-10-20")
    change(api, bill, amount_cents=200000)
    assert len(booked("bill", bill["id"])) == 6
    assert live_lines(bill) == {"5100": 211005, "1000": -211005}


def test_a_changed_bill_date_moves_the_bills_entry_to_its_new_date(api, supplier):
    bill = a_bill(api, supplier)
    change(api, bill, bill_date="2026-10-05")
    *_, last = booked("bill", bill["id"])
    assert last.on == date(2026, 10, 5)
    assert net("bill", bill["id"], up_to=date(2026, 10, 2)) == {}


@pytest.mark.parametrize(
    "values",
    [
        {"notes": "New note"},
        {"due_date": "2026-11-15"},
        {"bill_number": "INV-9999"},
        {"supplier": True},
    ],
    ids=["note", "due date", "bill number", "supplier"],
)
def test_a_change_to_what_isnt_on_the_entries_posts_nothing(api, make, supplier, values):
    bill = a_bill(api, supplier, paid_on="2026-10-20")
    if "supplier" in values:
        values = {"organization_id": make.organization("Fieldstone Development")}
    change(api, bill, **values)
    assert len(booked("bill", bill["id"])) == 2


def test_a_save_that_alters_nothing_posts_nothing(api, supplier):
    bill = a_bill(api, supplier)
    change(api, bill, amount_cents=bill["amount_cents"])
    assert len(booked("bill", bill["id"])) == 1


def test_a_bill_of_nothing_posts_nothing_and_a_paid_one_changed_to_something_posts_both(api, supplier):
    bill = a_bill(api, supplier, amount_cents=0, tax_cents=0, paid_on="2026-10-20")
    assert booked("bill", bill["id"]) == []
    change(api, bill, amount_cents=500)
    assert live_lines(bill) == {"5100": 500, "1000": -500}


def test_deleting_an_unpaid_bill_reverses_only_the_bills_entry(api, supplier):
    bill = a_bill(api, supplier)
    assert api.delete(f"/api/bills/{bill['id']}").status_code == 204
    added, reversal = booked("bill", bill["id"])
    assert (reversal.kind, reversal.reverses_id, reversal.on, reversal.created_by) == (
        "bill_deleted",
        added.id,
        date(2026, 10, 1),
        ALEX_ID,
    )
    assert live_lines(bill) == {}


def test_deleting_a_paid_bill_reverses_each_entry_dated_as_it_was(api, supplier):
    bill = a_bill(api, supplier, paid_on="2026-10-20")
    api.delete(f"/api/bills/{bill['id']}")
    entries = booked("bill", bill["id"])
    assert [(entry.kind, entry.on) for entry in entries[2:]] == [
        ("bill_deleted", date(2026, 10, 1)),
        ("bill_deleted", date(2026, 10, 20)),
    ]
    assert live_lines(bill) == {}


def test_a_refused_bill_save_posts_nothing(api, supplier):
    bill = a_bill(api, supplier)
    reply = api.patch(f"/api/bills/{bill['id']}", json={"category": "office", "paid_on": "2027-01-01"})
    assert reply.status_code == 422
    assert api.post("/api/bills", json={"organization_id": supplier, "bill_number": "x"}).status_code == 422
    assert len(booked()) == 1


# The opening balance (J13)


def opening(api, cents: int | None, on: str | None, **more) -> None:
    reply = api.patch(
        "/api/settings",
        json={"company_name": "Plainsong Systems", "opening_balance_cents": cents, "opening_balance_on": on, **more},
    )
    assert reply.status_code == 200, reply.text


def test_an_opening_balance_debits_cash_and_credits_owners_equity_on_its_date(api):
    opening(api, 4_000_000, "2026-01-01")
    [entry] = booked("opening_balance")
    assert entry.lines == (("1000", 4_000_000, 0), ("3000", 0, 4_000_000))
    assert (entry.on, entry.kind, entry.created_by, entry.source_id, entry.document_type) == (
        date(2026, 1, 1),
        "opening_balance_set",
        ALEX_ID,
        None,
        None,
    )


def test_a_changed_amount_or_date_reverses_the_old_entry_dated_as_it_was_and_posts_a_new_one(api):
    opening(api, 4_000_000, "2026-01-01")
    opening(api, 5_000_000, "2026-01-01")
    opening(api, 5_000_000, "2026-02-01")
    first, reversal, second, reversal_two, third = booked("opening_balance")
    assert (reversal.reverses_id, reversal.on, reversal.kind) == (first.id, date(2026, 1, 1), "opening_balance_changed")
    assert (second.kind, second.lines[0]) == ("opening_balance_changed", ("1000", 5_000_000, 0))
    assert (reversal_two.reverses_id, reversal_two.on) == (second.id, date(2026, 1, 1))
    assert (third.on, third.lines[0]) == (date(2026, 2, 1), ("1000", 5_000_000, 0))
    assert balance("1000") == 5_000_000


def test_a_balance_below_zero_debits_owners_equity_and_credits_cash(api):
    opening(api, -425000, "2026-01-01")
    [entry] = booked("opening_balance")
    assert entry.lines == (("3000", 425000, 0), ("1000", 0, 425000))
    assert balance("1000") == -425000


def test_clearing_the_balance_reverses_the_entry(api):
    opening(api, 4_000_000, "2026-01-01")
    opening(api, None, None)
    first, reversal = booked("opening_balance")
    assert (reversal.kind, reversal.reverses_id, reversal.on) == ("opening_balance_cleared", first.id, date(2026, 1, 1))
    assert balance("1000") == 0


def test_a_balance_of_zero_is_saved_but_posts_no_entry_and_replaces_an_old_one(api):
    opening(api, 0, "2026-01-01")
    assert booked() == []
    opening(api, 100, "2026-01-01")
    opening(api, 0, "2026-01-01")
    assert balance("1000") == 0
    assert len(booked()) == 2


def test_a_save_of_other_settings_posts_nothing(api):
    opening(api, 4_000_000, "2026-01-01")
    reply = api.patch("/api/settings", json={"company_name": "Plainsong", "tax_rate": "5"})
    assert reply.status_code == 200
    reply = api.patch("/api/settings", json={"opening_balance_cents": 4_000_000})
    assert reply.status_code == 200
    assert len(booked()) == 1


def test_a_refused_settings_save_posts_nothing(api):
    reply = api.patch("/api/settings", json={"opening_balance_cents": 100, "opening_balance_on": "2099-01-01"})
    assert reply.status_code == 422
    assert booked() == []


# The books are only ever added to (J2, J4)


def test_the_books_have_no_route_that_writes(api):
    for path in ("/api/books/accounts", "/api/books/balances", "/api/books/monthly", "/api/books/entries"):
        for method in (api.post, api.put, api.patch):
            assert method(path, json={}).status_code == 405, (path, method)
        assert api.delete(path).status_code == 405, path


def test_nothing_but_the_clearing_commands_and_the_migration_deletes_or_updates_a_row_of_the_books():
    package = Path(__file__).resolve().parents[1] / "accountable"
    allowed = {package / "cli.py", package / "migrations" / "versions" / "0012_books.py"}
    writes = re.compile(r"\b(update|delete)\((\w+\.)?(journal_entries|journal_lines|accounts)\b")
    for path in package.rglob("*.py"):
        if path not in allowed:
            assert not writes.search(path.read_text()), path
    # The pattern finds what it's looking for.
    assert writes.search("conn.execute(delete(journal_lines))")


def test_an_entry_carries_the_person_from_the_token_whatever_the_request_says(billing, sign_in_as):
    sign_in_as(users.TEAMMATES[2].id)
    invoice = billing.api.post("/api/invoices", json={"deal_id": billing.deal, "created_by": ALEX_ID}).json()
    reply = billing.api.post(
        f"/api/invoices/{invoice['id']}/issue",
        json={"lines": [billing.line("Pro license")], "created_by": ALEX_ID, "issued_by": ALEX_ID},
    )
    assert reply.status_code == 200
    [entry] = booked("invoice", invoice["id"])
    assert entry.created_by == users.TEAMMATES[2].id
