#!/usr/bin/env python3
"""Prepare event change records in the same commit as a verified daily feed."""
import argparse
import datetime as dt
import json
import pathlib
import subprocess

ROOT = pathlib.Path(__file__).resolve().parents[1]
EVENTS = "data/events.json"
CHANGELOG = "data/changelog.json"
SITEFILES = {"index.html", "styles.css", "app.js", "changelog.html", "changelog.js",
             "how-it-works.html", "mood.html", "mood.js", "netlify.toml"}
DESCRIPTIONS = {
    "added": "Added to the upcoming events feed",
    "removed": "Removed from the rolling event feed; may have expired or been rescheduled. Not a cancellation notice.",
}


def by_id(rows):
    if not isinstance(rows, list) or any(not isinstance(x, dict) or not x.get("id") for x in rows):
        raise ValueError("Expected records with nonempty IDs")
    result = {x["id"]: x for x in rows}
    if len(result) != len(rows):
        raise ValueError("Duplicate record IDs")
    return result


def event_changes(prior, latest, base, date):
    a, b = by_id(prior), by_id(latest)
    out = []
    for kind, ids, source in (("added", b.keys() - a.keys(), b), ("removed", a.keys() - b.keys(), a)):
        for key in sorted(ids):
            e = source[key]
            out.append(dict(id=f"batch:{base}:{kind}:{key}", type=kind, date=date,
                            title=e.get("title", "Unnamed event"), description=DESCRIPTIONS[kind],
                            area=e.get("area"), url=e.get("url"), eventId=key, baselineCommit=base))
    return out


def same_change(a, b):
    return all(a.get(k) == b.get(k) for k in ("id", "type", "title", "description", "area", "url", "eventId", "baselineCommit"))


def confirmed_prepared_ids(prior, latest, before_log, after_log, base):
    """Only suppress fallback tracking for exact new matching prepared records."""
    old, new = by_id(before_log), by_id(after_log)
    expected = event_changes(prior, latest, base, "")
    confirmed = set()
    for e in expected:
        candidate = new.get(e["id"])
        if not candidate or e["id"] in old or not same_change(e, candidate):
            continue
        try:
            stamp = dt.datetime.fromisoformat(candidate["date"].replace("Z", "+00:00"))
            if stamp.tzinfo is None:
                continue
        except (KeyError, TypeError, ValueError):
            continue
        confirmed.add((e["type"], e["eventId"]))
    return confirmed


def tech_paths(files):
    return sorted(x for x in files if x in SITEFILES or x.startswith(("assets/", "vendor/", "fonts/")))


def confirmed_prepared_technology(before_log, after_log, base, paths):
    old, new = by_id(before_log), by_id(after_log)
    key = f"batch-tech:{base}"
    candidate = new.get(key)
    if not candidate or key in old:
        return False
    try:
        stamp = dt.datetime.fromisoformat(candidate["date"].replace("Z", "+00:00"))
    except (KeyError, TypeError, ValueError):
        return False
    return (stamp.tzinfo is not None and candidate.get("type") == "technology"
            and candidate.get("baselineCommit") == base and candidate.get("changedPaths") == sorted(paths)
            and bool(candidate.get("title")) and bool(candidate.get("description")))


def git(*args):
    return subprocess.check_output(["git", *args], cwd=ROOT, text=True).strip()


def read_revision(ref, path):
    return json.loads(git("show", f"{ref}:{path}"))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--base", required=True, help="Exact current production-main parent commit")
    parser.add_argument("--technology-title")
    parser.add_argument("--technology-description")
    args = parser.parse_args()
    if bool(args.technology_title) != bool(args.technology_description):
        raise SystemExit("Supply both technology title and description for a meaningful release note.")
    base = git("rev-parse", args.base)
    if base != git("rev-parse", "HEAD"):
        raise SystemExit("Base must be the current checkout HEAD; rebase/recalculate after concurrent changes.")
    old = read_revision(base, EVENTS)
    new = json.loads((ROOT / EVENTS).read_text())
    history = read_revision(base, CHANGELOG)
    log = json.loads((ROOT / CHANGELOG).read_text())
    old_by_id, log_by_id = by_id(history), by_id(log)
    if any(log_by_id.get(k) != v for k, v in old_by_id.items()):
        raise SystemExit("Historical changelog records changed or removed; refusing.")
    stamp = dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")
    expected = event_changes(old, new, base, stamp)
    # Re-running the same preparation, or editing the candidate before commit,
    # replaces only this parent's prepared records; all prior history stays intact.
    prefix = f"batch:{base}:"
    preserved = [e for e in log if not e["id"].startswith(prefix)]
    existing = by_id(log)
    for e in expected:
        earlier = existing.get(e["id"])
        if earlier and same_change(e, earlier):
            e["date"] = earlier["date"]
    paths = tech_paths(git("diff", "--name-only", base).splitlines())
    if args.technology_title:
        key = f"batch-tech:{base}"
        preserved = [e for e in preserved if e["id"] != key]
        prepared = dict(id=key, type="technology", date=stamp, title=args.technology_title,
                        description=args.technology_description, baselineCommit=base, changedPaths=paths)
        earlier = existing.get(key)
        if earlier and all(earlier.get(k) == prepared[k] for k in ("title", "description", "baselineCommit", "changedPaths")):
            prepared["date"] = earlier["date"]
        preserved.insert(0, prepared)
    elif paths:
        raise SystemExit("Meaningful site code changes need a technology title and description in this same commit.")
    final = expected + preserved
    by_id(final)
    assert len(confirmed_prepared_ids(old, new, history, final, base)) == len(expected)
    (ROOT / CHANGELOG).write_text(json.dumps(final, ensure_ascii=False, indent=2) + "\n")
    print(json.dumps({"baseline": base, "added": sum(e["type"] == "added" for e in expected),
                      "removed": sum(e["type"] == "removed" for e in expected),
                      "historical_records_preserved": len(history), "ready_to_commit": True}))


if __name__ == "__main__":
    main()
