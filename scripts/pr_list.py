#!/usr/bin/env python3
"""Pull requests of one repository, read from the plain listing and matched here, for the patrol's two watches
(scripts/new_proposals.py, scripts/code_merged.py). 12-22.

Both watches used GitHub's search until 0.7.30. In all seven patrol runs from 12-18 to 12-22 that search answered "0 results, no
error" for every repository, while the same queries from a person's machine listed dozens (dashpay/dash #8419 was merged on
12-18 and searched for on 12-19). The listing endpoint (repos/{repo}/pulls) is the one the patrol already reads cited pull
requests from with the same token, so what it returns is not in doubt, and it has no 30-a-minute limit: every repository can
be read every day.

The patrol's token may ask 1,000 times an hour for everything the patrol does, and one listing per repository would be about 600
of those. So prefetch() first asks GitHub's GraphQL interface, which counts separately, for the newest 50 pull requests of ten
repositories at a time; listing() takes a repository from there when those 50 reach back to the start of the window and reads
the plain listing when they do not, or when that query failed.

An item has the shape search gave: html_url, number, title, body, state, draft, created_at, closed_at, user.login,
pull_request.merged_at; plus base (the branch it targets), default_branch and author_association. GitLab merge requests and
Gitea pull requests are returned in the same shape, so a chain whose code is not on GitHub is watched too.
"""
import json
import sys
import urllib.parse

import patrol

PER_PAGE = 100
MAX_PAGES = 12  # 1,200 pull requests touched since the last check is more than any tracked repository has


def _github(repo, page, by='updated'):
    items, _ = patrol.gh(f'repos/{repo}/pulls?state=all&sort={by}&direction=desc&per_page={PER_PAGE}&page={page}')
    return [{'html_url': p['html_url'], 'number': p['number'], 'title': p.get('title') or '', 'body': p.get('body') or '', 'state': p['state'],
             'draft': bool(p.get('draft')), 'created_at': p['created_at'], 'updated_at': p['updated_at'], 'closed_at': p.get('closed_at'),
             'user': {'login': (p.get('user') or {}).get('login') or ''}, 'pull_request': {'merged_at': p.get('merged_at')},
             'base': (p.get('base') or {}).get('ref') or '', 'default_branch': (((p.get('base') or {}).get('repo')) or {}).get('default_branch') or '',
             'author_association': p.get('author_association') or ''} for p in items]


BATCH, FIRST = 10, 50
_ready = {}  # (repository, order) -> (pull requests, whether that is all of them)
QUERY = ('repository(owner:%s, name:%s) {{ hasPullRequestsEnabled defaultBranchRef {{ name }} pullRequests(first:{first}, orderBy:{{field:{field}, direction:DESC}}) {{ pageInfo {{ hasNextPage }} '
         'nodes {{ url number title {body} state isDraft createdAt updatedAt closedAt mergedAt baseRefName authorAssociation author {{ login }} }} }} }}')


def prefetch(repos, by='updated', bodies=False):
    """Read the newest pull requests of many GitHub repositories in few requests. Nothing is raised and nothing is missed when it
    fails: listing() then reads those repositories one by one."""
    if not patrol.TOKEN:  # this interface answers only with a token
        return
    one = QUERY.format(first=FIRST, field='CREATED_AT' if by == 'created' else 'UPDATED_AT', body='body' if bodies else '')
    repos = sorted(set(repos))
    for i in range(0, len(repos), BATCH):
        part = repos[i:i + BATCH]
        text = 'query {' + ' '.join(f'r{j}: ' + one % tuple(json.dumps(x) for x in repo.split('/', 1)) for j, repo in enumerate(part)) + '}'
        try:
            raw, _ = patrol.http('https://api.github.com/graphql', 'POST', {'query': text}, {'Authorization': f'Bearer {patrol.TOKEN}'}, 60)
            data = json.loads(raw).get('data') or {}
        except Exception as e:
            print(f'batch of {len(part)} repositories not read, reading them one by one: {str(e)[:120]}', file=sys.stderr)
            continue
        for j, repo in enumerate(part):
            d = data.get(f'r{j}')
            if not d or d.get('hasPullRequestsEnabled') is False:  # moved, removed or refused, or no pull requests there: listing() sorts it out
                continue
            default = (d.get('defaultBranchRef') or {}).get('name') or ''
            _ready[(repo.lower(), by)] = ([{
                'html_url': p['url'], 'number': p['number'], 'title': p.get('title') or '', 'body': p.get('body') or '', 'state': 'open' if p['state'] == 'OPEN' else 'closed',
                'draft': bool(p.get('isDraft')), 'created_at': p['createdAt'], 'updated_at': p['updatedAt'], 'closed_at': p.get('closedAt'),
                'user': {'login': (p.get('author') or {}).get('login') or ''}, 'pull_request': {'merged_at': p.get('mergedAt')},
                'base': p.get('baseRefName') or '', 'default_branch': default, 'author_association': p.get('authorAssociation') or ''}
                for p in d['pullRequests']['nodes'] if p], not d['pullRequests']['pageInfo']['hasNextPage'])


