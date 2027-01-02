"""Check the query visible in the offline lab against a real SQLite database."""
from pathlib import Path
import re
import sqlite3
import unittest


class BuyerQueryTest(unittest.TestCase):
    def test_eligible_buyers_counted_once(self):
        page = Path(__file__).with_name("restock-lab.html").read_text(encoding="utf-8")
        query = re.search(r'<pre tabindex="0">(.*?)</pre>', page, re.S).group(1)
        db = sqlite3.connect(":memory:")
        try:
            self.assertEqual(db.execute(query).fetchall(),
                             [('A', 3, 1, 33.33), ('B', 3, 2, 66.67)])
        finally:
            db.close()
