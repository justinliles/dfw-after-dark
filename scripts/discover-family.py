#!/usr/bin/env python3
"""Scan public calendars for review leads. Does not publish or change the feed."""
import argparse
import datetime as dt
import json
import re
from html.parser import HTMLParser
from pathlib import Path
from urllib import request, parse, robotparser
from zoneinfo import ZoneInfo

REGISTRY = Path(__file__).resolve().parents[1] / "data/discovery-publishers.json"
ZONE = ZoneInfo("America/Chicago")
UA = "DFWDailyFamilyCalendar/1.0 (+https://dfwdaily.midnightmeta.dev/how-it-works.html)"
FORMATS = {
    "librarymarket": re.compile(r"^/event/[^/]+/?$"),
    "civicplus": re.compile(r"^/calendar\.aspx\?eid=\d+", re.I),
    "arboretum": re.compile(r"^/event/[^/]+/?$"),
    "perot": re.compile(r"^/events/children-and-families/[^/]+/?$"),
}

class Page(HTMLParser):
    def __init__(self, body):
        super().__init__()
        self.links, self.ld, self.script, self.current = [], [], None, None
        self.feed(body)

    def handle_starttag(self, tag, attrs):
        d = dict(attrs)
        if tag == "a" and d.get("href"):
            self.current = (d["href"], d.get("aria-label") or "", [])
        if tag == "script" and d.get("type") == "application/ld+json":
            self.script = []

    def handle_data(self, data):
        if self.script is not None:
            self.script.append(data)
        elif self.current is not None:
            self.current[2].append(data)

    def handle_endtag(self, tag):
        if tag == "script" and self.script is not None:
            try:
                self.ld.append(json.loads("".join(self.script)))
            except ValueError:
                pass
            self.script = None
        if tag == "a" and self.current is not None:
            href, aria, label = self.current
            self.links.append((href, aria, " ".join(" ".join(label).split())))
            self.current = None

def candidates(body, feed):
    seen = {}
    url = feed["url"]
    hostname = parse.urlsplit(url).netloc
    for href, aria, label in Page(body).links:
        parts = parse.urlsplit(parse.urljoin(url, href))
        if parts.scheme != "https" or parts.netloc != hostname:
            continue
        route = parts.path + ("?" + parts.query if feed["adapter"] == "civicplus" else "")
        if not FORMATS[feed["adapter"]].search(route):
            continue
        if feed["adapter"] == "civicplus":
            route = parts.path + "?EID=" + parse.parse_qs(parts.query).get("EID", [""])[0]
        link = "https://" + hostname + route
        if link not in seen:
            seen[link] = {"url": link, "label": label, "listingHint": aria[:250], "publisher": feed["name"]}
    return list(seen.values())

def events(data):
    if isinstance(data, list):
        for v in data:
            yield from events(v)
    elif isinstance(data, dict):
        if "Event" in (data.get("@type") if isinstance(data.get("@type"),list) else [data.get("@type")]):
            yield data
        yield from events(data.get("@graph"))

def library_facts(html, start, end):
    p = Page(html)
    tags = re.search(r'lc-event__age-groups"[^>]*>(.*?)</div>',html,re.S)
    age = []
    if tags:
        age = re.findall(r'\(ages?\s*(\d+)\s*[-–]\s*(\d+)\)',tags[1],re.I)
    for e in events(p.ld):
        if (e.get("eventStatus") or "").split("/")[-1] != "EventScheduled":
            continue
        try:
            begins, finishes = [dt.datetime.fromisoformat(e[k]) for k in ("startDate","endDate")]
            if begins.tzinfo is None or finishes.tzinfo is None:
                continue
        except (ValueError, TypeError, KeyError):
            continue
        if not start <= begins.astimezone(ZONE).date() <= end or begins >= finishes or (finishes-begins)>dt.timedelta(hours=10):
            continue
        loc = e.get("location") or {}
        addr = loc.get("address") or {}
        if not loc.get("name") or addr.get("addressRegion") != "TX" or not addr.get("streetAddress"):
            continue
        ages = sorted((int(a),int(b)) for a,b in age if int(b)<=17)
        # Tags are intended audiences, not admission requirements. Don't bridge gaps.
        band = list(ages[0]) if ages and all(b[0]<=a[1]+1 for a,b in zip(ages, ages[1:])) else None
        if band:
            band[1]=max(x[1] for x in ages)
        return {"title":e.get("name"),"start":begins.isoformat(),"end":finishes.isoformat(),
                "venue":loc.get("name"),"address":", ".join(x for x in [addr["streetAddress"],addr.get("addressLocality"),"TX "+addr.get("postalCode","")] if x),
                "city":addr.get("addressLocality"),"organizerAgeBand":band}
    return None

