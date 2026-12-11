"""What the books give reports (J20 to J24): balances, months and the entries behind a figure."""

from datetime import date, datetime, timedelta

import pytest
from accountable import db, users
from accountable.books import accounts
from accountable.books.posting import Entry, Line, post, reverse
from books_view import booked
from conftest import NOW, TODAY
from test_books_checks import seed

BALANCES = "/api/books/balances"
MONTHLY = "/api/books/monthly"
ENTRIES = "/api/books/entries"
ALEX = users.TEAMMATES[0]
POSTED = datetime(2026, 10, 1, 9, 0)


@pytest.fixture(autouse=True)
def teammates(database):
    with db.writing() as conn:
        users.add_missing_teammates(conn)


def put(
    on: date,
    *lines: Line,
    source: tuple[str, int | None] = ("opening_balance", None),
    document: tuple[str | None, int | None] = (None, None),
    posted: datetime = POSTED,
    kind: str = "invoice_issued",
    user: str | None = None,
) -> int:
    with db.writing() as conn:
        entry_id = post(conn, Entry(on, kind, source[0], source[1], document[0], document[1], lines), user, posted)
    assert entry_id is not None
    return entry_id


def sale(on: date, cents: int, invoice_id: int = 1, **more) -> int:
    return put(
        on,
        Line(accounts.RECEIVABLE, debit_cents=cents),
        Line(accounts.REVENUE, credit_cents=cents),
        source=("invoice", invoice_id),
        document=("invoice", invoice_id),
        **more,
    )


def by_code(reply: dict) -> dict[str, dict]:
    return {account["code"]: account for account in reply["accounts"]}


# The chart


def test_the_chart_comes_in_order(api):
    reply = api.get("/api/books/accounts")
    assert reply.status_code == 200
    assert [account["code"] for account in reply.json()] == [
        "1000", "1100", "2000", "2100", "3000", "4000", "5100", "5200", "5300", "5400", "5500", "5900",
    ]  # fmt: skip
    assert reply.json()[0] == {"code": "1000", "name": "Cash", "type": "asset", "normal_side": "debit"}
    assert reply.json()[4] == {"code": "3000", "name": "Owner's equity", "type": "equity", "normal_side": "credit"}


# Balances (J21)


def test_a_balance_counts_every_entry_up_to_and_including_the_day(api):
    sale(date(2026, 10, 10), 5000)
    day_before = api.get(BALANCES, params={"on": "2026-10-09"}).json()
    assert by_code(day_before)["1100"]["balance_cents"] == "0"
    on_the_day = api.get(BALANCES, params={"on": "2026-10-10"}).json()
    assert by_code(on_the_day)["1100"]["balance_cents"] == "5000"
    assert on_the_day["on"] == "2026-10-10"


def test_a_balance_counts_an_entry_whenever_it_was_posted(api):
    sale(date(2026, 1, 5), 700, posted=datetime(2026, 10, 30, 8, 0))
    assert by_code(api.get(BALANCES, params={"on": "2026-02-01"}).json())["1100"]["balance_cents"] == "700"


def test_the_date_left_out_is_todays(api):
    sale(TODAY, 100)
    sale(TODAY + timedelta(days=1), 900, invoice_id=2)
    reply = api.get(BALANCES).json()
    assert reply["on"] == TODAY.isoformat()
    assert by_code(reply)["1100"]["balance_cents"] == "100"


def test_each_account_is_on_its_normal_side_and_below_zero_means_the_other_side(api):
    sale(date(2026, 10, 1), 5000)
    put(date(2026, 10, 2), Line(accounts.CASH, credit_cents=300), Line(accounts.OWNERS_EQUITY, debit_cents=300))
    found = by_code(api.get(BALANCES).json())
    assert (found["1100"]["debit_cents"], found["1100"]["credit_cents"], found["1100"]["balance_cents"]) == (
        "5000",
        "0",
        "5000",
    )
    assert (found["4000"]["debit_cents"], found["4000"]["credit_cents"], found["4000"]["balance_cents"]) == (
        "0",
        "5000",
        "5000",
    )
    assert found["1000"]["balance_cents"] == "-300"
    assert found["3000"]["balance_cents"] == "-300"
    assert found["4000"]["normal_side"] == "credit"
    assert len(found) == 12


def test_one_account_by_its_code(api):
    sale(date(2026, 10, 1), 5000)
    reply = api.get(BALANCES, params={"account": "4000"}).json()
    assert [account["code"] for account in reply["accounts"]] == ["4000"]
    assert reply["accounts"][0]["balance_cents"] == "5000"


