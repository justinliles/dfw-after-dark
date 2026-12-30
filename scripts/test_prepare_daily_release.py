import unittest
from prepare_daily_release import event_changes, confirmed_prepared_ids, confirmed_prepared_technology, tech_paths, by_id

BASE = "a" * 40
STAMP = "2026-12-23T15:00:00+00:00"
A = {"id":"a", "title":"Old", "area":"Dallas", "url":"https://example.org/a"}
B = {"id":"b", "title":"New", "area":"Irving", "url":"https://example.org/b"}
C = {"id":"c", "title":"Retained"}
HISTORY = [{"id":"old-history", "type":"technology", "date":STAMP}]


class PrepareTests(unittest.TestCase):
    def test_exact_diff(self):
        rows = event_changes([A,C], [B,C], BASE, STAMP)
        self.assertEqual([(r["type"],r["eventId"]) for r in rows],[("added","b"),("removed","a")])
        self.assertEqual(confirmed_prepared_ids([A,C],[B,C],HISTORY,rows+HISTORY,BASE),{("added","b"),("removed","a")})

    def test_partial_or_incorrect_rows_never_suppress_fallback(self):
        rows = event_changes([A], [B], BASE, STAMP)
        bad = dict(rows[1], title="incorrect")
        self.assertEqual(confirmed_prepared_ids([A],[B],HISTORY,[rows[0],bad]+HISTORY,BASE),{("added","b")})
        self.assertEqual(confirmed_prepared_ids([A],[B],HISTORY,HISTORY,BASE),set())

    def test_stale_prepared_rows_and_invalid_time(self):
        rows = event_changes([A], [B], BASE, STAMP)
        self.assertEqual(confirmed_prepared_ids([A],[B],rows+HISTORY,rows+HISTORY,BASE),set())
        bad = dict(rows[0], date="unknown")
        self.assertEqual(confirmed_prepared_ids([A],[B],HISTORY,[bad]+HISTORY,BASE),set())
        self.assertEqual(confirmed_prepared_ids([A],[B],HISTORY,rows+HISTORY,"b"*40),set())

    def test_exact_technology_and_missing_paths(self):
        paths = tech_paths(["styles.css", "data/events.json", "index.html"])
        row = dict(id=f"batch-tech:{BASE}",type="technology",date=STAMP,title="Footer update",
                   description="New credit outline",baselineCommit=BASE,changedPaths=paths)
        self.assertTrue(confirmed_prepared_technology(HISTORY,[row]+HISTORY,BASE,paths))
        self.assertFalse(confirmed_prepared_technology(HISTORY,[row]+HISTORY,BASE,["styles.css"]))
        self.assertFalse(confirmed_prepared_technology([row]+HISTORY,[row]+HISTORY,BASE,paths))

    def test_retained_unchanged_and_duplicates_refused(self):
        self.assertEqual(event_changes([A], [dict(A,title="Edited")], BASE, STAMP),[])
        with self.assertRaises(ValueError): by_id([A,A])


if __name__ == "__main__": unittest.main()
