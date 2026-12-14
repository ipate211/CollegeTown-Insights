#!/usr/bin/env python3
"""Build the static, reproducible Q1-Q10 analysis data used by the site."""

import csv
import json
from collections import defaultdict
from datetime import date
from decimal import Decimal, InvalidOperation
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


def parse_date(value, column, row_number):
    raw = value.strip()
    if not raw:
        return None
    try:
        return date.fromisoformat(raw)
    except ValueError as error:
        raise ValueError(f"Invalid {column} on CSV row {row_number}: {raw}") from error


def parse_decimal(value, column, row_number):
    raw = value.strip()
    if not raw:
        return None
    try:
        number = Decimal(raw)
    except InvalidOperation as error:
        raise ValueError(f"Invalid {column} on CSV row {row_number}: {raw}") from error
    if not number.is_finite():
        raise ValueError(f"Invalid {column} on CSV row {row_number}: {raw}")
    return number


def main():
    prices_by_city = defaultdict(list)
    prices_by_campus_year = defaultdict(list)
    days_on_market_by_campus = defaultdict(list)
    tax_totals_by_campus = defaultdict(lambda: {"tax": Decimal(0), "price": 0, "count": 0})
    interactive_sales = []
    universities = set()
    listing_ids = set()
    total_sales = 0

    with SOURCE.open(newline="", encoding="utf-8-sig") as source:
        reader = csv.DictReader(source)
        required = {
            "listing_id",
            "city",
            "state",
            "sale_price",
            "sale_date",
            "list_date",
            "contract_date",
            "tax_annual_amount",
            "university",
            "beds",
            "miles_to_campus",
            "latitude",
            "longitude",
            "living_area_sqft",
            "has_basement",
        }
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

            sale_date = parse_date(row["sale_date"], "sale_date", row_number)
            list_date = parse_date(row["list_date"], "list_date", row_number)
            contract_date = parse_date(row["contract_date"], "contract_date", row_number)
            bedrooms_raw = row["beds"].strip()
            if not bedrooms_raw:
                raise ValueError(f"Missing beds on CSV row {row_number}")
            try:
                bedrooms = int(bedrooms_raw)
            except ValueError as error:
                raise ValueError(f"Invalid beds on CSV row {row_number}: {bedrooms_raw}") from error
            miles_to_campus = parse_decimal(row["miles_to_campus"], "miles_to_campus", row_number)
            latitude = parse_decimal(row["latitude"], "latitude", row_number)
            longitude = parse_decimal(row["longitude"], "longitude", row_number)
            if latitude is None or longitude is None:
                raise ValueError(f"Missing coordinates on CSV row {row_number}")
            living_area_raw = row["living_area_sqft"].strip()
            try:
                living_area = int(living_area_raw) if living_area_raw else None
            except ValueError as error:
                raise ValueError(f"Invalid living_area_sqft on CSV row {row_number}: {living_area_raw}") from error
            basement_raw = row["has_basement"].strip()
            if basement_raw not in ("", "0", "1"):
                raise ValueError(f"Invalid has_basement on CSV row {row_number}: {basement_raw}")
            interactive_sales.append(
                [
                    city,
                    state,
                    university,
                    price,
                    bedrooms,
                    list_date.isoformat() if list_date else None,
                    contract_date.isoformat() if contract_date else None,
                    sale_date.isoformat() if sale_date else None,
                    float(miles_to_campus) if miles_to_campus is not None else None,
                    float(living_area) if living_area is not None else None,
                    float(latitude),
                    float(longitude),
                    int(basement_raw) if basement_raw else None,
                ]
            )
            valid_price = VALID_PRICE_MIN <= price <= VALID_PRICE_MAX
            if valid_price and sale_date and sale_date.year in (2024, 2025):
                prices_by_campus_year[(university, sale_date.year)].append(price)
            if valid_price and list_date and contract_date:
                duration = (contract_date - list_date).days
                if duration >= 0:
                    days_on_market_by_campus[university].append(duration)

            tax_amount = parse_decimal(row["tax_annual_amount"], "tax_annual_amount", row_number)
            if (
                valid_price
                and tax_amount is not None
                and tax_amount > 0
                and tax_amount < Decimal(price) / 10
            ):
                totals = tax_totals_by_campus[university]
                totals["tax"] += tax_amount
                totals["price"] += price
                totals["count"] += 1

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
    campus_areas = []
    for university in sorted(universities):
        median_2024 = prices_by_campus_year[(university, 2024)]
        median_2025 = prices_by_campus_year[(university, 2025)]
        median_2024 = median(median_2024) if median_2024 else None
        median_2025 = median(median_2025) if median_2025 else None
        percent_change = None
        if median_2024 is not None and median_2025 is not None and median_2024 != 0:
            percent_change = (median_2025 - median_2024) / median_2024 * 100

        days = days_on_market_by_campus[university]
        tax_totals = tax_totals_by_campus[university]
        tax_burden = None
        if tax_totals["price"]:
            tax_burden = tax_totals["tax"] / tax_totals["price"] * 100
        campus_areas.append(
            {
                "university": university,
                "q4_median_2024": float(median_2024) if median_2024 is not None else None,
                "q4_median_2025": float(median_2025) if median_2025 is not None else None,
                "q4_valid_sales_2024": len(prices_by_campus_year[(university, 2024)]),
                "q4_valid_sales_2025": len(prices_by_campus_year[(university, 2025)]),
                "q4_percent_change": float(percent_change) if percent_change is not None else None,
                "q5_median_days": float(median(days)) if days else None,
                "q5_eligible_sales": len(days),
                "q6_eligible_records": tax_totals["count"],
                "q6_tax_total": float(tax_totals["tax"]),
                "q6_sale_price_total": tax_totals["price"],
                "q6_tax_burden_percent": float(tax_burden) if tax_burden is not None else None,
            }
        )

    result = {
        "definitions": {
            "valid_price_min": VALID_PRICE_MIN,
            "valid_price_max": VALID_PRICE_MAX,
            "city_grouping": "city and state together",
            "row_identity": "listing_id; no address-based deduplication",
            "q2": "all rows, including prices outside the standard valid-price range",
            "rank_method": "competition ranking, rank 1 is highest; tied values share rank",
            "q4": "sale_date year; valid prices from $10,000 to $5,000,000 inclusive; percent change is (2025 median - 2024 median) / 2024 median * 100",
            "q5": "contract_date minus list_date in whole days; valid-price sales with both valid dates and nonnegative duration; zero-day durations are retained",
            "q6": "eligible rows have valid prices and tax_annual_amount > 0 and < 10% of that row's sale_price; burden is sum of eligible taxes / sum of eligible sale prices * 100",
            "interactive_sales_fields": [
                "city",
                "state",
                "university",
                "sale_price",
                "beds",
                "list_date",
                "contract_date",
                "sale_date",
                "miles_to_campus",
                "living_area_sqft",
                "latitude",
                "longitude",
                "has_basement",
            ],
            "q7": "city/state median sale price and count for the selected exact bedroom count; sale prices from $10,000 to $5,000,000 inclusive",
            "q8": "city/state median nonnegative contract_date minus list_date in the selected inclusive price range and standard valid-price range",
            "q9": "monthly sale_date counts for the selected city/state and year; all prices are included",
            "q10": "selected campus area, inclusive maximum budget, and minimum beds; only standard valid-price sales are eligible and only valid distances contribute to the median",
            "explore": "interactive filters use source city, state, university, sale_date year, beds, sale_price, living_area_sqft, and has_basement; sale prices are restricted to $10,000–$5,000,000 inclusive; blank basement values remain unknown; map coordinates are city mean latitude and longitude",
        },
        "overview": {
            "total_sales": total_sales,
            "median_valid_sale_price": float(median(all_valid_prices)),
            "cities": len(prices_by_city),
            "campus_areas": len(universities),
        },
        "cities": cities,
        "campus_areas": campus_areas,
    }
    summary = json.dumps(result, indent=2, ensure_ascii=True)
    compact_rows = ",\n".join(
        f"    {json.dumps(row, separators=(',', ':'), ensure_ascii=True)}"
        for row in interactive_sales
    )
    output = f'{summary[:-2]},\n  "interactive_sales": [\n{compact_rows}\n  ]\n}}\n'
    OUTPUT.write_text(output, encoding="utf-8")
    print(f"Wrote {OUTPUT.relative_to(ROOT)} from {total_sales:,} sales across {len(cities)} cities.")


if __name__ == "__main__":
    main()
