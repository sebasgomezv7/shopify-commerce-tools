import io
import unittest
from pathlib import Path
from sourcing import COLUMNS, load_quotes, report


def run_case(text, discount=10):
    with io.StringIO(','.join(COLUMNS) + '\n' + text) as stream:
        return report(load_quotes(stream), discount)


class SourcingTests(unittest.TestCase):
    def test_offline_scenarios_are_current(self):
        from build_scenarios import build
        actual = Path(__file__).with_name('scenarios.js').read_text(encoding='utf-8')
        self.assertEqual(actual, build())

    def test_example_file(self):
        with Path(__file__).with_name('quotes.csv').open() as stream:
            first, second, third = report(load_quotes(stream))
        self.assertEqual(first['supplier'], 'Studio B')
        self.assertEqual(first['gap_cop'], 14000)
        self.assertEqual(first['promo_pct'], '34.2')
        self.assertEqual(first['rejected'][0]['check'], ['volume'])
        self.assertEqual(second['status'], 'review')
        self.assertIsNone(second['supplier'])
        self.assertEqual(third['status'], 'loss')
        self.assertEqual(third['promo_pct'], '-2.6')
        self.assertIsNone(third['gap_cop'])

    def test_unknown_is_never_an_automatic_match(self):
        result = run_case('X,100,A,45,unknown,unknown,sealed')[0]
        self.assertEqual(result['rejected'][0]['check'], ['edition', 'volume'])
        self.assertNotIn('promo_pct', result)

    def test_spread_uses_distinct_suppliers(self):
        result = run_case('X,100,A,50,match,match,sealed\nX,100,A,45,match,match,sealed\n'
                          'X,100,B,70,match,match,sealed')[0]
        self.assertEqual(result['gap_cop'], 25)

    def test_ties_and_rounding(self):
        result = run_case('X,105,B,50,match,match,sealed\nX,105,A,50,match,match,sealed')[0]
        self.assertEqual((result['supplier'], result['sale_cop'], result['gap_cop']), ('A', 95, 0))

    def test_malformed_rows(self):
        for text in ['', 'X,120,A,50,match', 'X,100,A,40,match,match,open',
                     'X,100,A,-50,match,match,sealed', 'X,100,A,50,match,match,sealed,extra',
                     'X,120,A,50,match,match,sealed\nX,100,B,45,match,match,sealed']:
            with self.subTest(text=text), self.assertRaises(ValueError):
                run_case(text)

    def test_invalid_discount(self):
        for value in [-1, 100, 1.5]:
            with self.subTest(value=value), self.assertRaises(ValueError):
                run_case('X,100,A,45,match,match,sealed', value)


if __name__ == '__main__':
    unittest.main()