def _commits(repo, since):
    """A repository with pull requests turned off (okx/xlayer-reth): its code arrives as commits on the main line, given in the same shape."""
    out = []
    for page in range(1, MAX_PAGES + 1):
        items, _ = patrol.gh(f'repos/{repo}/commits?since={since}T00:00:00Z&per_page={PER_PAGE}&page={page}')
        for c in items:
            day = c['commit']['committer']['date']
            out.append({'html_url': c['html_url'], 'number': c['sha'][:7], 'title': c['commit']['message'].split('\n')[0], 'body': c['commit']['message'], 'state': 'closed',
                        'draft': False, 'created_at': day, 'updated_at': day, 'closed_at': day, 'user': {'login': (c.get('author') or {}).get('login') or ''},
                        'pull_request': {'merged_at': day}, 'base': 'main', 'default_branch': 'main', 'author_association': ''})
        if len(items) < PER_PAGE:
            return out
    raise RuntimeError(f'more than {MAX_PAGES} pages of commits since {since}')


def _get(url):
    raw, _ = patrol.http(url)
    return json.loads(raw)


def _gitlab(host, repo, page):
    base = f'https://{host}/api/v4/projects/{urllib.parse.quote(repo, safe="")}'
    items = _get(f'{base}/merge_requests?scope=all&order_by=updated_at&sort=desc&per_page={PER_PAGE}&page={page}')
    default = _get(base).get('default_branch') or '' if items and page == 1 else ''
    return [{'html_url': m['web_url'], 'number': m['iid'], 'title': m.get('title') or '', 'body': m.get('description') or '',
             'state': 'open' if m['state'] == 'opened' else 'closed', 'draft': bool(m.get('draft')), 'created_at': m['created_at'],
             'updated_at': m['updated_at'], 'closed_at': m.get('closed_at') or m.get('merged_at'),
             'user': {'login': (m.get('author') or {}).get('username') or ''}, 'pull_request': {'merged_at': m.get('merged_at')},
             'base': m.get('target_branch') or '', 'default_branch': default, 'author_association': ''} for m in items]


def _gitea(host, repo, page):
    items = _get(f'https://{host}/api/v1/repos/{repo}/pulls?state=all&sort=recentupdate&limit=50&page={page}')
    return [{'html_url': p['html_url'], 'number': p['number'], 'title': p.get('title') or '', 'body': p.get('body') or '', 'state': p['state'],
             'draft': bool(p.get('draft')), 'created_at': p['created_at'], 'updated_at': p['updated_at'], 'closed_at': p.get('closed_at'),
             'user': {'login': (p.get('user') or {}).get('login') or ''}, 'pull_request': {'merged_at': p.get('merged_at')},
             'base': (p.get('base') or {}).get('ref') or '', 'default_branch': (((p.get('base') or {}).get('repo')) or {}).get('default_branch') or '',
             'author_association': ''} for p in items]


def listing(repo, since, host=None, by='updated'):
    """Every pull request touched (by='created', GitHub only: opened) on or after `since` (YYYY-MM-DD), newest first. Raises when
    the listing did not complete."""
    day = 'created_at' if by == 'created' and not host else 'updated_at'
    items, whole = _ready.get((repo.lower(), by), ([], False)) if not host else ([], False)
    if whole or items and items[-1][day][:10] < since:
        return [it for it in items if it[day][:10] >= since]
    out, seen = [], set()
    read = (lambda page: _github(repo, page, by)) if not host else \
        (lambda page: _gitlab(host, repo, page)) if 'gitlab' in host else (lambda page: _gitea(host, repo, page))
    for page in range(1, MAX_PAGES + 1):
        try:
            items = read(page)
        except RuntimeError as e:
            if host or page > 1 or 'HTTP Error 404' not in str(e) or patrol.gh(f'repos/{repo}')[0].get('has_pull_requests') is not False:
                raise
            return _commits(repo, since)
        if not items:
            return out
        for it in items:
            if it[day][:10] < since:
                return out
            if it['html_url'] not in seen:  # a pull request touched while the pages were read moves to the front
                seen.add(it['html_url'])
                out.append(it)
        if len(items) < (50 if host and 'gitlab' not in host else PER_PAGE):
            return out
    raise RuntimeError(f'more than {MAX_PAGES} pages of pull requests since {since}')


def org_repos(org, since):
    """The repositories of an organization that GitHub shows as pushed to or updated on or after `since`, forks and archived ones
    left out: the others are quiet, and reading each would cost a request a day."""
    out = []
    for page in range(1, 6):
        items, _ = patrol.gh(f'orgs/{org}/repos?type=public&sort=updated&direction=desc&per_page=100&page={page}')
        out += [r['full_name'] for r in items if not r.get('archived') and not r.get('fork') and max(r.get('pushed_at') or '', r.get('updated_at') or '')[:10] >= since]
        if len(items) < 100:
            break
    return out
