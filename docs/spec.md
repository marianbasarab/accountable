# Spec: Accountable

This file is the short version of the spec: the problem Accountable solves, what it is, the terms and quality rules every area shares, and an index of the [area files](#area-files) in `docs/specs/`, which hold the detail. Together they describe Accountable as it is today. A change edits the files it affects on its branch, so that once the change is merged, the spec describes the product with that change in it. Each change's own intent and plan are in `docs/changes/<branch name>/`.

The look is set by [Visual design](specs/visual-design.md#visual-design) and the [design reference](specs/visual-design.md#design-reference), `docs/mockups/4-chosen-design.html`. The stack is in `docs/TECH_STACK.md`.

## Problem

A small business keeps track of its customers and sales in spreadsheets, inboxes and people's heads. Nobody can see at a glance which companies we deal with, who our contacts are, what's in the sales pipeline, what happened last with a customer or what needs doing next. Prices live in people's heads and old emails too, so the same thing gets quoted at different prices. What's agreed with a customer is in emails and spreadsheets, so nothing ties a quote to its deal, and nobody can see what was offered or whether the customer accepted. Once a deal is won, billing happens somewhere else, so nobody can see what customers owe, which invoices are overdue or who has paid. And nobody can see what the business owes in turn: which supplier bills are unpaid, when they're due, or what the business spends each month. Nor, with all that in different places, can anyone answer the question a small business asks every week: how much cash will we have, and when? And even once it's all in one place, a one-off question, such as how much profit we made this month or which deals close in December, means knowing which page shows it, opening it and adding things up by hand. Nobody can just ask.

## What Accountable is

Accountable is a business management system: a sales CRM that will grow into a full Business OS, including ERP. Today it's a complete sales CRM for a small team, shared on the web: a private Salesforce that does the everyday CRM essentials really well. Beyond the CRM, it holds the business's price list and the quotes made from it, each on its deal, which a customer's yes turns into a won deal. It bills customers for won deals: invoices made from the price list, the payments against them, and what's still owed. And it keeps the bills the business receives from suppliers, with what it owes and what it spends. From the money coming in and going out, it shows the business's cash month by month, and what it's likely to be over the next three months. Behind all of it, Accountable keeps double-entry books: every event that moves money posts a journal entry, so the figures can be checked the way an accountant would, and the reports to come, a profit and loss, a balance sheet, a journal and aged balances, have what they need. And a Copilot answers questions about all of it in plain English, from the records, without changing anything. It should feel sharp, modern and professional, and be a pleasure to use.

**Who uses it:** a small sales team, sharing one Accountable every day with their own real data. Each person signs in with their own email and password, everyone works on the same records, and each record shows who added it. They start from the sample data to look around, then clear it and type in their own records. The one other system involved is OpenRouter, which provides the Copilot's model, and which the backend calls only when someone asks the Copilot a question.

**Two ways to run it:** the **shared app** is the team's, on Render, with its data in Postgres on Supabase. The **local copy** runs on one computer with `npm run dev`, with the sample data and made-up teammates to sign in as, and needs neither Supabase nor the internet. It's where the app is built and tried out, and nothing done in it reaches the team's data. [running.md](specs/running.md) has both.

**Ten sections:**

| Section | What it's for |
|---|---|
| Dashboard | The landing page: how sales are going at a glance and what needs doing next, with the cash we have and will have, what we're owed, what we owe and what we spend below |
| Organizations | The companies we do business with, each with its contacts, its deals and a combined timeline |
| Contacts | The people we deal with, including leads and customers, each with a timeline |
| Deals | The potential sales, each with its stage, value, close date and timeline |
| Pipeline | The deals as cards on a board, one column per stage, moved by dragging |
| Products | The price list: what the business sells, and at what price |
| Quotes | The prices offered to customers, each quote on its deal, with its status and a PDF to send |
| Invoices | What customers have been billed for won deals, what they've paid and what they still owe |
| Paid invoices | Only the invoices that are fully paid, with when each was paid and how many days the customer took, and what they came to |
| Bills | The bills the business receives from suppliers: what's unpaid, what's overdue and what's been paid |

Around them, a search box in the top bar finds any organization, contact, deal or active product, and a menu under your initials holds the theme, the Accounting pages, Company settings and Sign out. The four Accounting pages, Profit and loss, Balance sheet, Journal and Aged balances, say for now that their reports are coming soon ([books.md](specs/books.md#the-accounting-pages)). A round button in the bottom-right corner of every screen opens the Copilot: a chat where a teammate asks about the records, such as this month's profit or which invoices are overdue, and gets an answer from them. The Copilot only looks things up, through Accountable's own API as the signed-in teammate, and its model comes from OpenRouter. Below the dashboard's own part, a Money section shows the cash flow first: the money in and out in each of the last 12 months and the cash balance at each month's end, carried on as a forecast for the next three from the open invoices and unpaid bills, with the likely deals on top if wanted. Under it, it puts what customers owe us beside what the business owes its suppliers. One side shows what customers owe, how late it is, and the payments received each month. The other shows what the business owes, what's overdue, the bills due in the next 30 days, and spending by category.

**Ten kinds of record:**

- **Organization:** a company we do business with. It has many contacts and many deals.
- **Contact:** a person we deal with, at an organization, with a status of lead, qualified or customer.
- **Deal:** a potential sale, with an organization and a main contact, moving through six stages.
- **Activity:** a note, call or email that happened, or needs to happen, with a contact or a deal, with an optional follow-up date.
- **Product:** something the business sells, with a unique name, a description and a unit price in dollars and cents. It's archived rather than deleted once it's no longer sold.
- **Quote:** the prices offered on a deal, as lines from the price list with a quantity and a price each, added up with the tax. It's a draft until it's sent, then accepted or declined, and it's never deleted.
- **Invoice:** a bill for a won deal, made of lines from the price list, with tax from the company settings. It starts as a draft, gets its number when it's issued and never changes after, and can be voided but not deleted once issued.
- **Payment:** money received against an issued invoice, in full or in part, with a date, an amount, a method and an optional reference.
- **Bill:** a bill the business has received from a supplier, which is an organization. It has the supplier's own bill number, a bill date and a due date, an amount before tax, the tax, a category and notes, and is unpaid or paid. An unpaid bill is overdue once its due date has passed.
- **Journal entry:** a record in the books of one event that moved money, with its debits and credits. The app posts it in the same save as the event, and it's never changed or deleted ([books.md](specs/books.md#the-books)).

**One set of company settings:** the business's own details for its quotes and invoices, shared by the whole team: its name, address, email and phone, a tax label and rate, the payment terms, the prefixes for quote and invoice numbers, and how quotes and invoices look, with one of three designs, an accent color and a logo. Quotes and invoices share the counter that numbers them and the sums for their totals ([B15 to B17](specs/settings.md#for-quotes-and-invoices)). Quotes use the settings for their numbers, their tax and the company's details on their PDFs, and keep the details and the tax as they were when each was sent. An invoice keeps them as they were when it was issued. Quotes and invoices both take their look from the settings as they are when the page shows them or the PDF is made, and share the code that saves their lines, adds them up and lays out their pages. Bills don't use the settings: a bill's tax is the supplier's, and its due date is 30 days after its bill date. The settings also hold the opening balance, the cash the business had at the start of a chosen day, which the dashboard's cash flow and the books count from, and the cash flow takes the payment terms for when the likely deals would be paid ([B23](specs/settings.md#cash), [Y13](specs/cash-flow.md#likely-deals)).

**How changes are built:** a change starts as an intent and goes through the same stages every time: Plan, Design, Build, Test and Deploy. A person can take it through them with a coding agent on their own computer, or label a GitHub issue `factory` for the software factory to take it through them on GitHub's computers, up to a pull request for a person to merge. The factory sends the work back to Build when Test fails, at most three times, and records each stage's tokens in the change's folder. `npm run factory:dashboard` shows them for every ticket, with how often each went back ([factory.md](specs/factory.md#the-software-factory)).

**Not in Accountable yet:**

- Roles and permissions: everyone who can sign in can do everything
- A sign-up page, a password reset, changing a password in the app, or signing in with Google or a magic link. People are added, and their passwords set, in Supabase's dashboard.
- Moving the records in a local copy to the shared app
- Seeing teammates' changes as they happen. They show when the window is used again or the page is refreshed.
- A warning when two people edit the same record, or the company settings, at once. The last save wins.
- A history of every change. Each record keeps who added it and who last changed it, and the company settings keep who last changed them, nothing in between.
- A layout for phones
- Credit notes or refunds. A mistake on an issued invoice is put right by voiding it, which needs its payments deleted first.
- Emailing quotes or invoices, a page where a customer accepts a quote online, payment reminders, online payment or recurring invoices. A quote or an invoice reaches the customer as a downloaded PDF.
- Turning a quote into an invoice
- A customer's address, or notes, on a quote
- Bank details or other payment instructions on invoices
- Quotes, invoices or bills in the top bar's search. Each section's table has a search of its own.
- Emoji, or scripts such as Chinese or Arabic, on invoices. The invoice's fonts can't draw them, so a draft that has them isn't saved.
- Editing a payment. One entered by mistake is deleted and recorded again.
- Purchase orders, receipts, or approving bills before they're paid
- Paying part of a bill, or recurring bills
- Attaching a scan of a bill
- The accounting reports. The Accounting pages exist, and say their reports are coming soon.
- Entering journal entries by hand, or changing the chart of accounts, which is fixed
- Closing a year, tax returns, paying tax over, or claiming the tax on bills back. A bill's tax counts as part of its expense.
- Personal settings. The theme belongs to the browser (L2), and the company settings to the team.
- A Copilot that changes records. It only looks things up, and says which page can make a change.
- A history of Copilot conversations, answers with charts or tables, voice, attachments, or answers in languages other than English
- A profit and loss report on a page. A month's profit is worked out for the Copilot alone (Y23).
- Email, calendar or phone integrations
- Currencies other than US dollars, or more than one tax rate on what the business sells. A bill's tax is entered as the supplier charged it.
- Products on deals. Quotes and invoices have them, as lines.
- Stock levels, product categories, units of measure or variants
- Price lists for particular customers, or discounts
- Reports beyond the dashboard, the Accounting ones included
- Bank feeds, reconciling with a bank statement, or more than one bank account. The cash flow and the books count from one opening balance, entered by hand.
- Cash flow scenarios, such as what happens if a big customer pays late
- Forecasting bills that haven't arrived yet, such as next month's rent. The cash flow's forecast has only the bills already entered, so its later months show little money going out.
- Tags or custom fields
- Changing the pipeline stages
- Importing, exporting or backing up data
- Undo, apart from restoring an archived product, and the Undo that marks a bill paid again just after it was marked unpaid

## Terms

| Term | Meaning |
|---|---|
| Shared app | The team's Accountable, on Render, with its data in Supabase. `npm start` runs it on this computer. |
| Local copy | Accountable on one computer from `npm run dev`, with its own SQLite file and made-up teammates |
| Teammate | Someone who can sign in to the shared app, added in Supabase's dashboard. In the local copy, one of the four made-up teammates. |
| Name | A teammate's display name in Supabase, or their email if they have none |
| Initials | From the name, such as AR for Alex Rivera, or the email's first letter if there's no display name |
| Added by, last changed by | The teammate who added a record, and the one whose save last changed it |
| Theme | Light, Dark or System, chosen in the menu. System follows the device's setting. |
| Mode | What's on screen, light or dark, set by the theme |
| Today | The date in the team's time zone. The backend takes it from `TZ`, which `render.yaml` sets, or from the computer's own zone without it. The browser takes it from the device, which for the team is the same zone. |
| Open deal | Stage is New, Qualified, Proposal or Negotiation |
| Closed deal | Stage is Won or Lost |
| Late deal | An open deal whose close date is before today. A deal due today isn't late. |
| Usual probability | The probability of close a deal takes when it moves to a stage, from the table below |
| Expected revenue | Value times probability, rounded to the nearest dollar for each deal, then added up. Halves round up, on both the backend and the frontend, using whole-number arithmetic. Open deals only. |
| Month won | The calendar month of a Won deal's close date |
| Lead | A contact with the Lead status. There's no separate list of leads. |
| Overdue follow-up | Not done, with a follow-up date before today |
| Upcoming follow-up | Not done, with a follow-up date of today or later |
| Blank link | A deal's organization or main contact, or a contact's organization, cleared by a delete. Shown as "None". |
| Unit price | A product's price for one, in US dollars and cents, kept as a whole number of cents |
| Active product | A product that isn't archived. Every product starts out active. |
| Archived product | A product taken off the price list. It's hidden from the Products table unless Show archived is ticked, and from the top bar's search, and Restore makes it active again. |
| Company settings | The one set of company details the whole team shares, on the Company settings page. Not to be confused with the three settings in `.env` and Render that decide which copy runs (C8). |
| Tax rate | The sales tax as a percentage, from 0 to 100 with up to three decimal places, such as 8.875% |
| Payment terms | How many days customers have to pay, from 0 to 365 |
| Number prefix | The start of a quote's or an invoice's number, such as QT- or INV- |
| Held record | A deal or an organization that a record in another area points at, such as a quote or an invoice on the deal, or a bill from the organization. It can't be deleted (D4). A quote holds its deal, every invoice its deal and an issued one the organization it was issued to, and a bill its supplier. |
| Quote number | The quote prefix, then the next in the quotes' own count, such as QT-0004, taken when the quote is first saved (B15, Q9) |
| Line | One product on a quote or an invoice, with the name it had when added, a description, a quantity and a unit price. Its amount is the quantity times the unit price. |
| Quote's value | The subtotal of its lines, before tax, as a deal's value is before tax (Q16) |
| Quote status | Draft, Sent, Accepted or Declined, saved on the quote (Q6) |
| Expired quote | A sent quote whose valid-until date is before today. It shows as Expired, and is still a sent quote underneath (Q7). |
| Valid-until date | The last day a quote holds: 30 days after the quote's date, the day it was first saved, unless it's changed while a draft |
| Prepared for | Who a quote is for: the deal's organization and main contact, followed while it's a draft and fixed once it's sent or declined (Q18) |
| Draft | An invoice not yet issued, or a quote not yet sent. A draft invoice has no number, follows the company settings, and can be changed or deleted. A draft quote has its number, and can be changed but never deleted |
| Issued invoice | An invoice that has its number, issue date and due date. It never changes, apart from the payments against it and being voided |
| Void invoice | An issued invoice that was voided to put right a mistake. It keeps its number, is marked VOID, and nothing is owed on it |
| Bill to | Who an invoice is for, as typed on the draft, filled in to start with from the deal's organization and main contact |
| Issue date, due date | The day an invoice was issued, and that day plus the payment terms as they were then |
| Balance, owed | An issued invoice's total less its payments. Nothing is owed on a draft or a void invoice |
| Paid invoice | An issued invoice with nothing owed. The Paid invoices section and the Invoices table's Paid filter list the same ones ([V33](specs/invoices.md#paid-invoices)) |
| Paid on | The date of the payment that cleared a paid invoice: the latest date among its payments |
| Days to pay | The whole days from a paid invoice's issue date to its Paid on date. Not to be confused with days paid late, which counts from the due date |
| Part paid | An issued invoice with some but not all of it paid, not yet past its due date |
| Overdue invoice | An issued invoice with money owed after its due date. One due today isn't overdue. Not to be confused with an overdue follow-up |
| Days late | How many days an overdue invoice is past its due date |
| Shows as | Which of Draft, Issued, Part paid, Overdue, Paid and Void an invoice's chip and mark say ([V3](specs/invoices.md#invoices)) |
| Design | One of the three ways an invoice can look, Classic, Banner or Ledger, chosen in Company settings |
| Accent color | The color a design picks things out in, chosen in Company settings, at least 4.5:1 against white |
| Bill | A bill the business has received from a supplier, for money it owes |
| Supplier | The organization a bill is from. Any organization can be one, and a customer can be a supplier too. |
| Bill number | The supplier's own number for its bill, unique among that supplier's bills, ignoring case |
| Bill total | A bill's amount before tax plus its tax, in dollars and cents, worked out by the backend |
| Unpaid bill | A bill not yet marked paid, overdue or not |
| Overdue bill | An unpaid bill whose due date is before today. A bill due today isn't overdue. |
| Paid bill | A bill marked paid, with the date it was paid |
| What we owe | The total of every unpaid bill, tax included |
| Bill category | One of Software, Contractors, Travel, Office, Marketing and Other, set on each bill |
| Spending | The bills' totals, tax included, by the month of their bill date, paid or not |
| Cash flow | The chart at the top of the dashboard's Money section: money in and money out for each of the last 12 months, the cash balance at each month's end, and a forecast for the next 3 months ([cash-flow.md](specs/cash-flow.md#cash-flow)) |
| Money in | The payments received against invoices, by the date they were paid |
| Money out | The bills marked paid, at their totals, tax included, by the date they were paid |
| Opening balance | The cash the business had at the start of a chosen day, entered in Company settings. The cash flow counts from it |
| Cash balance | The opening balance, plus the money in, less the money out, since its date. Not to be confused with an invoice's balance, which is what's still owed on it |
| Cash today | The cash balance now: the opening balance, plus the money in, less the money out, from its date up to and including today |
| Forecast | The money expected in and out from tomorrow to the end of the third month after this one, and the cash balance it would give: the open invoices and the unpaid bills, never the deals |
| Open invoice | An issued invoice, not void, with money owed on it, overdue or not |
| Expected date | When the forecast expects an open invoice, an unpaid bill or a likely deal to be paid, never before tomorrow |
| Days paid late | For a fully paid invoice, the days from its due date to its last payment. Paying on time or early counts as 0. Not to be confused with an overdue invoice's days late |
| Factory step | One run of one of the factory's stages for a ticket. A Build after a failed Test is a step of its own (Z15) |
| Hop | The factory moving from one step to the next. A ticket's hops are its steps less one (Z21) |
| Cycle | A hop back to an earlier stage: Test → Build after a failed Test, or Review → Review fixes (Z21) |
| Copilot | The chat in the bottom-right corner that answers questions about the records, reading them through the API as the signed-in teammate, and never changing anything ([copilot.md](specs/copilot.md#copilot)) |
| Tool | One of the Copilot's ways to look something up, each reading one `GET` route of the API |
| Invoiced | For a month, the subtotals before tax of the issued invoices dated in it, not void, paid or not (Y23) |
| Profit | For a month, what was invoiced less the bills dated in it, both before tax, paid or not (Y23). Not to be confused with the cash flow's money in less money out, which go by when money moved |
| Chart of accounts | The fixed list of twelve accounts the books use: Cash, Receivable, Payable, Tax payable, Owner's equity, Revenue and one expense account for each bill category ([J2](specs/books.md#the-books)) |
| Account | One line of the chart of accounts. Its normal side, debit or credit, is the side its balance grows on |
| Journal entry | One event's debits and credits, with a date, a kind, the record it came from and who made the change. Never changed or deleted (J4) |
| Debit, credit | The two sides of a line in an entry. Every entry's debits equal its credits |
| Reversal | An entry that cancels an earlier one, with the same lines on the opposite sides and the same date, made when something is voided, deleted, changed or undone (J4) |
| Account balance | An account's debits and credits from every entry up to and including a date, on its normal side (J21). Not to be confused with an invoice's balance or the cash balance |
| The books | Every journal entry, taken together. They balance when all debits equal all credits |
| Receivable, Payable | The accounts for what customers owe the business and what it owes its suppliers. They equal what the invoices and the bills say (J19) |
| Likely deals | The open deals' expected revenue, each expected on its close date plus the payment terms, shown as a band on top of the forecast when the switch is on, and never part of the forecast itself |

| Stage | Usual probability |
|---|---|
| New | 5% |
| Qualified | 20% |
| Proposal | 40% |
| Negotiation | 70% |
| Won | 100% |
| Lost | 0% |

## Quality

- **Q1.** At 1,000 contacts, 500 deals, 5,000 activities, 500 products, 1,000 quotes with 5,000 lines between them, 1,000 invoices with 3,000 lines and 1,500 payments, and 1,000 bills, in the local copy: the dashboard's data, and each part of the Money section's, the cash flow and a month's list included, arrive in under 200ms, and so do the books' balances, month-by-month totals and a page of entries (J24), with the 1,000 invoices, 1,500 payments and 1,000 bills posted, a table opens in under a second, an invoice's PDF downloads in under a second, a table's search keystroke updates within 100ms, the top bar's search shows its results within 300ms of the last keystroke, and dragging a card stays smooth, meaning no task longer than about 250ms, which leaves room for cards to slide apart during a drag. A quote with 100 lines updates its preview within 100ms of a keystroke, and its PDF downloads in under a second. The shared app on Render's free plan is slower, and isn't held to these figures ([deploy.md](specs/deploy.md#free-plan-limits)). A month's profit arrives in under 200ms too (Y26). A Copilot answer waits on OpenRouter's model, which these figures can't hold, so only its own part is: each tool's reply trimmed and on its way to the model within 200ms of its route answering ([copilot.md](specs/copilot.md#how-it-works)).
- **Q2.** No errors in the browser's console, on any screen, at any time.
- **Q3.** All controls can be reached by keyboard, with a visible focus ring. Animations respect the system's reduced motion setting.
- **Q4.** Chrome is the one supported and tested browser. Safari and Firefox may work, but nobody has checked.

## Area files

Each area of the product has a file in `docs/specs/` with its requirements and, where it has one, its screen. The files under Across every area describe how the whole product looks and is built. Requirement ids, such as T5 or P4, are unique across the files. Q1 to Q4 are the quality rules above, and the quotes' requirements carry on from Q5.

**Product areas**

| File | What it covers | Requirements |
|---|---|---|
| [shell.md](specs/shell.md) | The top bar, addresses, missing pages, the connection message, failed reads, the menu, the theme, and the shell's screen | N1 to N7, L1 to L5 |
| [sign-in.md](specs/sign-in.md) | Signing in and out, names and initials, who added and changed each record, the local copy's made-up teammates, and the sign-in screen | U1 to U16 |
| [search.md](specs/search.md) | The top bar's search, and its screen | K1 to K8 |
| [records.md](specs/records.md) | Organizations, contacts and deals: the tables, adding and editing, deleting, held records, the record pages and the panels other areas add to them, and their screens | T1 to T10, F1 to F12, D1 to D4, R1 to R7 |
| [deals.md](specs/deals.md) | Stage changes, the pipeline board and its screen | S1 to S9, P1 to P11 |
| [activities.md](specs/activities.md) | Activities, follow-ups and timelines | A1 to A7 |
| [products.md](specs/products.md) | The price list: unit prices in dollars and cents, unique names, archiving and restoring, the product page, and their screens | G1 to G12 |
| [quotes.md](specs/quotes.md) | Quotes: statuses, lines, amounts and tax, Prepared for, sending, accepting and declining, copying, the PDF, the Quotes section, the panels on deals and organizations, and their screens, with a quote's own words in the invoice designs | Q5 to Q37 |
| [invoices.md](specs/invoices.md) | Invoices and payments: drafts, issuing, voiding, payments, the invoice page, the panels on deals and organizations, the Invoices table, the PDF, the three designs quotes share, the Paid invoices section, invoices' side of the dashboard's Money section, and their screens | V1 to V39 |
| [bills.md](specs/bills.md) | Bills from suppliers: amounts in cents, unique bill numbers, due dates, categories, paid, unpaid and overdue, the table, the form, the bill page, an organization's bills, bills' side of the dashboard's Money section, and their screens | E1 to E24 |
| [cash-flow.md](specs/cash-flow.md) | The cash flow: money in and out by month, the cash balance from the opening balance, the forecast from open invoices and unpaid bills, likely deals, the cash flow's row at the top of the dashboard's Money section and its month dialog, and a month's profit, for the Copilot | Y1 to Y26 |
| [books.md](specs/books.md) | The double-entry books: the fixed chart of accounts, what posts for each event, reversals, the four checks, what the books give the reports to come, and the Accounting pages | J1 to J27 |
| [dashboard.md](specs/dashboard.md) | The dashboard's figures, charts and lists, the sections other areas add below them, and its screen | H1 to H10 |
| [running.md](specs/running.md) | The local copy and the shared app, sample data, keeping data, and the commands and first run | M1 to M7, C1 to C11 |
| [settings.md](specs/settings.md) | The company settings: the page, each field's rules, how quotes and invoices look, the opening balance, saving, who last changed them, the sample company and the defaults, the numbers and sums quotes and invoices share, and the page's screen | B1 to B24 |
| [copilot.md](specs/copilot.md) | The Copilot: the button and panel, what it answers and how, read-only tools and untrusted text in the records, the model from OpenRouter, what it says when it can't answer, and its screen | X1 to X22 |
| [deploy.md](specs/deploy.md) | The shared app on Render: `render.yaml`, building, starting, settings and the free plans' limits | W1 to W10 |
| [factory.md](specs/factory.md) | The software factory: its stages, Test's return to Build, what it records for each step, and the dashboard of tokens, hops and cycles | Z1 to Z30 |

**Across every area**

| File | What it covers |
|---|---|
| [visual-design.md](specs/visual-design.md) | Color tokens and contrast, stage and chart colors, type, shapes, charts, motion, words, and the design reference |
| [architecture.md](specs/architecture.md) | How the parts connect in each copy, every file and folder, the layout rules and the libraries |
| [backend.md](specs/backend.md) | The data model, including users and who added each record, the backend rules and the API |
| [frontend.md](specs/frontend.md) | Server data, signing in, today's date, instant updates, board figures, dragging, dialogs inside dialogs, search, bills and the theme |
| [security.md](specs/security.md) | Signing in and the token check, keys and settings, row-level security, and which addresses can reach the app |
| [testing.md](specs/testing.md) | The type checks, tests, code checks, hooks, subagents and CI, and which tests cover which requirements |
