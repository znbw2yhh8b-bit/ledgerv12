# Ledger

A personal finance app for one person, built for the iPad. Plain static files: HTML, CSS and JavaScript. Nothing to install and no build step.

## Run it
1. Put this folder on any static host (Netlify Drop, GitHub Pages, Cloudflare Pages). It needs an `https://` address.
2. Open the address in Safari, tap **Share > Add to Home Screen**, then always open the app from that icon.
3. Drop a bank CSV on **Update**, or import a backup in **Settings > Your data**.

## How it fits together
```
storage.js  ->  S, the saved data  ->  engine.js  ->  book.js  ->  pages
```
Only `engine.js` calculates money. It takes the saved data, returns results, and never saves, reads the screen or changes the data. Pages show what `book.js` gives them.

| File | What it holds |
|---|---|
| `config.js`, `storage.js` | Where data is kept (this iPad, or Supabase); the only code that touches storage |
| `core.js` | Dates, categories, built-in shop rules, CSV parsing |
| `engine.js` | Balances, months, periods, gaps, loans, usual month, budget, forecast |
| `book.js` | The engine's results for the pages: accounts, one month (`pl`, from the engine), closing, the forecast run (`fcRun`), goals |
| `app-shell.js` | Saved data in memory, saving, navigation, shared charts: the chart card of Over time, Wealth and Forecast is one component |
| `app-month.js`, `app-overtime.js`, `app-wealth.js`, `app-forecast.js`, `app-update.js`, `app-settings.js` | One file a page |
| `app-entry.js` | The + form |
| `app-files.js` | Bank file readers |
| `app-data.js` | Export, import, start |
| `app-events.js` | Clicks and forms |
| `theme.css`, `styles.css` | `theme.css` holds every colour, size and space; `styles.css` uses them |
| `test-engine.js`, `check-theme.js` | `node test-engine.js` (one test a rule, made-up data), `node check-theme.js` |

## Saved data (schemaVersion 2)
Storage keys: `ledger` (everything below but the last two), `file/<id>`, `entry/<id>`, and `safety/*` for the copies taken before an import or the update to version 12. A backup is the same content in one JSON file.

- `accounts`: id, name, type (cash, savings, invested, locked, deposit), currency; and where they apply: main, bank, since, number, categories (what pays into it), limit, return, lockedUntil. No balance is stored.
- `balances`: account, date, amount. Only what you confirmed.
- `files`: account, from, to, opening, closing, and `lines` (id, date, amount, text, details, category), as the bank wrote them.
- `entries`: what you typed. from, to, date, amount, amountIn (between currencies), category, note, oneoff, explainsGap.
- `corrections`: your choice for one bank line, by its id. category, other (account it moved to), amountIn, fee, split, oneoff, notHere.
- `rules`: [keyword, category, Any | In | Out]. Yours come before the built-in ones.
- `loans`: name, category, base, asOf.
- `plan`: income, costs, order, inflation, marginalRate, goals.
- `settings`: monthStart, firstMonth, usualMonths, bonusAbove, budgetCut, smallUnder, parentsLimit, currencyCategory, categories, buckets, away, rates, closed (each closed month with its lines and every balance), lastExport.

## The formula
Balance = balance at the last closed month + transactions since, for every account; the latest balance, typed or from a statement, then takes over. With no closed month yet, an account starts from its first known balance. The type only decides what a difference means: open for cash and deposits, interest to confirm for savings, gain or loss for investments.

For each month: start + left over - lent + gains + interest + unexplained + exchange + one-sided transfers + opening balances = end. `month(key).addsUp` checks it.

## The budget
Free spending is daily life: Everyday and Lifestyle, one-offs aside. A month's budget is a twelfth of the year planned for them in Forecast, growth included, from November to October. Nothing is carried over from one month to the next. A year without a plan uses the median of the last 6 closed months, less the percentage in Settings (10%). Trips, bills, tax, family support and loans stay outside it. `steering(key)` gives what is left, the even pace and where the month is heading; `planMonth` the same by group; `outlook` the month from money in to what is saved.

