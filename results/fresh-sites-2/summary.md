# Real sites against labels made by an AI session

First run: the checks were final before any of these sites was read.

Labels: made in a browser by an AI session, not by a person. Totals only; no business is named here.

0 more sites were left out because their addresses were uncertain. 20 sites counted: 19 audited, 1 could not be audited, 0 failed. 12 labelled flaws: 10 have a check, 2 do not. Of those with a check, 8 caught, 2 missed, 0 on sites that could not be audited.

8 sites were labelled as having no visible flaw. On them the visible flaw checks fired 3 times, 2 of them wrong on a second look, also by an AI session.

| Check | Labelled | Caught | Missed | Could not audit | Fired without a label | Right on a second look | Wrong | Not looked at |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `broken.dead_button` | 0 | 0 | 0 | 0 | 2 | 0 | 2 | 0 |
| `broken.parked` | 5 | 3 | 2 | 0 | 0 | 0 | 0 | 0 |
| `broken.site_down` | 4 | 4 | 0 | 0 | 0 | 0 | 0 | 0 |
| `broken.wrong_redirect` | 0 | 0 | 0 | 0 | 1 | 1 | 0 | 0 |
| `find.builder_title` | 0 | 0 | 0 | 0 | 2 | 2 | 0 | 0 |
| `find.missing_title` | 0 | 0 | 0 | 0 | 1 | 1 | 0 | 0 |
| `find.thin_content` | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 |

## Labelled flaws that were not caught

| Flaw | Second look at the page | Why it was not caught |
| --- | --- | --- |
| domain for sale or expired | seen | the parking notice says 'Parked domain, buy it here', wording the parked check does not know |
| domain for sale or expired | seen | the GoDaddy page says the domain 'is available on GoDaddy Auctions', wording the parked check does not know |

## Wrong findings outside the labels

Only the findings that looked doubtful were checked, not all of them.

| Check | Sites | Of them without a visible flaw | Why it was wrong |
| --- | ---: | ---: | --- |
| `broken.dead_button` | 1 | 1 | a tab strip on an inner page: the first tab is already open, so pressing it changes nothing |
| `broken.dead_button` | 1 | 1 | the business name as the logo link (href #!) on the home page; the logo class is inside the link, not around it |

## Labelled flaws with no check

| Flaw | Sites |
| --- | ---: |
| address belongs to another business | 1 |
| free builder address with builder ad | 1 |