def test_an_unknown_account_is_a_404_and_a_bad_date_a_422(api):
    assert api.get(BALANCES, params={"account": "9999"}).status_code == 404
    for bad in ("2026-13-01", "yesterday", "2026-10-1\x00", ""):
        reply = api.get(BALANCES, params={"on": bad})
        assert reply.status_code == 422, bad
        assert reply.json()["fields"] == {"on": "Enter a date as year, month and day"}


def test_sums_past_two_to_the_53_arrive_as_exact_digits(api):
    big = 2**53 + 1
    sale(date(2026, 10, 1), big)
    sale(date(2026, 10, 2), big, invoice_id=2)
    assert by_code(api.get(BALANCES).json())["1100"]["balance_cents"] == str(2 * big)
    month = api.get(MONTHLY, params={"from": "2026-10", "to": "2026-10"}).json()["months"][0]
    assert {account["code"]: account for account in month["accounts"]}["1100"]["debit_cents"] == str(2 * big)
    entry = api.get(ENTRIES).json()["entries"][0]
    assert entry["lines"][0]["debit_cents"] == str(big)


# Months (J22)


def test_each_month_has_every_account_with_zeros_where_nothing_happened(api):
    sale(date(2026, 12, 31), 100)
    sale(date(2027, 2, 1), 40, invoice_id=2)
    reply = api.get(MONTHLY, params={"from": "2026-11", "to": "2027-02"}).json()
    assert (reply["from"], reply["to"]) == ("2026-11", "2027-02")
    assert [month["month"] for month in reply["months"]] == ["2026-11", "2026-12", "2027-01", "2027-02"]
    assert all(len(month["accounts"]) == 12 for month in reply["months"])
    receivable = [by_code(month)["1100"] for month in reply["months"]]
    assert [(r["debit_cents"], r["credit_cents"], r["movement_cents"]) for r in receivable] == [
        ("0", "0", "0"),
        ("100", "0", "100"),
        ("0", "0", "0"),
        ("40", "0", "40"),
    ]
    revenue = by_code(reply["months"][1])["4000"]
    assert (revenue["credit_cents"], revenue["movement_cents"]) == ("100", "100")


def test_a_month_counts_its_first_and_last_day_and_only_those(api):
    sale(date(2026, 9, 30), 1)
    sale(date(2026, 10, 1), 10, invoice_id=2)
    sale(date(2026, 10, 31), 100, invoice_id=3)
    sale(date(2026, 11, 1), 1000, invoice_id=4)
    month = api.get(MONTHLY, params={"from": "2026-10", "to": "2026-10", "account": "1100"}).json()["months"][0]
    assert [(a["code"], a["debit_cents"]) for a in month["accounts"]] == [("1100", "110")]


def test_a_month_nets_a_reversal_to_nothing_in_the_month_of_the_entry(api):
    entry_id = sale(date(2026, 9, 14), 500)
    with db.writing() as conn:
        reverse(conn, entry_id, "invoice_voided", None, datetime(2026, 10, 20, 8, 0))
    september = api.get(MONTHLY, params={"from": "2026-09", "to": "2026-10"}).json()["months"]
    assert by_code(september[0])["1100"]["movement_cents"] == "0"
    assert by_code(september[0])["1100"]["debit_cents"] == "500"
    assert by_code(september[1])["1100"]["debit_cents"] == "0"


def test_the_months_left_out_are_the_last_twelve_ending_with_this_one(api):
    reply = api.get(MONTHLY).json()
    assert (reply["from"], reply["to"]) == ("2025-11", "2026-10")
    assert len(reply["months"]) == 12
    assert api.get(MONTHLY, params={"to": "2026-03"}).json()["from"] == "2025-04"
    assert api.get(MONTHLY, params={"from": "2026-05"}).json()["to"] == "2026-10"


def test_at_most_120_months(api):
    assert len(api.get(MONTHLY, params={"from": "2017-01", "to": "2026-12"}).json()["months"]) == 120
    too_long = api.get(MONTHLY, params={"from": "2016-12", "to": "2026-12"})
    assert too_long.status_code == 422
    assert "to" in too_long.json()["fields"]


def test_to_before_from_is_a_422(api):
    reply = api.get(MONTHLY, params={"from": "2026-05", "to": "2026-04"})
    assert (reply.status_code, list(reply.json()["fields"])) == (422, ["to"])