`planYear()` sets the fiscal year so far, as the FY column of Over time has it, against the whole plan. A group is over when it has used more of its plan than has gone of the year.

## The usual
One definition everywhere: the median of the last 6 complete months at home, without days away, one-offs and the bonus (`usual`). Its counts (`usualCounts`) and Monthly habits are made of the same lines (`usualLines`). Habits compares the last 3 months at home with the ones before, so it says before, not usual.

## Closing a month
A month runs from the 23rd to the 22nd. It closes when its bank files are complete, every line has a category and Reconcile has nothing left. A closed month is locked: it remembers its lines and balances, and a late one from the last 3 days before the current month counts in it, marked with its real month.

## Reconcile
On Update. One formula for every account (`checks` in the engine): the balance at the last closed month + what moved since = expected, against the latest balance, typed or from a statement. An older typed balance no longer matters. With no closed month yet, an account starts from its first known balance. For an investment the difference is a market gain. A month closes when each bank or savings account has a matching balance after its last movement; an account you count by hand does not block it.

## Bank files
Société Générale, Revolut (consolidated statement) and Trade Republic (transaction export) are read as they are. Any other CSV asks which column is which. Copied lines can be pasted instead of a file. The Ledger template holds every account in one file:
```
date,account,amount,description,currency,balance,category,id
```
`account` is the name in Settings. Lines already here are skipped. A closing balance is checked against the file before.

## Switching storage to Supabase

1. Create a Supabase project. Then in **Authentication > Users > Add user**, create yourself with an email and a password.
2. In the SQL editor, run:

```sql
create table public.ledger_kv (
  user_id uuid not null references auth.users(id) on delete cascade,
  key text not null,
  value jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);
alter table public.ledger_kv enable row level security;
create policy "own rows" on public.ledger_kv
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
```

3. In `config.js`, set `url` and `anonKey` from **Project settings > API**. The anon key is meant to be public: row level security keeps the rows yours.
4. Open the app, sign in, then **Settings > Import data** with your latest export. Data is not copied from the iPad automatically.

The app then saves every change to Supabase and reloads changes from other devices each time you come back to it. If two devices edit the same thing at once, the last save wins.

**Another backend:** write an object with `init`, `get`, `set`, `list` and `remove` in `storage.js`, and pick it in the `Store` line at the bottom. No page needs to change.

## Version 13.7
- The list of days away in Settings comes from the engine (`stays`). Neutral names in the examples and the tests.

## Version 13.6
- A day is away for spending abroad: the Trips group, or a category of yours that takes a foreign currency in Settings, whatever group it counts in (`isAbroad` in core.js). Moving such a category to another group no longer turns the days away into days at home.

## Version 13.5
- Top card of Over time, Wealth and Forecast: the graph ends where the list ends (`chBeside`), its tallest bar starts level with the figure, and on Forecast, which has no period buttons, it starts beside the title.
- The list of that card and of Steering is one grid: dots, names, shares, amounts and arrows each keep their column.
- On a phone the period buttons sit beside the title.
- `tv` reads a size of theme.css by its name, in one place.

## Version 13.4
- The arrows of the lists in Filters and Add entry have their size back. `check-theme.js` refuses an arrow without a size.
- On a phone, Filters stays inside its margins and the heading of Update balances no longer covers the first line.

## Version 13.3
- One table for the four sheets of Steering (`popTable`), and one size for the text of every table.
- Six text sizes (12, 13, 15, 17, 28, 48) and three weights.
- Widths, heights, icon sizes and the place of words on graphs come from theme.css. `check-theme.js` refuses a typed size, a typed place on a graph and a screen width that theme.css does not list.

