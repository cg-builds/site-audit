# Real sites against labels made by an AI session

First run: the checks were final before any of these sites was read.

Labels: checked in a browser by an AI session, not by a person. Totals only; no business is named here.

4 more sites were left out because their addresses were uncertain. 22 sites counted: 21 audited, 1 could not be audited, 0 failed. 22 labelled flaws: 16 have a check, 6 do not. Of those with a check, 9 caught, 6 missed, 1 on sites that could not be audited.

6 sites were labelled as having no visible flaw. On them the visible flaw checks fired 0 times, 0 of them wrong on a second look, also by an AI session.

| Check | Labelled | Caught | Missed | Could not audit | Fired without a label | Right on a second look | Wrong | Not looked at |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `broken.dead_button` | 5 | 3 | 2 | 0 | 0 | 0 | 0 | 0 |
| `broken.map_error` | 1 | 0 | 1 | 0 | 0 | 0 | 0 | 0 |
| `broken.parked` | 2 | 0 | 1 | 1 | 0 | 0 | 0 | 0 |
| `broken.placeholder_text` | 2 | 1 | 1 | 0 | 0 | 0 | 0 | 0 |
| `broken.site_down` | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| `find.builder_title` | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| `find.missing_title` | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| `reach.email_link_mismatch` | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| `reach.phone_link_mismatch` | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| `reach.two_phones` | 1 | 0 | 1 | 0 | 0 | 0 | 0 | 0 |

## Labelled flaws that were not caught

| Flaw | Second look at the page | Why it was not caught |
| --- | --- | --- |
| template text | gone | the words are no longer on the page |
| domain for sale or expired | seen | an empty page whose script forwards to a for sale page; the audit does not follow script forwards |
| domain for sale or expired | seen | an expired domain notice in words the check does not know, so the notice page was scored like a normal site |
| one button or menu item goes nowhere | seen | a script listens near the button, so the check held back although the link opens the home page |
| one button or menu item goes nowhere | unclear | the menu item opens a list, so its "#" link may be normal and the label may be wrong |
| two different phone numbers | seen | one page shows both numbers side by side, which the check takes as on purpose |
| map shows an error | seen | the check looks for the wording "didn't load" and this map says "can't load" |

## Wrong findings outside the labels

Only the findings that looked doubtful were checked, not all of them.

| Check | Sites | Of them without a visible flaw | Why it was wrong |
| --- | ---: | ---: | --- |
| `phones.no_viewport` | 5 | 3 | the site sends phones a different page with the right tag, and the crawler does not say it is a phone |
| `phones.no_viewport` | 2 | 1 | the tag sets only the starting zoom, which phone browsers also fit to the screen |

## Labelled flaws with no check

| Flaw | Sites |
| --- | ---: |
| address belongs to another business | 3 |
| doubled word in the title | 1 |
| social icons go to the website builder | 1 |
| text under the wrong heading | 1 |
