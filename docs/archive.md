# The archive of published versions

Every data version is kept in `archive/v/<version>/`, written by `scripts/archive.py`. /verify/ opens the ID printed on a
picture, such as `v0.5-C03`. A version in the repository is never changed (`scripts/archive.py --check`).

## What is kept

There can be a data version every day, and one version with its pictures is about 12 MB. So:

- **Data files: every version, for good.** They change little from day to day, and git stores only the change.
- **Pictures: every version up to 0.7.32, then the first version of each month.** Pictures are the charts and the chain
  cards, in English and Chinese, as PNG and SVG.

`python3 scripts/archive.py` sees by itself whether a version is the first of its month (by the date of its data). To keep
the pictures of another version, for a new design or a version that will be quoted, run it with `--pictures`. That adds
about 6 MB to the repository for good, and so does freezing a version with pictures a second time.

`scripts/archive.py --check` fails when a version is half made (no manifest, a data file or a picture missing), when a file
was changed, added or removed, and when the first version of a month has no pictures.

## What a reader finds

- **An ID of a version with pictures** opens the picture at `/v/<version>/`.
- **An ID of any other version** is answered on /verify/: the version and its date, which pictures we keep, and links to its
  data files, the one the picture was drawn from first. `/v/<version>/` leads there too.
- **The newest version** has its charts either way: the share menus offer them at `/charts/C01.png` and so on. When the
  repository does not keep them, `scripts/og_cards.py` draws them in the deploy, the preview and the browser tests. The next
  version takes their place.

## Where the files are

- Versions up to 0.7.32: on the site at `/v/<version>/`, except the chain cards of 0.6 to 0.7.21, which their pages link to
  in the repository. What is on the site stays there.
- Later versions: in the repository. Their pages and /verify/ link to the files there. The site itself has their
  `SHA256SUMS` and, for a version with pictures, its page and the PNG of each chart.

`LAST_ON_SITE` and `CARDS_FROM` in `scripts/shrink_archive.py` hold these limits.

## Size

GitHub Pages stops at 1 GB, unpacked. `scripts/site_size.py <site>` measures the finished site. The preview of every pull
request and the deploy fail at 800 MB or more. `tests/test_archive_kept.py` fails when a year of daily versions would pass
800 MB, or two years 500 MB.

With one version a day, from sizes measured on 26 December 2026. "The site today" leaves out the 145 MB of preview cards that go
on 9 January 2027 (see the table of the whole site):

| | One version | One year | Two years |
|---|---|---|---|
| The site today | | 424 MB | 424 MB |
| Versions with pictures (12 a year) | 1.1 MB | 13 MB | 27 MB |
| Versions with data only (353 a year) | 1.6 KB | 0.6 MB | 1.1 MB |
| Charts of the newest version | 3 MB | 3 MB | 3 MB |
| **The site then, if nothing but the archive grew** | | **441 MB** | **455 MB** |

What the repository gets:

| | One version | One year | Two years |
|---|---|---|---|
| Versions with pictures (12 a year) | 6.4 MB | 77 MB | 154 MB |
| Versions with data only (353 a year) | 0.03 to 0.12 MB | 11 to 42 MB | 21 to 85 MB |
| **Added to the repository** | | **88 to 119 MB** | **175 to 239 MB** |

This counts the archive only: the rest of the site grows with the number of chains and pages. A checkout grows faster than
the repository, because it holds every file in full: 2.2 MB for each version, 0.8 GB a year.

### The whole site

Measured on the site deployed on 26 December 2026 (data version 0.7.42), unpacked:

| Part | Size | What a release adds |
|---|---|---|
| Pages, without those of `/v/` | 180 MB | its own update page, and what is new on the others |
| The archive, `/v/` (44 versions) | 160 MB | 2 KB; its charts too for the first version of a month |
| Preview cards published on 10 December, six folders `/og/<fingerprint>/` | 145 MB | nothing: copies of today's cards, kept until 9 January 2027 (`data/og-published.json`) |
| Preview cards of the pages, `/og/en/` and `/og/zh/` | 61 MB | the two of its update page |
| Everything else: ready-made images, data files, charts, scripts | 23 MB | little |
| The charts as a reader sees them, `/shots/` (56 files, measured on 30 December 2026) | 8 MB | nothing: drawn again on every build (`draw_seen` in `scripts/archive.py`), never archived. By night and by period; the archive and the citation keep the light one |
| **The whole site** | **569 MB** | |

- **What grows is the cards and the pages, not the archive.** From the evening of 24 December to 26 December the site went from 554 to
  569 MB: 0.1 MB in the archive, 9 MB in the cards, 6 MB in the pages. A card with more drawn on it counts seven times while the six folders
  are there; they go by themselves on 9 January 2027 and take 145 MB with them.
- **The archive cannot be smaller at the same addresses with the same bytes.** GitHub Pages stores one file for each address and takes no links
  or redirects, and of the 160 MB only 0.3 MB is in files that are the same as another.
- **From 0.7.33 to 0.7.38 a release added 1.6 MB, none of it to the archive.** The largest part was its update page, `/changes/<day>/`: it carried
  the data of every earlier update, 0.8 MB in the two languages and more with each release. From 0.7.41 it carries its own only
  (`issue_row` in `scripts/build_site.py`; `tests/test_changes_page.py` checks it), which also took 9 MB off the pages already there.

## The pictures of versions up to 0.7.32

- Versions up to 0.7.30 are stored in the repository as full-colour PNGs (0.7.2 and earlier already with a palette). The
  deploy saves the full-colour ones with a palette of 256 colours (`scripts/shrink_archive.py`): same address, same pixel
  size, the same credit inside the file, about 0.4 of the bytes. The repository keeps the first files. Colours can differ
  very slightly; text and lines read the same.
- From 0.7.31 on, `scripts/archive.py` stores the PNGs with a palette. It needs Pillow for that and stops without it.

## Checksums

- `/v/<version>/SHA256SUMS` lists the files as the site serves them now, up to 0.7.32: `sha256sum -c SHA256SUMS` passes on a
  download. For a later version it is the list in the repository, with every file of the version.
- `/v/<version>/SHA256SUMS.original` is there for the versions whose pictures were made smaller or whose cards are only in
  the repository. It lists the files as first published, so a picture downloaded before is still recognised: its SHA-256 is
  on that list. It equals `archive/v/<version>/SHA256SUMS` in the repository.
- The smaller files depend on the Pillow version and settings named in `scripts/shrink_archive.py`. Keep them: another
  version would give other bytes, and the checksum of a smaller picture someone already downloaded would no longer be
  listed. New versions of the archive are not affected.

## Data files

The daily X counts (`data/x-posts-daily.csv`) are archived with each version from 0.7.31 on. Earlier versions have none.