## Version 13.2
- Steering: the budget comes from the plan in Forecast. Left to spend opens by group, Plan used opens the year against the plan, and This month is a graph from money in to what is saved. The four sheets share one design; Bills to come ends with what is paid and the bills of the month.
- One usual for amounts, counts and habits. Daily spending says below usual: left is for the budget only.
- Money in has the same parts on every page: net pay, bonus, other income, straight to savings. In Forecast, net pay no longer holds other income.
- Account types have the same names in Settings as on Wealth. Table rows are 36 high (`--row-h`).
- The fiscal year has one rule (`fyOf` in core.js) and the plan one (`lineAt` in engine.js).
- New in the engine: `planMonth`, `planYear`, `outlook`, `usualLines`.

## Version 13.1
- Month, iPad held sideways: two columns. Day to day sits under the statement, Daily spending under the metrics.
- In the statement, the arrow opens a group in the table; its name shows it in the card on the right, and its days in the chart. Tap a category there for its days only. The choice stays when you change month.
- One figure for both: `spending(key)` gives the daily categories, `spending(key, group)` those of a group, used by the table and by the card. `daysOf` gives the days of a category or a group. The table no longer works anything out itself.
- The card always has room for 5 lines (`--ch-slots`, `--ch-slot` in theme.css); more are set tighter, so its height never changes.
- `convert.js` is gone: a backup from before version 12 can no longer be opened.
- Unused styles, sizes and code deleted.

## Version 13.0
- Month: Daily spending, each category of Everyday and Lifestyle against its usual, with what moved it: how many times, or how much each time. During the month it shows what is left before the usual.
- Over time: Monthly habits, the last 3 months at home against the usual month before; tap one for its lines. Contracts replaces Subscriptions: the price now, the price before, one-offs, new and ended ones.
- A month spent more than half away is left out of the usual, unless fewer than 3 months would remain. The budget is not concerned: it covers daily life, at home or away.
- One finder, `contracts`, serves Contracts, the bills to come and the lowest cash. It replaces `regular`. A mandate number names a contract; without one, the name and the price do. A price counts once two bills in a row agree.
- Every limit of these cards is in `RULE`, at the top of `engine.js`. The small purchase limit (8 €) is also in Settings.
- Import: a direct debit already here without its mandate number takes the full text of the file. Its amount, date and category stay.
- Keep and Cancel are gone.
- New in the engine: `contracts`, `spending`, `habits`, `support`, `isSmall`.

## Version 12.9
- Steering uses the card of Wealth. Bills to come and Lowest cash open in a pop-up. Day to day shows the bars only.
- Wealth is the past, by month; Forecast is the plan, by year. They are never mixed in one card. Current accounts show each day; savings, investments and locked accounts show the balance with what was paid in and taken out under it, in the same columns. "Plan" on an account opens it in Forecast.
- Forecast shows your pace of the last 12 months beside the plan, and both dates on each goal.
- Compare is gone: a chart shows one line, opened into its parts.
- New in the engine: `pace`, `paceTo`, `invested`, `savings`, `overTime`, and for the plan `planOf`, `investedPlan`, `keptOf`. `lowestCash` also gives its accounts. The pages only show them.
- Charts have one kit (`ch…` in `app-shell.js`). Every size, line and fade is in the charts part of `theme.css`, and `check-theme.js` checks the lines and fades of `styles.css`.

## Version 12.8
- Month: Statement and Metrics come before Day to day.
- Transactions: search and one Filters button. The sheet has the period, category, account, kind of line, direction, amount and order; what is on shows above the list. It replaces the three menus and the three boxes.
- Tap a line to edit it. A bank line keeps its amount, date and account; an entry you typed changes entirely or goes; a closed month only reads. It replaces the small buttons on each line.
- Import: a line of a closed month that is not found here is left out and listed, with Reopen. Only the last 3 days of the month closed last still count in the current one. Nothing old moves the current month.
- Import: each file shows its account, and you can change it. An account number the app does not know is a new account, with its name, type, first day and balance. It starts on the first open day; what came before stays out.
- A balance typed before that day's movements counts as the balance of the evening before, so Reconcile no longer shows a difference for it.

