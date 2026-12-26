# Real sites against labels made by an AI session

First run: the checks were final before any of these sites was read.

Labels: made in a browser by an AI session, not by a person. Totals only; no business is named here.

0 more sites were left out because their addresses were uncertain. 21 sites counted: 20 audited, 1 could not be audited, 0 failed. 16 labelled flaws: 16 have a check, 0 do not. Of those with a check, 9 caught, 5 missed, 2 on sites that could not be audited.

11 sites were labelled as having no visible flaw. On them the visible flaw checks fired 0 times, 0 of them wrong on a second look, also by an AI session.

| Check | Labelled | Caught | Missed | Could not audit | Fired without a label | Right on a second look | Wrong | Not looked at |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `broken.coming_soon` | 1 | 0 | 1 | 0 | 0 | 0 | 0 | 0 |
| `broken.wrong_redirect` | 1 | 1 | 0 | 0 | 1 | 0 | 1 | 0 |
| `find.builder_title` | 3 | 2 | 1 | 0 | 0 | 0 | 0 | 0 |
| `phones.no_viewport` | 2 | 1 | 1 | 0 | 0 | 0 | 0 | 0 |
| `reach.no_phone` | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| `reach.phone_link_mismatch` | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| `reach.phone_not_tappable` | 4 | 2 | 1 | 1 | 0 | 0 | 0 | 0 |
| `reach.two_phones` | 1 | 0 | 1 | 0 | 0 | 0 | 0 | 0 |
| `trust.old_copyright` | 2 | 1 | 0 | 1 | 0 | 0 | 0 | 0 |

## Labelled flaws that were not caught

| Flaw | Second look at the page | Why it was not caught |
| --- | --- | --- |
| two numbers, no word on which | seen | the two numbers sit side by side in one contact block, which the check reads as offered on purpose |
| phone not tappable | seen | the site answered the audit with HTTP 403, though it opened in the labelling browser, so nothing was judged |
| old copyright year | seen | the site answered the audit with HTTP 403, though it opened in the labelling browser, so nothing was judged |
| phone not tappable | seen | the home footer number is plain text, but the about page has a call link, and the check only fires when no page checked has one |
| not set up for phones | seen | a wrong forward alarm stopped the audit: the builder's address forwards to the same site on the builder's other domain |
| builder default title | seen | a wrong forward alarm stopped the audit: the builder's address forwards to the same site on the builder's other domain |
| no site yet | seen | the host's "almost here, upload your website" wording is not among the coming soon or host default wordings |

## Wrong findings outside the labels

Only the findings that looked doubtful were checked, not all of them.

| Check | Sites | Of them without a visible flaw | Why it was wrong |
| --- | ---: | ---: | --- |
| `broken.wrong_redirect` | 1 | 0 | the builder's address forwards to the same site under the builder's other domain, so the visitor sees the business's own site |

## Labelled flaws with no check

| Flaw | Sites |
| --- | ---: |