@pytest.mark.parametrize(
    "bad",
    [
        "2026-13",
        "2026-00",
        "0000-01",
        "0001-03",
        "1899-12",
        "2026",
        "26-05",
        "2026-5",
        "2026-05-01",
        "x",
        "2026-05\x00",
    ],
)
def test_a_month_that_is_not_one_is_a_422_with_its_own_message(api, bad):
    reply = api.get(MONTHLY, params={"from": bad})
    assert reply.status_code == 422
    assert reply.json()["fields"] == {"from": "Enter a month as year and month, such as 2026-12"}


def test_monthly_asks_about_one_account_or_gets_a_404(api):
    assert api.get(MONTHLY, params={"account": "9999"}).status_code == 404
    only = api.get(MONTHLY, params={"account": "1000"}).json()
    assert {account["code"] for month in only["months"] for account in month["accounts"]} == {"1000"}


# Entries (J23)


def test_entries_come_newest_first_by_date_then_by_when_posted(api):
    first = sale(date(2026, 10, 5), 1, invoice_id=1, posted=datetime(2026, 10, 6, 8, 0))
    second = sale(date(2026, 10, 5), 2, invoice_id=2, posted=datetime(2026, 10, 7, 8, 0))
    newer = sale(date(2026, 10, 9), 3, invoice_id=3, posted=datetime(2026, 10, 1, 8, 0))
    reply = api.get(ENTRIES).json()
    assert reply["count"] == 3
    assert [entry["id"] for entry in reply["entries"]] == [newer, second, first]


def test_entries_come_in_pages_with_the_total(api):
    for number in range(5):
        sale(date(2026, 10, 1) + timedelta(days=number), 100 + number, invoice_id=number + 1)
    page = api.get(ENTRIES, params={"limit": 2, "offset": 2}).json()
    assert page["count"] == 5
    assert [entry["date"] for entry in page["entries"]] == ["2026-10-03", "2026-10-02"]
    assert len(api.get(ENTRIES).json()["entries"]) == 5
    for bad in (0, 201, "x"):
        reply = api.get(ENTRIES, params={"limit": bad})
        assert (reply.status_code, reply.json()["fields"]) == (422, {"limit": "Enter a number from 1 to 200"})
    assert api.get(ENTRIES, params={"limit": 200}).status_code == 200


def test_entries_filter_by_account_dates_and_record(api):
    sale(date(2026, 10, 1), 100, invoice_id=1)
    sale(date(2026, 10, 15), 200, invoice_id=2)
    put(
        date(2026, 10, 20),
        Line(accounts.CASH, 50),
        Line(accounts.RECEIVABLE, credit_cents=50),
        source=("payment", 9),
        document=("invoice", 2),
    )
    assert api.get(ENTRIES, params={"account": "1000"}).json()["count"] == 1
    assert api.get(ENTRIES, params={"account": "1100"}).json()["count"] == 3
    assert api.get(ENTRIES, params={"account": "2000"}).json()["count"] == 0
    window = api.get(ENTRIES, params={"from": "2026-10-02", "to": "2026-10-20"}).json()
    assert [entry["date"] for entry in window["entries"]] == ["2026-10-20", "2026-10-15"]
    one = api.get(ENTRIES, params={"source_type": "invoice", "source_id": 2}).json()
    assert one["count"] == 1
    assert one["entries"][0]["source_id"] == 2
    month_of_revenue = api.get(ENTRIES, params={"account": "4000", "from": "2026-10-01", "to": "2026-10-31"}).json()
    assert month_of_revenue["count"] == 2


def test_an_entry_shows_its_lines_link_person_and_time(api):
    sale(date(2026, 10, 5), 1089, invoice_id=7, user=ALEX.id, posted=datetime(2026, 10, 6, 8, 30))
    [entry] = api.get(ENTRIES).json()["entries"]
    assert entry["lines"] == [
        {"code": "1100", "name": "Receivable", "debit_cents": "1089", "credit_cents": "0"},
        {"code": "4000", "name": "Revenue", "debit_cents": "0", "credit_cents": "1089"},
    ]
    assert (entry["kind"], entry["source_type"], entry["source_id"], entry["link"]) == (
        "invoice_issued",
        "invoice",
        7,
        "/invoices/7",
    )
    assert entry["created_by"] == {"id": ALEX.id, "name": ALEX.name}
    assert entry["created_at"] == "2026-10-06T08:30:00Z"
    assert entry["reverses_id"] is None


