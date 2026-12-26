# Third fair test

A third fair test on 21 small business sites the tool had not seen: auto shops, painters, plumbers, landscapers, cleaners and a kennel in Orange, Ulster, Dutchess, Putnam and Greene towns that no earlier test or batch 7 used. 12 have a flaw, 9 have none. This time more of the flaws are subtle ones a visitor may not notice at a glance (8 of the 12 sites): a page not set up for phones, a number that cannot be tapped, a page wider than the phone, a default title, an old copyright year, a builder badge.

- Runs on commit 4f0e9f0, which stopped dead button alarms on open tabs and on the business name link, and added parking and auction wordings. The code was frozen before any site was picked, and no check changed until these totals were written.
- Both earlier fair test results stay on record: 5 of 8 (results/fresh-sites) and 8 of 10 (results/fresh-sites-2).
- Labels made in a browser by an AI session, not by a person, and frozen (sha256 kept in the private data folder) before any audit ran.
- Each site audited once with the crawl limits as built. No one was contacted.
- Second look at every miss and every visible finding the labels did not expect, also by an AI session.
- Site list, labels and per site results stay in the git ignored data/fresh-sites-3.

Totals are in summary.md and summary.json.

## Reading the totals

- 8 of 14 labelled flaws with a check were caught. One of the 14 was a labelling mistake (a phone number the labels missed), so it is 8 of 13 real flaws. 3 of the 13 were on sites that could not be audited, which leaves 8 of the 10 the audit could judge.
- Three sites could not be audited: one refused the audit, and two were judged too empty to judge. One of those is an agency's "We'll Be Back Soon" notice, which a visitor would call a flaw.
- On the 9 clean sites, one visible finding fired, and it was wrong (slideshow dots read as a placeholder line).
- Three more wrong findings on flawed sites: a menu of scroll links called dead, a .net address that forwards to the same name at .com called a wrong forward, and a motel's number on a page of tips for travellers called a second business number.
