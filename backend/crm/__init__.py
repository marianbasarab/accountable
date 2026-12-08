"""The CRM area: organizations, contacts, deals, activities and the dashboard."""

from backend.crm import activities, contacts, dashboard, deals, organizations

routers = [
    organizations.router,
    contacts.router,
    deals.router,
    activities.router,
    dashboard.router,
]
