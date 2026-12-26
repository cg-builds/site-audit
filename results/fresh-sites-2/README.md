# Second fair test

A second fair test on 20 small business sites the tool had not seen: auto shops, cleaners, plumbers, builders and landscapers in Putnam, Columbia, Greene and northern Dutchess towns. None is from batch 7, the earlier lead lists or either earlier test. 12 have a visible flaw, 8 have none.

- Runs on commit 05bedc3, which fixed the false alarms and misses found in the first fair test (results/fresh-sites). The code was frozen before any site was picked, and no check changed until these totals were written.
- The first fair test's result stays the one on record: 5 of 8 labelled flaws caught. This test only shows how the fixed code does on new sites.
- Labels made in a browser by an AI session, not by a person, and frozen (sha256 kept in the private data folder) before any audit ran.
- Each site audited once with the crawl limits as built. No one was contacted.
- Second look at every miss and every visible finding the labels did not expect, also by an AI session.
- Site list, labels and per site results stay in the git ignored data/fresh-sites-2.

Totals are in summary.md and summary.json.

## What the second look found

- Two visible findings on sites labelled clean are right, and the labels missed them: a home page whose title is only "Home". The same title on a flawed site was also right.
- A forward to another company's site was reported as a wrong forward. That is the flaw the labels gave no check for ("address belongs to another business"), so the tool caught it, but it counts here as a finding outside the labels.
- Two dead button findings are wrong: a tab strip whose first tab is already open, and a logo link with the business name.
- Two parked pages were missed because of their wording ("Parked domain, buy it here" and "available on GoDaddy Auctions").
- One site labelled clean turned the audit away (HTTP 403), so it has no findings.
