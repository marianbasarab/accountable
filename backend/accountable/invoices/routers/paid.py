"""Paid invoices, GET /invoices/paid (V32 to V34, V39): the invoices that show as Paid, each with the
date of its latest payment and the days it took.

Added to the app before the invoices' own routes, so /invoices/paid is never read as an invoice's id.
One grouped query gives every row, never one per invoice (Q1). Whether an invoice is paid doesn't
depend on the day, so the route takes no today.
"""

from fastapi import APIRouter
from sqlalchemy import func, select

from accountable import db
from accountable.crm.tables import deals, organizations
from accountable.invoices import figures, schemas
from accountable.invoices.tables import ISSUED, invoices, payments

router = APIRouter(prefix="/invoices")


@router.get("/paid")
def paid() -> list[schemas.PaidInvoice]:
    cleared = (
        select(
            payments.c.invoice_id,
            func.sum(payments.c.amount_cents).label("paid"),
            func.max(payments.c.paid_on).label("paid_on"),
        )
        .group_by(payments.c.invoice_id)
        .subquery()
    )
    query = (
        select(
            invoices.c.id,
            invoices.c.number,
            invoices.c.issue_order,
            invoices.c.status,
            invoices.c.issue_date,
            invoices.c.total_cents,
            invoices.c.organization_id,
            organizations.c.name.label("organization_name"),
            deals.c.id.label("deal_id"),
            deals.c.name.label("deal_name"),
            cleared.c.paid,
            cleared.c.paid_on,
        )
        .join(cleared, cleared.c.invoice_id == invoices.c.id)
        .join(deals, invoices.c.deal_id == deals.c.id)
        .outerjoin(organizations, invoices.c.organization_id == organizations.c.id)
        .where(invoices.c.status == ISSUED)
    )
    with db.reading() as conn:
        rows = conn.execute(query).all()
    return [
        schemas.PaidInvoice(
            id=row.id,
            number=row.number,
            issue_order=row.issue_order,
            organization=(
                None
                if row.organization_id is None
                else schemas.Named(id=row.organization_id, name=row.organization_name)
            ),
            deal=schemas.Named(id=row.deal_id, name=row.deal_name),
            issue_date=row.issue_date,
            paid_on=row.paid_on,
            days_to_pay=figures.days_to_pay(row.issue_date, row.paid_on),
            total_cents=row.total_cents,
        )
        for row in rows
        if figures.is_paid(row.status, row.total_cents, row.paid)
    ]