class SameHost(request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        a,b = map(parse.urlsplit,(req.full_url,newurl))
        if b.scheme!="https" or a.netloc!=b.netloc:
            raise ValueError("Cross-origin redirect")
        return super().redirect_request(req,fp,code,msg,headers,newurl)

ROBOTS = {}
def fetch(url, is_robots=False):
    parts = parse.urlsplit(url)
    host = parts.netloc
    if not is_robots:
        if host not in ROBOTS:
            try:
                rules = robotparser.RobotFileParser()
                rules.parse(fetch(f"https://{host}/robots.txt",True).splitlines())
                ROBOTS[host] = rules
            except request.HTTPError as exc:
                if exc.code not in (404,410): raise
                ROBOTS[host] = None
        if ROBOTS[host] and not ROBOTS[host].can_fetch(UA,url):
            raise ValueError("Excluded by robots.txt")
    req = request.Request(url,headers={"User-Agent":UA,"Accept":"text/html,text/plain"})
    with request.build_opener(SameHost).open(req,timeout=9) as res:
        return res.read(2_000_000).decode(res.headers.get_content_charset() or "utf-8","replace")

def main():
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--day",type=dt.date.fromisoformat,default=dt.datetime.now(ZONE).date())
    cli.add_argument("--limit",type=int,default=14)
    args=cli.parse_args()
    end=args.day+dt.timedelta(days=6)
    sources=json.loads(REGISTRY.read_text())["publishers"]
    summaries=[]; leads=[]
    for entry in sources:
        if entry.get("adapter") not in FORMATS: continue
        url=entry["url"]
        if entry["adapter"]=="civicplus":
            url+=f"?view=list&year={args.day.year}&month={args.day.month}&day={args.day.day}"
        if entry["adapter"]=="arboretum":
            url+=f"?date={args.day}"
        if entry["adapter"]=="librarymarket":
            url+=f"?start_date={args.day}&end_date={end}"
        try:
            cand=candidates(fetch(url),entry)
            if entry["adapter"]=="librarymarket":
                # Upcoming calendar pages are public; advance into the weekend without using internal feed APIs.
                seen={row["url"] for row in cand}
                for page in (2,4):
                    try:
                        for row in candidates(fetch(url+f"&page={page}"),entry):
                            if row["url"] not in seen:
                                seen.add(row["url"])
                                cand.append(row)
                    except (OSError,ValueError):
                        continue
            keys=[(args.day+dt.timedelta(days=i)).strftime("%B") + " "+str((args.day+dt.timedelta(days=i)).day)+"," for i in range(7)]
            kids=re.compile(r"kids|preschool|story.?time|toddler|baby|family|lego|stem|steam|rockets|gingerbread|craft|snow|junior",re.I)
            cand.sort(key=lambda x:(not (kids.search(x["label"]) or kids.search(x["listingHint"])),not any(k in x["listingHint"] for k in keys)))
            if entry["adapter"]=="librarymarket":
                cand=[c for c in cand if not c["listingHint"] or any(k in c["listingHint"] for k in keys)]
            if entry["adapter"]=="librarymarket":
                # Round-robin local dates so Friday/Saturday don't get buried by same-day listings.
                buckets=[[c for c in cand if key in c["listingHint"]] for key in keys]
                cand=[b[i] for i in range(max(map(len,buckets),default=0)) for b in buckets if i<len(b)]
            cand=cand[:max(1,min(args.limit,25))]
            confirmed=0
            for c in cand:
                if entry["adapter"]=="librarymarket":
                    try:
                        facts=library_facts(fetch(c["url"]),args.day,end)
                        if facts:
                            c["organizerFacts"]=facts
                            confirmed+=1
                    except (OSError,ValueError) as exc:
                        c["detailStatus"]="unavailable: "+str(exc)
                c["status"]="candidate-only"
                leads.append(c)
            summaries.append({"publisher":entry["name"],"outcome":"read","candidates":len(cand),"structuredOccurrences":confirmed})
        except (OSError,ValueError) as exc:
            summaries.append({"publisher":entry["name"],"outcome":"unavailable","reason":str(exc)})
    print(json.dumps({"start":args.day.isoformat(),"end":end.isoformat(),"sources":summaries,"leads":leads},ensure_ascii=False,indent=2))
if __name__=="__main__":
    main()
