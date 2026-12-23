# The archive of published versions

Every data version has its pictures and data files in `archive/v/<version>/`, written by `scripts/archive.py`. The site
serves them at `/v/<version>/`, and /verify/ opens the page of a version from the ID printed on a picture, such as
`v0.5-C03`. A version in the repository is never changed (`scripts/archive.py --check`).

## Size

GitHub Pages stops at 1 GB, unpacked. The archive is the part that grows with every release.

- Versions up to 0.7.30 are stored in the repository as full-colour PNGs (0.7.2 and earlier already with a palette). The
  deploy saves the full-colour ones with a palette of 256 colours (`scripts/shrink_archive.py`): same address, same pixel
  size, the same credit inside the file, about 0.4 of the bytes. The repository keeps the first files. Colours can differ
  very slightly; text and lines read the same.
- From 0.7.31 on, `scripts/archive.py` stores the PNGs with a palette, so the deploy serves them as they are. It needs
  Pillow and stops without it. A version is then about 10 MB.
- The chain cards are more than four fifths of a version. The site serves them for the newest 10 versions
  (`KEEP_CARDS` in `scripts/shrink_archive.py`). For an older version the deploy leaves them out: its page lists them with
  links to the repository, which keeps every card, and an ID typed on /verify/ still finds its picture. `SHA256SUMS` then
  lists the files that are served, and `SHA256SUMS.original` every file of the version. (From 0.7.31.)
- `scripts/site_size.py <site>` measures the finished site. The preview of every pull request and the deploy fail at
  800 MB or more.

## Checksums

- `/v/<version>/SHA256SUMS` lists the files as the site serves them now: `sha256sum -c SHA256SUMS` passes on a download.
- `/v/<version>/SHA256SUMS.original` is there for the versions whose pictures were made smaller. It lists the files as
  first published, so a picture downloaded before is still recognised: its SHA-256 is on that list. It equals
  `archive/v/<version>/SHA256SUMS` in the repository.
- The smaller files depend on the Pillow version and settings named in `scripts/shrink_archive.py`. Keep them: another
  version would give other bytes, and the checksum of a smaller picture someone already downloaded would no longer be
  listed. New versions of the archive are not affected.

## Data files

The daily X counts (`data/x-posts-daily.csv`) are archived with each version from 0.7.31 on. Earlier versions have none.
