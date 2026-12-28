# Open Alex Monitor (OAM)

A web app, installed from GitHub Pages, that shows new OpenAlex articles matching saved Boolean searches, lets them be tagged, and emails them as an `.enw` file for Nota Bene's Ibidem. Modelled on Bay13. One user, one Android phone. No build step and no libraries.

## Files
- `index.html`: the whole app (styles, storage, OpenAlex, export, screens). `APP_VERSION` is near the top of the script.
  `V.about` is the page behind the information button: keep it true when the app changes, and short enough for one phone screen.
- `sw.js`: offline copy of the app. `VERSION` must match `APP_VERSION` (for example `'v2.2.0'` and `'2.2.0'`). It ignores other sites, so OpenAlex and Google requests are never cached.
- `apps-script/Code.gs`, `apps-script/SETUP.md`: the email script the user runs in his Google account. `SCRIPT_VERSION` there and in `index.html` must match. Raise both only when he must paste new code, and tell him so. Settings links to `SETUP.md` on GitHub (`SETUP_URL`), so keep its name and place.
- `tests/pdfsearch-cases.json`: queries, stems and the answers PDFSearch itself gives, which the find box must match.
- `tests/test.js`: `node tests/test.js [screenshot folder]`. Real Chrome at 412 x 915, made-up replies. Runs the real `Code.gs` with stand-ins for Google's services.

## Rules that are easy to break
- **Public repository.** No email address, key, script address, passphrase, search or tag, in code, tests or pull requests.
- **Shared browser storage.** All of the user's GitHub Pages apps share one origin. Every name starts with `oam-`, and nothing else is ever cleared.
- **Never lose saved data.** IndexedDB `oam-db` version 1: store `articles` (key `id`), store `meta` (`searches`, `settings`, `lastCheck`, `pendingSend`, `deleted`, `undo`, `log`, `point`, `format`). `format` is 1. A change of format needs a conversion and a test of it.
- **Only the user changes a start date.** `search.since` starts as the phone's local date when the search is made, and changes only through the date box on the Edit page. Records dated before it are dropped even if OpenAlex returns them. Moving it later calls `dropBefore()`, which removes older articles found by that search but never tagged or archived ones or those in First pass, and marks nothing as deleted.
- **Always ask for everything since the start date**, and compare IDs, so late arrivals are caught. `keep()` refreshes an article's details but never its `tags`, `seen`, `sent` or `pass`.
- **Deleted stays deleted.** Swiping a card left removes the article and adds its ID to `deleted` (`GONE` in the code), in one transaction. `keep()` and `putArticles()` skip those IDs, or the next check would bring the article back as new. The last three deletions are kept whole in `undo`; the undo button restores the newest with its tags and read state, and takes its ID out of `deleted`. Articles swiped away together share a `batch` id there, count as one deletion and come back together; `batch` is removed on the way back.
- **An action applies to every ticked card.** Swiping a ticked card in a list does the same to all of `ticks`, those behind Show more too (`swiped()`), and the label shows how many. Swiping a card that is not ticked, or an article page, is for that one only. Changing a filter clears the ticks, so nothing hidden by a filter is caught.
- **Reset goes back to the last tap on Check now**, not to an automatic check. `POINT` (stored as `point`) is a copy of the articles, `deleted`, `undo` and searches, made by `makePoint()` at the tap and kept once OpenAlex answers. `addToPoint()` adds later finds, untouched, and saving a search adds it too, so `resetToPoint()` loses neither. Settings, the last check time and `pendingSend` are not reset. Any new kind of saved decision must be covered by it.
- **Archive.** An article with `sent` set is archived. There is no separate store: `inScope()` keeps it out of the list, the counts and the tag menu, and shows it under "Name (Archive)". If a deleted search's screened articles are kept, its archived ones are under "Deleted searches (Archive)". Reset clears later `sent` marks, so those articles return to the list. An open archive has Download all (`archivefile`: the whole archive whatever the filters show, and no change to `sent`) and Delete archive (`deleteArchive()`: two taps; IDs go to `deleted` and `LOG` is untouched, so the numbers stay; not in `undo`, but Reset covers it). An article found by two searches is in both archives, and is deleted from both.
- **Deleting a search** asks first, on its own page (`V.remove`), with real counts from `searchContents()`. `deleteSearch(s,true)` takes everything only that search found; `deleteSearch(s,false)` keeps the tagged, First pass, Second pass and archived ones. Articles another search also found always stay. The IDs do not go into `deleted`, so the same search made again starts fresh, but articles he swiped away stay deleted. Either way the search's review numbers go, because `reviewNumbers()` counts only live searches. `POINT` is left alone, so Reset restores it all. It is off while an email is being sent, because `markSent()` would save the articles again.
- **First pass and Second pass.** Swiping right moves an article on: List, First pass (`pass` is `true`), Second pass (`pass` is `2`). `pass` is absent, not false, in the List. There is no separate store, so an article is only ever in one place, and `markSent()` removes `pass`. `ui.stage` says which list is open; `go()` keeps the List's filters and Back restores them. The buttons count only the search chosen in the List (`chosenSearch()`), and the pass opens on that search, so the number and the list agree. An article page opened from either pass swipes as its card does; one opened from the List does not. Archived and Second pass cards only go left. Deleting a search with "keep screened articles" keeps its articles in either pass.
- **Review numbers.** `LOG` (stored as `log`) has every article ever retrieved, with the searches that found it and whether it was ever in First pass, in Second pass or exported. It outlives deletion, also from the archive, so never work the numbers out from the list. `keep()` logs an article before it skips a deleted one, so a check also fills in articles deleted before 2.1.0. An exported article counts as retained at both passes, so retrieved = still to screen + excluded at first pass + retained at first pass, and retained at first pass = still to read + excluded at second pass + retained at second pass. Reset takes the marks back to `POINT.flags`.
- **Finding words in the list copies PDFSearch** (public repository `pdfsearch`: `app/query.py`, `app/search.py`, `app/ui/help.txt`). `readQuery()`, `wordsOf()`, `stem()` and `evaluate()` are a port, and an article stands in for a page. If PDFSearch's rules change, change these and make new cases. One known difference: `x NOT (a pre/5 b)` is right here, but PDFSearch 2.0.0 also drops pages where a and b are near in the other order. `ui.find` filters what the menus already show, is not saved, and is not a decision that Reset covers.
- **The bottom bar must stay on screen.** On the user's phone the page can be taller than the part on show, so `fitApp()` sizes the app to `visualViewport`, as Bay13 does. Desktop Chrome does not show the fault, so do not go back to `100dvh` alone.
- **"Sent" only when the script confirms it.** An unsent batch keeps its request id (`pendingSend`), and the script refuses to email the same id twice within six hours.

