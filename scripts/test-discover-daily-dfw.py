import importlib.util
import subprocess
import sys
import unittest
from pathlib import Path

MODULE = Path(__file__).with_name("discover-daily-dfw.py")
SPEC = importlib.util.spec_from_file_location("discover_daily_dfw", MODULE)
SOURCE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(SOURCE)


class SourceTests(unittest.TestCase):
    def test_real_shape_gives_candidate_only_and_dedupe(self):
        data = b'''<div class="group"><a href="/events/tm-Sample_Example?utm=foo">Deta<span>ils</span></a>
        <a href="https://dailydfw.com/events/tm-Sample_Example/#jump">Details</a>
        <a href="/events/community-test"> Details </a></div>'''
        rows = SOURCE.discover(data)
        self.assertEqual(len(rows), 2)
        self.assertEqual(rows[0], {
            "publisher": "Daily DFW",
            "publisherUrl": "https://www.dailydfw.com/events/tm-Sample_Example",
            "status": "needs-organizer-verification",
        })
        self.assertTrue(all(set(row) == {"publisher", "publisherUrl", "status"} for row in rows))

    def test_never_includes_offsite_or_non_event_links(self):
        data = b'''<a href="https://evil.test/events/local">Details</a>
        <a href="/events/add">Details</a><a href="/events/fake/more">Details</a>
        <a href="https://person@www.dailydfw.com/events/tm-lure">Details</a>
        <a href="/events/community-test">Get tickets</a>
        <a href="/api/events/far">Details</a>
        <a href="http://www.dailydfw.com/events/tm-not-secure">Details</a>
        <a href="/events/other%2fencoded">Details</a>
        <a href="https://www.dailydfw.com:444/events/tm-test">Details</a>'''
        self.assertEqual(SOURCE.discover(data), [])

    def test_loading_shell_never_returns_success_or_false_zero(self):
        proc = subprocess.run([sys.executable, str(MODULE), "-"], input=b"<h1>DFW events</h1><div>Loading...</div>", capture_output=True)
        self.assertEqual(proc.returncode, 2)
        self.assertEqual(proc.stdout, b"")
        self.assertIn(b"source as unavailable", proc.stderr)

    def test_guarded_size(self):
        with self.assertRaises(ValueError):
            SOURCE.discover(b"A" * (SOURCE.MAX_INPUT + 1))


if __name__ == "__main__":
    unittest.main()