## Version 12.7
- Forecast is a page: Result (chart, goals, by year) and Assumptions. It replaces the Assumptions page and the Forecast view of Over time.
- Five tabs, and Settings behind the gear.
- One chart card for Over time, Wealth and Forecast. On Wealth it opens from net worth to a group, then to an account, with what was paid in, the gain, the return so far and planned, and the room left. On Forecast the past months stand before the plan, and the plan is shown as a month on average. Faded means not final: the open month, an estimated balance, the plan.
- Each figure has one place. Wealth is the chart, one table by month (accounts by group, then what changed) and the loan; the list of balances, the returns and the monthly changes were the same figures again. Settings has one card for categories and no balances.
- Cards of second rank are folded, with their figure in sight (`foldCard`): loan, family and tax.
- By year starts with the last full fiscal year and the last 12 months. Assumptions show the last 12 months beside each income, cost and return.
- Wealth shows real months only, account by account. Goals are on Forecast; Family and tax and the subscriptions are on Over time.
- Month: a line that is empty both this month and in a usual one is left out; what needs a look comes first, Day to day has the full width, Left over opens to where it went, and the metrics are the same lines as on Over time. The chart from money in to left over is gone: the statement has the same figures.
- One name for net worth, and one colour for each group of accounts.
- Subscriptions follow the payee, not the label the bank writes: a new label or a new price is the same payment, and two contracts with one company are two. A payment counts from its second charge.
- Steering shows the lowest cash before the next pay: current accounts with a bank file, the bills on their day, the budget left day by day, no transfer.
- Metrics shows the months of cushion: savings accounts over the costs of a usual month.
- `regular`, `bills` and `lowestCash` are in the engine. They replace the finder in `core.js` and the calculations in the Month and Over time pages.
- New in the engine: `position` (an account since it is known), `ends` (balances at the end of a month), `yearOfPlan` and `incomeLines` (a year of the plan in the shape of a real period).

## Version 12.6
- A transfer is named after its other account ("To LDDS"), everywhere. In Transactions you choose the account itself; savings and investment accounts are all in the list.
- Your choice wins over the account number the bank wrote. The line then says what the bank says. Closed months keep what they had.

## Version 12.5
- Reconcile moved from Wealth to Update, between the bank files and closing the month: one row an account, which opens to its lines.
- It starts from the last closed month. Closing a month now saves every balance, and a typed balance only checks: one typed too early or wrong no longer leaves a difference behind.

## Version 12.4
- The new Société Générale export (end of 2026) is read: the account comes from its number, the name from the full description.
- Update has a Paste button. A paste goes through the same reader as a file (`readText`), with or without the title row.
- Before saving, Update shows the new lines, their categories and the balance after. The engine works them out with the new lines in; the page calculates nothing.
- A line is already here when its day, its amount and its shop or person match. Two different payments of the same amount on one day are both kept.
- Transfers and direct debits show the name of the person or company everywhere, so more regular bills are recognised.

## Version 12.3
- Over time, Actuals: Left over opens into where it went, account by account, and Metrics opens and closes.
- The engine works out every month (`figures`) and every group of months (`period`). The table, the chart and the forecast read them; none adds up on its own.
- Over several months, the saving rate, the price of a day at home and the average tickets are total over total in every column. The Average column used to average the months' percentages.

## Version 12.2
- Over time, Actuals: one chart for everything. Tap the title to choose what it shows, a row to open it, a month to read it, and Compare to put up to three lines together. Costs, money in, left over (with and without bonus), saving rate, every category and the habits are all there. The table is the same.

## Version 12.1
Steering is one card: the budget, what is left by day, the last six budgets, and what the month saves. It replaces the bar, "On track for" and the running line of the current month.

## Version 12
- Data is saved in the format above. The first opening updates it, after keeping a copy (**Settings > Your data**). Versions before 12 cannot read it.
- The forecast is one expected path from the engine. Simulated markets, low and high ranges, the stress test, cases and the risk column are gone.
- Update has one list for closing a month. Any past month can be closed from it.
- A new installation starts empty. Accounts, personal rules, limits and the bonus level are data, not code.
- Over time uses the same lines as Month: refunds and other income are under Other, no longer inside Net pay.

