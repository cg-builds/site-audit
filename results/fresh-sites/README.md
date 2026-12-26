# Fresh sites test

A fair test on 20 small business sites the tool had not seen: landscapers, auto shops, cleaners and salons in Orange and Sullivan County towns, none from batch 7 or the earlier lead lists. 12 have a visible flaw, 8 have none.

- Code frozen at commit 0f9450a before any site was picked; no check changed until these totals were written.
- Labels made in a browser by an AI session, not by a person, and frozen (sha256 kept in the private data folder) before any audit ran.
- Each site audited once with the crawl limits as built. No one was contacted.
- Second look at every miss and every visible finding the labels did not expect, also by an AI session.
- Site list, labels and per site results stay in the git ignored data/fresh-sites.

Totals are in summary.md and summary.json.

## Phone check on the rerun

In the rerun of the first 22 sites, `phones.no_viewport` still fired on 2 sites. Both are Wix sites with the tag `width=320`. Opened on a phone screen, both show Wix's own phone layout, scaled to fit and easy to read, so both findings are wrong. The same tag made the check fire wrongly on 3 Wix sites in this test. The one site here with no viewport tag at all does show a shrunken desktop page, so that finding is right.
