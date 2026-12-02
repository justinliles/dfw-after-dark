#!/usr/bin/env python3
"""Extract leads from a rendered public Daily DFW Events page; never publish them."""
import argparse
import json
import re
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit

PUBLISHER = "Daily DFW"
BASE_URL = "https://www.dailydfw.com/events"
HOSTS = {"dailydfw.com", "www.dailydfw.com"}
EVENT_PATH = re.compile(r"/events/[A-Za-z0-9][A-Za-z0-9_-]{1,159}/?")
NON_EVENT = {"add", "new", "submit", "calendar", "all"}
MAX_INPUT = 2_000_000
MAX_LEADS = 150


def canonical_detail(href):
    try:
        url = urlsplit(urljoin(BASE_URL, href))
        if (url.scheme != "https" or url.hostname not in HOSTS or url.username
                or url.password or url.port or not EVENT_PATH.fullmatch(url.path)):
            return None
    except ValueError:
        return None
    slug = url.path.strip("/").split("/")[-1]
    return None if slug.lower() in NON_EVENT else f"{BASE_URL}/{slug}"


class Links(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.active = None
        self.buffer = []
        self.urls = {}

    def handle_starttag(self, tag, attrs):
        if tag == "a":
            self.active = canonical_detail(dict(attrs).get("href") or "")
            self.buffer = []

    def handle_data(self, data):
        if self.active:
            self.buffer.append(data)

    def handle_endtag(self, tag):
        if tag == "a" and self.active:
            label = " ".join("".join(self.buffer).split()).lower()
            if label == "details" and len(self.urls) < MAX_LEADS:
                self.urls.setdefault(self.active, {
                    "publisher": PUBLISHER,
                    "publisherUrl": self.active,
                    "status": "needs-organizer-verification",
                })
            self.active = None
            self.buffer = []


def discover(raw):
    if len(raw) > MAX_INPUT:
        raise ValueError("Rendered publisher page exceeds 2 MB")
    parser = Links()
    parser.feed(raw.decode("utf-8", errors="strict"))
    parser.close()
    return list(parser.urls.values())


def main():
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument("rendered_html", help="HTML from the rendered public /events page, or '-' for stdin")
    ns = args.parse_args()
    if ns.rendered_html == "-":
        raw = sys.stdin.buffer.read(MAX_INPUT + 1)
    else:
        with Path(ns.rendered_html).open("rb") as stream:
            raw = stream.read(MAX_INPUT + 1)
    try:
        leads = discover(raw)
    except ValueError as exc:
        args.error(str(exc))
    if not leads:
        print("No rendered event details found; treat source as unavailable, not zero events.", file=sys.stderr)
        return 2
    print(json.dumps(leads, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