## OpenAlex
- `GET https://api.openalex.org/?oql=...`; the query is made in `buildOql()`. Over 8,000 characters it is posted as JSON to the same address.
- Searches are validated free at `/query/oql/...`. OpenAlex silently accepts some slips (`AND AND`, a leading `AND`), so `checkWords()` catches those first.
- At most 10,000 records (100 pages of 100) per search.
- A 429 is a spent allowance if the message says so or the remaining-allowance header is 0. Otherwise it is a rate limit: wait and retry.
- Papers dated only by year are stored as 1 January, and only by month as the 1st. The user chose no special treatment: the plain date rule applies.
- For a book chapter, `raw_source_name` is often the book title. When it is only the series, the title is left out and flagged.

## The .enw file
The user's Ibidem drops every record after the first when importing RIS, so the app writes EndNote-tagged files. Rules, from his own tests:
- Windows-1252, CRLF, one blank line between records.
- The last record ends with `%U https://eof.invalid/`, because Ibidem drops the last line of a file.
- `%R` is a bare DOI. Page ranges use an en dash. No `%S`. Journal articles have no `%I`.
- Bytes 0xAE and 0xAF open and close Nota Bene codes, so they are never written.
- `%K` lines: the name of each search that found the article, then its tags, one per line and without repeats (`keywordsOf()`). An article whose search was deleted has only its tags. Ibidem separates keywords with `;`, so a tag cannot contain one.
- Titles keep the publisher's capitals.
- Names: `lastFirst()` marks any it cannot be sure of, and the export screen lists them.

## Changes
All work is on `main`: no branches and no pull requests. GitHub Pages serves `main`, so a push is a release. The user has given standing permission (27 December 2026) to publish the changes he asks for without asking again, once the tests pass. Anything he did not ask for still needs his yes. Versions are numbered major.minor.patch (the first release, "Version 1", is 1.0.0). Put the number in `index.html` and `sw.js`, and add a line to `CHANGELOG.md`.
