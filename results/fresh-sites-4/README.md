# Fourth fair test

A fourth fair test on 21 small business sites the tool had not seen: auto shops, electricians, plumbers, landscapers, builders, a roofer, a nursery and a well service in Ulster, Orange, Dutchess, Columbia and Greene towns that no earlier test or batch 7 used. 10 have a flaw, 11 have none. Most of the flaws are subtle ones a visitor may not notice at a glance (8 of the 10 sites): a number that cannot be tapped, a call button that dials another number, a default title, an old copyright year, two numbers with no word on which to call, a page not set up for phones.

- Runs on commit 2995304, which stopped the four wrong alarms from the third test (slideshow dots, a menu of scroll links, a .net that forwards to the same name at .com, another place's number on a page of tips) and added the two misses ("HOME |" plus the site address, a parking notice drawn late by script) and "We'll Be Back Soon" style notices. The code was frozen before any site was picked, and no check changed until these totals were written.
- All earlier fair test results stay on record: 5 of 8 (results/fresh-sites), 8 of 10 (results/fresh-sites-2) and 8 of 13 real flaws (results/fresh-sites-3).
- Labels made in a browser by an AI session, not by a person, and frozen (sha256 kept in the private data folder) before any audit ran. The frozen file left out the `control` field the scorer reads for sites with no flaw; the scorer reads a copy that adds only that field to the 11 sites with no flaws. No flaw or site changed, and the frozen file is kept beside it.
- Each site audited once with the crawl limits as built. No one was contacted.
- Second look at every miss and every visible finding the labels did not expect, also by an AI session.
- Site list, labels and per site results stay in the git ignored data/fresh-sites-4.

Totals are in summary.md and summary.json.

## Reading the totals

- 9 of the 16 labelled flaws were caught. 2 of the 16 were on a site that refused the audit (HTTP 403), which leaves 9 of the 14 the audit could judge.
- On the 11 clean sites, no visible finding fired.
- One wrong finding, on a flawed site: a builder's address that forwards to the same site on the builder's other domain was called a wrong forward. That stopped the audit, so the two flaws on that site (no viewport, a title that is only the address run together) were never judged.
- The other three misses:
  - two numbers side by side with no word on which to call, which the check reads as offered on purpose;
  - a number that is plain text on the home page, while another page has a call link, and the check only fires when no page has one;
  - a host's "almost here, upload your website" page, a wording the notice checks do not know.
