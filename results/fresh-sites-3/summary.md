# Real sites against labels made by an AI session

First run: the checks were final before any of these sites was read.

Labels: made in a browser by an AI session, not by a person. Totals only; no business is named here.

0 more sites were left out because their addresses were uncertain. 21 sites counted: 18 audited, 3 could not be audited, 0 failed. 17 labelled flaws: 14 have a check, 3 do not. Of those with a check, 8 caught, 3 missed, 3 on sites that could not be audited.

9 sites were labelled as having no visible flaw. On them the visible flaw checks fired 1 times, 1 of them wrong on a second look, also by an AI session.

| Check | Labelled | Caught | Missed | Could not audit | Fired without a label | Right on a second look | Wrong | Not looked at |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `broken.coming_soon` | 1 | 0 | 0 | 1 | 0 | 0 | 0 | 0 |
| `broken.menu_links_home` | 0 | 0 | 0 | 0 | 1 | 0 | 1 | 0 |
| `broken.parked` | 1 | 0 | 1 | 0 | 0 | 0 | 0 | 0 |
| `broken.placeholder_text` | 0 | 0 | 0 | 0 | 1 | 0 | 1 | 0 |
| `broken.wrong_redirect` | 0 | 0 | 0 | 0 | 1 | 0 | 1 | 0 |
| `find.builder_title` | 3 | 2 | 1 | 0 | 0 | 0 | 0 | 0 |
| `find.missing_title` | 0 | 0 | 0 | 0 | 1 | 1 | 0 | 0 |
| `find.thin_content` | 1 | 0 | 0 | 1 | 0 | 0 | 0 | 0 |
| `phones.no_viewport` | 2 | 1 | 0 | 1 | 0 | 0 | 0 | 0 |
| `phones.sideways_scroll` | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| `reach.no_phone` | 1 | 0 | 1 | 0 | 0 | 0 | 0 | 0 |
| `reach.phone_not_tappable` | 2 | 2 | 0 | 0 | 0 | 0 | 0 | 0 |
| `reach.two_phones` | 0 | 0 | 0 | 0 | 1 | 0 | 1 | 0 |
| `trust.old_copyright` | 2 | 2 | 0 | 0 | 0 | 0 | 0 | 0 |

## Labelled flaws that were not caught

| Flaw | Second look at the page | Why it was not caught |
| --- | --- | --- |
| not set up for phones | seen | the site refused the audit (HTTP 466), so nothing was judged |
| default page title | seen | the title check only fires when the whole title is 'Home'; here 'HOME' is followed by the site address |
| no phone number | gone | the label was wrong: the home page footer shows a phone number written without a space after the area code, which the labelling helper did not read as a number; the tool reported it as a number that cannot be tapped, which is right |
| coming soon page instead of a site | seen | the 'We'll Be Back Soon' notice has 17 words, so the audit called the page too empty to judge instead of naming it |
| domain for sale or expired | seen | the parking page draws its notice ('This domain has expired') by script after the audit read it; the audit saw 13 words and the domain name |
| blank page | seen | the audit called the blank page too empty to judge: right that it is empty, but it gives no finding |

## Wrong findings outside the labels

Only the findings that looked doubtful were checked, not all of them.

| Check | Sites | Of them without a visible flaw | Why it was wrong |
| --- | ---: | ---: | --- |
| `reach.two_phones` | 1 | 0 | the second number is a nearby motel's, on a page of tips for travellers, and the page names the motel next to it |
| `broken.menu_links_home` | 1 | 0 | the menu items are builder scroll links (data-anchor) that move down the same page; the scroll fix covered single buttons, not the menu check |
| `broken.wrong_redirect` | 1 | 0 | the .net address forwards to the same business at the same name with .com |
| `broken.placeholder_text` | 1 | 1 | a row of slideshow dots on an inner page, read as a dotted placeholder line |

## Labelled flaws with no check

| Flaw | Sites |
| --- | ---: |
| builder ad | 2 |
| address belongs to another business | 1 |
