"""Calculate session rates from two aggregate periods. Read JSON on stdin only."""

import json
import sys
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP

REQUIRED = ("sessions", "sessions_with_cart_additions", "sessions_that_completed_checkout")


def count(value):
    if not isinstance(value, (int, str)) or not str(value).isascii() or not str(value).isdigit():
        raise ValueError("Expected a nonnegative whole count")
    return int(value)


def rates(row, previous=False):
    def key(metric):
        return "comparison_" + metric + "__previous_period" if previous else metric

    sessions, carts, purchases = (count(row[key(field)]) for field in REQUIRED)
    if sessions == 0:
        raise ValueError("A period without sessions has no comparable rate")
    # Count each event independently. A session can reach checkout directly.
    if max(carts, purchases) > sessions:
        raise ValueError("An event count exceeds its session denominator")
    return {"add_to_cart": Decimal(carts) * 100 / sessions,
            "purchase": Decimal(purchases) * 100 / sessions}


def format_rate(value):
    rounded = value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    return str(rounded if rounded else abs(rounded))


def compare(row):
    earlier, later = rates(row, True), rates(row)
    return {name: {"previous_pct": format_rate(earlier[name]),
                   "current_pct": format_rate(later[name]),
                   "change_pp": format_rate(later[name] - earlier[name])}
            for name in earlier}


def main():
    try:
        result = compare(json.load(sys.stdin))
    except (ValueError, InvalidOperation, KeyError, TypeError):
        sys.exit("Expected one complete ShopifyQL comparison row with valid session counts.")
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
