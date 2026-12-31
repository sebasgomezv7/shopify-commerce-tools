"""Independent fixtures only. No store data is needed to run these tests."""

import unittest
from funnel import compare


def sample():
    return {
        "sessions": "300",
        "sessions_with_cart_additions": "30",
        "sessions_that_completed_checkout": "5",
        "comparison_sessions__previous_period": "120",
        "comparison_sessions_with_cart_additions__previous_period": "8",
        "comparison_sessions_that_completed_checkout__previous_period": "1",
    }


class FunnelTest(unittest.TestCase):
    def test_rates_use_each_periods_own_denominator(self):
        self.assertEqual(compare(sample())["add_to_cart"],
                         dict(previous_pct="6.67", current_pct="10.00", change_pp="3.33"))

    def test_change_precedes_rounding(self):
        # 1.67 minus 0.83 would give 0.84. Subtracting exact rates gives 0.83.
        self.assertEqual(compare(sample())["purchase"]["change_pp"], "0.83")

    def test_purchase_does_not_require_a_cart_event_in_the_same_session(self):
        row = sample()
        row["sessions_with_cart_additions"] = 0
        self.assertEqual(compare(row)["purchase"]["current_pct"], "1.67")

    def test_incomplete_and_inconsistent_counts_are_rejected(self):
        for value in ["", 0, True, -2, "2.5", 29, None]:
            with self.subTest(value=value), self.assertRaises(ValueError):
                compare(dict(sample(), sessions=value))
        with self.assertRaises(KeyError):
            compare({})

    def test_output_contains_no_counts_or_unrequested_fields(self):
        result = compare(dict(sample(), unused="private"))
        self.assertEqual(set(result), {"add_to_cart", "purchase"})
        for rates in result.values():
            self.assertEqual(set(rates), {"current_pct", "previous_pct", "change_pp"})


if __name__ == "__main__":
    unittest.main()
