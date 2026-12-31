"""Compare like-for-like supplier quotes and calculate gross margins in COP."""

import argparse
import csv
import json
import sys
from collections import defaultdict
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path

COLUMNS = ['sku', 'retail_cop', 'supplier', 'cost_cop', 'edition', 'volume', 'packaging']
EXPECTED = {'edition': 'match', 'volume': 'match', 'packaging': 'sealed'}
ALLOWED = {
    'edition': {'match', 'mismatch', 'unknown'},
    'volume': {'match', 'mismatch', 'unknown'},
    'packaging': {'sealed', 'tester', 'unboxed', 'unknown'},
}


def load_quotes(stream):
    """One row per supplier quote, with the same retail price per SKU."""
    reader = csv.DictReader(stream, strict=True)
    if reader.fieldnames != COLUMNS:
        raise ValueError('Expected columns ' + ','.join(COLUMNS))
    groups = defaultdict(list)
    for row in reader:
        if None in row or any(not (value or '').strip() for value in row.values()):
            raise ValueError(f'Row {reader.line_num} has an extra or missing field')
        clean = {key: value.strip() for key, value in row.items()}
        for field in ['retail_cop', 'cost_cop']:
            value = clean[field]
            if not (value.isascii() and value.isdigit() and 0 < int(value) < 10**12):
                raise ValueError(f'Row {reader.line_num} needs positive whole COP in {field}')
            clean[field] = int(value)
        for field, choices in ALLOWED.items():
            if clean[field] not in choices:
                raise ValueError(f'Row {reader.line_num} has an unknown {field} flag')
        group = groups[clean['sku']]
        if group and group[0]['retail_cop'] != clean['retail_cop']:
            raise ValueError(f'Row {reader.line_num} has a conflicting retail price')
        group.append(clean)
    if not groups:
        raise ValueError('No quotes found')
    return groups


def margin(price, cost):
    percent = Decimal(price - cost) * 100 / price
    return str(percent.quantize(Decimal('0.1'), rounding=ROUND_HALF_UP))


def report(groups, discount=10):
    if type(discount) is not int or not 0 <= discount < 100:
        raise ValueError('Discount must be an integer from 0 through 99')
    rows = []
    for sku, quotes in sorted(groups.items()):
        reasons = []
        valid = {}
        for q in quotes:
            failed = [key for key, target in EXPECTED.items() if q[key] != target]
            if failed:
                reasons.append({'supplier': q['supplier'], 'check': failed})
                continue
            vendor = q['supplier']
            valid[vendor] = min(q['cost_cop'], valid.get(vendor, q['cost_cop']))

        base = quotes[0]['retail_cop']
        sale = int((Decimal(base) * (100 - discount) / 100).quantize(
            Decimal('1'), rounding=ROUND_HALF_UP))
        if not sale:
            raise ValueError('Discounted unit price would round to zero')
        record = dict(sku=sku, retail_cop=base, sale_cop=sale, rejected=reasons)
        if not valid:
            rows.append(dict(record, status='review', supplier=None))
            continue
        offers = sorted(valid.items(), key=lambda pair: (pair[1], pair[0]))
        vendor, cost = offers[0]
        gap = offers[1][1] - cost if len(offers) > 1 else None
        rows.append(dict(record, status='loss' if cost > sale else 'matched',
                         supplier=vendor, cost_cop=cost, gap_cop=gap,
                         gross_pct=margin(base, cost), promo_pct=margin(sale, cost)))
    return rows


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('csv_path', type=Path)
    parser.add_argument('--discount', type=int, default=10, help='Whole percent off')
    args = parser.parse_args()
    try:
        with args.csv_path.open(encoding='utf-8-sig', newline='') as stream:
            rows = report(load_quotes(stream), args.discount)
    except (OSError, ValueError, csv.Error) as exc:
        parser.error(str(exc))
    json.dump(rows, sys.stdout, ensure_ascii=False, indent=2)
    print()


if __name__ == '__main__':
    main()
