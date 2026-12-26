# Real sites against labels made by an AI session

First run: the checks were final before any of these sites was read.

Labels: made in a browser by an AI session, not by a person. Totals only; no business is named here.

0 more sites were left out because their addresses were uncertain. 20 sites counted: 20 audited, 0 could not be audited, 0 failed. 13 labelled flaws: 8 have a check, 5 do not. Of those with a check, 5 caught, 3 missed, 0 on sites that could not be audited.

8 sites were labelled as having no visible flaw. On them the visible flaw checks fired 1 times, 1 of them wrong on a second look, also by an AI session.

| Check | Labelled | Caught | Missed | Could not audit | Fired without a label | Right on a second look | Wrong | Not looked at |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `broken.dead_button` | 1 | 1 | 0 | 0 | 2 | 0 | 2 | 0 |
| `broken.map_error` | 0 | 0 | 0 | 0 | 1 | 1 | 0 | 0 |
| `broken.menu_links_home` | 0 | 0 | 0 | 0 | 1 | 0 | 1 | 0 |
| `broken.parked` | 2 | 2 | 0 | 0 | 0 | 0 | 0 | 0 |
| `broken.placeholder_text` | 2 | 0 | 2 | 0 | 0 | 0 | 0 | 0 |
| `broken.site_down` | 2 | 2 | 0 | 0 | 0 | 0 | 0 | 0 |
| `find.builder_title` | 1 | 0 | 1 | 0 | 0 | 0 | 0 | 0 |
| `reach.phone_link_mismatch` | 0 | 0 | 0 | 0 | 1 | 0 | 1 | 0 |
| `reach.placeholder_email` | 0 | 0 | 0 | 0 | 1 | 0 | 1 | 0 |

## Labelled flaws that were not caught

| Flaw | Second look at the page | Why it was not caught |
| --- | --- | --- |
| coming soon page instead of a site | seen | a builder 'Launching Soon' page with a signup box; no check knows coming soon wording and it is not a parking page |
| placeholder phone number | seen | 888-888-5555 is not in the placeholder wording and only one number shows next to it, so neither check took it |
| default page title | seen | 'Page Navigation' is the Google Sites default, which is not in the list of builder titles |

## Wrong findings outside the labels

Only the findings that looked doubtful were checked, not all of them.

| Check | Sites | Of them without a visible flaw | Why it was wrong |
| --- | ---: | ---: | --- |
| `phones.no_viewport` | 3 | 2 | Wix sends phones its own layout built at 320 px, which phones scale to the screen; on a phone it reads as a phone page |

## Labelled flaws with no check

| Flaw | Sites |
| --- | ---: |
| free builder address with builder ad | 2 |
| address belongs to another business | 1 |
| misspelled email address | 1 |
| misspelled town name | 1 |