def test_links_are_the_invoice_page_for_payments_the_bill_page_and_none_for_the_opening_balance(api):
    put(date(2026, 10, 1), Line(accounts.CASH, 5), Line(accounts.OWNERS_EQUITY, credit_cents=5))
    put(
        date(2026, 10, 2),
        Line(accounts.CASH, 5),
        Line(accounts.RECEIVABLE, credit_cents=5),
        source=("payment", 3),
        document=("invoice", 8),
    )
    put(
        date(2026, 10, 3),
        Line(accounts.PAYABLE, 5),
        Line(accounts.CASH, credit_cents=5),
        source=("bill", 4),
        document=("bill", 4),
    )
    links = {entry["source_type"]: entry["link"] for entry in api.get(ENTRIES).json()["entries"]}
    assert links == {"opening_balance": None, "payment": "/invoices/8", "bill": "/bills/4"}


def test_a_reversal_names_its_entry_and_a_deleted_records_entries_still_read(api):
    entry_id = sale(date(2026, 10, 5), 100, invoice_id=77)
    with db.writing() as conn:
        reversal = reverse(conn, entry_id, "invoice_voided", None, POSTED)
    entries = {
        entry["id"]: entry
        for entry in api.get(ENTRIES, params={"source_type": "invoice", "source_id": 77}).json()["entries"]
    }
    assert entries[reversal]["reverses_id"] == entry_id
    assert entries[reversal]["link"] == "/invoices/77"
    assert api.get("/api/invoices/77").status_code == 404


def test_the_entries_of_a_real_invoice_payment_and_bill_link_to_their_pages(billing, make):
    invoice = billing.issued(billing.line("Annual support plan"), on=TODAY - timedelta(days=3))
    billing.pay(invoice, 1000)
    bill = billing.api.post(
        "/api/bills",
        json={
            "organization_id": make.organization("Acme"),
            "bill_number": "A1",
            "bill_date": "2026-10-01",
            "amount_cents": 500,
            "tax_cents": 0,
            "category": "other",
        },
    ).json()
    links = {(entry["kind"], entry["link"]) for entry in billing.api.get(ENTRIES).json()["entries"]}
    assert links == {
        ("invoice_issued", f"/invoices/{invoice['id']}"),
        ("payment_recorded", f"/invoices/{invoice['id']}"),
        ("bill_added", f"/bills/{bill['id']}"),
    }


@pytest.mark.parametrize(
    "params", [{"from": "x"}, {"to": "2026-02-30"}, {"source_type": "other"}, {"source_id": 0}, {"offset": -1}]
)
def test_a_bad_entries_query_is_a_422(api, params):
    assert api.get(ENTRIES, params=params).status_code == 422


# The ledger's Cash and the cash flow's (J20)


def cash_today(api, day: date) -> tuple[int, int | None]:
    api.app.dependency_overrides[db.local_today] = lambda: day
    ledger = by_code(api.get(BALANCES).json())["1000"]["balance_cents"]
    flow = api.get("/api/cash-flow").json()["cash_today"]
    return int(ledger), None if flow is None else int(flow)


@pytest.mark.parametrize("day", [date(2027, 3, 1), date(2027, 3, 15), date(2027, 3, 31)], ids=str)
def test_the_ledgers_cash_today_equals_the_cash_flows_on_the_sample_data(api, day):
    seed(day)
    ledger, flow = cash_today(api, day)
    assert flow is not None
    assert ledger == flow


def test_a_payment_before_the_opening_balance_makes_the_two_differ_by_exactly_that_amount(billing):
    invoice = billing.issued(billing.line("Annual support plan"), on=TODAY - timedelta(days=20))
    billing.pay(invoice, 5000, on=TODAY - timedelta(days=15))
    saved = billing.api.patch(
        "/api/settings",
        json={"opening_balance_cents": 100000, "opening_balance_on": (TODAY - timedelta(days=10)).isoformat()},
    )
    assert saved.status_code == 200
    ledger, flow = cash_today(billing.api, TODAY)
    assert (ledger, flow) == (105000, 100000)


def test_an_opening_balance_dated_in_the_future_adds_nothing_to_either_yet(api):
    put(TODAY + timedelta(days=5), Line(accounts.CASH, 900), Line(accounts.OWNERS_EQUITY, credit_cents=900))
    assert by_code(api.get(BALANCES).json())["1000"]["balance_cents"] == "0"
    assert (
        by_code(api.get(BALANCES, params={"on": (TODAY + timedelta(days=5)).isoformat()}).json())["1000"][
            "balance_cents"
        ]
        == "900"
    )
    assert len(booked()) == 1
    assert NOW.date() == TODAY
