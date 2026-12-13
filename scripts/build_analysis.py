#!/usr/bin/env python3
"""Build the static, reproducible Q1-Q3 analysis used by the site."""

import csv
import json
from collections import defaultdict
from decimal import Decimal
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "data" / "college_town_home_sales.csv"
OUTPUT = ROOT / "data" / "college_town_home_sales_analysis.json"
VALID_PRICE_MIN = 10_000
VALID_PRICE_MAX = 5_000_000


def median(values):
    ordered = sorted(values)
    middle = len(ordered) // 2
    if len(ordered) % 2:
        return Decimal(ordered[middle])
    return (Decimal(ordered[middle - 1]) + Decimal(ordered[middle])) / 2


def competition_ranks(values):
    return {
        key: 1 + sum(other > value for other in values.values())
        for key, value in values.items()
    }


def main():
    prices_by_city = defaultdict(list)
    universities = set()
    listing_ids = set()
    total_sales = 0

    with SOURCE.open(newline="", encoding="utf-8-sig") as source:
        reader = csv.DictReader(source)
        required = {"listing_id", "city", "state", "sale_price", "university"}
        missing_columns = required - set(reader.fieldnames or [])
        if missing_columns:
            raise ValueError(f"CSV is missing required columns: {', '.join(sorted(missing_columns))}")

        for row_number, row in enumerate(reader, start=2):
            listing_id = row["listing_id"].strip()
            city = row["city"].strip()
            state = row["state"].strip()
            university = row["university"].strip()
            raw_price = row["sale_price"].strip()
            if not all((listing_id, city, state, university, raw_price)):
                raise ValueError(f"Missing required analysis value on CSV row {row_number}")
            if listing_id in listing_ids:
                raise ValueError(f"Duplicate listing_id on CSV row {row_number}: {listing_id}")
            listing_ids.add(listing_id)
            try:
                price = int(raw_price)
            except ValueError as error:
                raise ValueError(f"Invalid sale_price on CSV row {row_number}: {raw_price}") from error

            prices_by_city[(city, state)].append(price)
            universities.add(university)
            total_sales += 1

    all_means = {
        key: Decimal(sum(prices)) / len(prices)
        for key, prices in prices_by_city.items()
    }
    valid_prices = {
        key: [price for price in prices if VALID_PRICE_MIN <= price <= VALID_PRICE_MAX]
        for key, prices in prices_by_city.items()
    }
    valid_means = {
        key: Decimal(sum(prices)) / len(prices)
        for key, prices in valid_prices.items()
    }
    all_ranks = competition_ranks(all_means)
    valid_ranks = competition_ranks(valid_means)
    all_valid_prices = [
        price
        for prices in prices_by_city.values()
        for price in prices
        if VALID_PRICE_MIN <= price <= VALID_PRICE_MAX
    ]

    cities = []
    for key, prices in prices_by_city.items():
        city, state = key
        valid = valid_prices[key]
        all_median = median(prices)
        mean = all_means[key]
        gap_percent = (mean - all_median) / all_median * 100
        below_valid_count = sum(price < VALID_PRICE_MIN for price in prices)
        above_valid_count = sum(price > VALID_PRICE_MAX for price in prices)
        cities.append(
            {
                "city": city,
                "state": state,
                "label": f"{city}, {state}",
                "sales": len(prices),
                "valid_sales": len(valid),
                "q1_median_valid": float(median(valid)),
                "q2_mean_all": round(float(mean), 2),
                "q2_median_all": float(all_median),
                "q2_gap_percent": round(float(gap_percent), 6),
                "q2_below_valid_count": below_valid_count,
                "q2_above_valid_count": above_valid_count,
                "q2_max_price": max(prices),
                "q3_mean_all": round(float(mean), 2),
                "q3_mean_valid": round(float(valid_means[key]), 2),
                "q3_rank_all": all_ranks[key],
                "q3_rank_valid": valid_ranks[key],
                "q3_rank_change": valid_ranks[key] - all_ranks[key],
            }
        )

    cities.sort(key=lambda item: (-item["q1_median_valid"], item["label"]))
    result = {
        "definitions": {
            "valid_price_min": VALID_PRICE_MIN,
            "valid_price_max": VALID_PRICE_MAX,
            "city_grouping": "city and state together",
            "row_identity": "listing_id; no address-based deduplication",
            "q2": "all rows, including prices outside the standard valid-price range",
            "rank_method": "competition ranking, rank 1 is highest; tied values share rank",
        },
        "overview": {
            "total_sales": total_sales,
            "median_valid_sale_price": float(median(all_valid_prices)),
            "cities": len(prices_by_city),
            "campus_areas": len(universities),
        },
        "cities": cities,
    }
    OUTPUT.write_text(json.dumps(result, indent=2, ensure_ascii=True) + "\n", encoding="utf-8")
    print(f"Wrote {OUTPUT.relative_to(ROOT)} from {total_sales:,} sales across {len(cities)} cities.")


if __name__ == "__main__":
    main()
