import gzip
import numpy as np
import pandas as pd
from pathlib import Path

# File paths
BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BASE_DIR / "data"

# Load wealth data
df = pd.read_csv(
    DATA_DIR / "dfa-networth-levels.csv",
    usecols=["Date", "Category", "Net worth"]
)

# Rename and combine wealth groups
group_mapping = {
    "TopPt1": "Top 1%",
    "RemainingTop1": "Top 1%",
    "Next9": "Next 9%",
    "Next40": "Middle 40%",
    "Bottom50": "Bottom 50%"
}

df["group"] = df["Category"].map(group_mapping)

# Aggregate net worth by date and group
wealth = (
    df.groupby(["Date", "group"])["Net worth"]
    .sum()
    .reset_index()
)

# Task 1: Share of total wealth
wealth["group_share"] = (
    wealth["Net worth"]
    / wealth.groupby("Date")["Net worth"].transform("sum")
    * 100
)

# Household proportions
household_shares = {
    "Top 1%": 0.01,
    "Next 9%": 0.09,
    "Middle 40%": 0.40,
    "Bottom 50%": 0.50
}

wealth["household_share"] = wealth["group"].map(
    household_shares
)

# Relative average household wealth
wealth["relative_average"] = (
    wealth["group_share"] / wealth["household_share"]
)

# Task 2: Normalize average wealth to percentages
wealth["average_share"] = (
    wealth["relative_average"]
    / wealth.groupby("Date")["relative_average"].transform("sum")
    * 100
)

# Select columns for visualization
wealth = wealth[
    ["Date", "group", "group_share", "average_share"]
]

# Export JSON
wealth.to_json(
    DATA_DIR / "topic1.json",
    orient="records",
    indent=2
)

# CPS ASEC survey files and corresponding earnings years
CPS_FILES = {
    2000: "mar01supp.dat.gz",
    2005: "asec2006_pubuse.pub.gz",
    2010: "asec2011_pubuse.dat.gz",
    2015: "asec2016_pubuse_v3.dat.gz",
    2020: "pppub21.csv",
    2025: "pppub26.csv",
}

CPS_COLUMNS = ["A_SEX", "PEHSPNON", "PRDTRACE", "PEARNVAL", "MARSUPWT"]

# Census data dictionaries: (one-based starting position, field width).
# 2001: https://cps.ipums.org/cps/resources/codebooks/cpsmar01.pdf
# 2006: https://cps.ipums.org/cps/resources/codebooks/cpsmar06.pdf
# 2011: https://cps.ipums.org/cps/resources/codebooks/cpsmar11.pdf
# 2016: https://ceprdata.s3.amazonaws.com/data/cps/CPS_March_Data_Dictionary_2016.pdf
LAYOUTS = {
    2000: [(20, 1), (27, 2), (25, 1), (448, 8), (66, 8)],
    2005: [(20, 1), (27, 1), (24, 2), (448, 8), (66, 8)],
    2010: [(24, 1), (31, 1), (27, 2), (588, 8), (155, 8)],
    2015: [(24, 1), (31, 1), (27, 2), (588, 8), (155, 8)],
}


def read_historical_cps(filename, year):
    layout = LAYOUTS[year]
    records = []
    with gzip.open(DATA_DIR / filename, "rt", encoding="ascii") as source:
        for line_number, line in enumerate(source, 1):
            # Record type 3 is a person; 1 and 2 are household/family.
            if not line.strip() or line[0] in "12":
                continue
            if line[0] != "3":
                raise ValueError(f"{filename}:{line_number}: unknown record type")
            try:
                records.append([int(line[start-1:start-1+width])
                                for start, width in layout])
            except ValueError as exc:
                raise ValueError(f"{filename}:{line_number}: invalid person record") from exc
    df = pd.DataFrame(records, columns=CPS_COLUMNS)
    if df.empty:
        raise ValueError(f"{filename}: no person records found")
    if year == 2000:
        # A-REORGN 1–7: Hispanic; 8–10: other/unknown origin.
        # A-RACE 4 includes Asian AND Pacific Islander in this survey.
        if not df["PEHSPNON"].between(1, 10).all():
            raise ValueError(f"{filename}: unexpected origin codes")
        df["PEHSPNON"] = np.where(df["PEHSPNON"] <= 7, 1, 2)
    if not df["A_SEX"].isin([1, 2]).all() or not df["PEHSPNON"].isin([1, 2]).all():
        raise ValueError(f"{filename}: invalid demographic codes")
    max_race = {2000: 4, 2005: 21, 2010: 21, 2015: 26}[year]
    if not df["PRDTRACE"].between(1, max_race).all():
        raise ValueError(f"{filename}: invalid race codes")
    print(f"  Parsed {len(df):,} person records")
    return df


def load_cps(filename, year):
    if filename.endswith(".gz"):
        df_cps = read_historical_cps(filename, year)
    else:
        df_cps = pd.read_csv(DATA_DIR / filename, usecols=CPS_COLUMNS)

    # Keep people with positive earnings and valid weights
    df_cps = df_cps[
        (df_cps["PEARNVAL"] > 0)
        & (df_cps["MARSUPWT"] > 0)
    ].copy()

    # Calculate weighted earnings
    df_cps["weighted_earnings"] = (
        df_cps["PEARNVAL"] * df_cps["MARSUPWT"]
    )

    # Gender classification
    gender_mapping = {
        1: "Male",
        2: "Female"
    }

    df_cps["gender"] = df_cps["A_SEX"].map(
        gender_mapping
    )

    # Race and ethnicity classification
    conditions = [
        df_cps["PEHSPNON"] == 1,
        (df_cps["PRDTRACE"] == 1)
        & (df_cps["PEHSPNON"] == 2),
        (df_cps["PRDTRACE"] == 2)
        & (df_cps["PEHSPNON"] == 2),
        (df_cps["PRDTRACE"] == 4)
        & (df_cps["PEHSPNON"] == 2)
    ]

    choices = [
        "Hispanic",
        "White",
        "Black",
        "Asian"
    ]

    df_cps["race"] = np.select(
        conditions,
        choices,
        default="Other"
    )
    return df_cps


def calculate_earnings_shares(df, group_column, year):

    # Aggregate earnings and population weights
    summary = (
        df.groupby(group_column)
        .agg(
            total_earnings=("weighted_earnings", "sum"),
            population=("MARSUPWT", "sum")
        )
        .reset_index()
    )

    # Task 1: Share of total earnings
    summary["group_share"] = (
        summary["total_earnings"]
        / summary["total_earnings"].sum()
        * 100
    )

    # Calculate weighted average earnings
    summary["average_earnings"] = (
        summary["total_earnings"]
        / summary["population"]
    )

    # Task 2: Normalize average earnings to percentages
    summary["average_share"] = (
        summary["average_earnings"]
        / summary["average_earnings"].sum()
        * 100
    )

    # Population share
    summary["population_share"] = (
        summary["population"]
        / summary["population"].sum()
        * 100
    )

    # Standardize column names
    summary = summary.rename(
        columns={group_column: "group"}
    )

    summary["Date"] = str(year)

    return summary[
        [
            "Date",
            "group",
            "population_share",
            "group_share",
            "average_share",
            "average_earnings"
        ]
    ]

# Generate both topics for each earnings year
gender_results = []
race_results = []

for year, filename in CPS_FILES.items():
    print(f"Processing {filename}: earnings year {year}")
    df_cps = load_cps(filename, year)
    gender_results.append(calculate_earnings_shares(df_cps, "gender", year))
    race_results.append(calculate_earnings_shares(df_cps, "race", year))

gender = pd.concat(gender_results, ignore_index=True)
race = pd.concat(race_results, ignore_index=True)

# Check that each year has the expected groups and shares sum to 100
for name, result, expected in [
    ("Sex", gender, {"Male", "Female"}),
    ("Race and ethnicity", race, {"Asian", "Black", "Hispanic", "Other", "White"})
]:
    for year, rows in result.groupby("Date"):
        if set(rows["group"]) != expected:
            raise ValueError(f"{name}, {year}: unexpected groups")
        if not np.allclose(
            rows[["population_share", "group_share", "average_share"]].sum(), 100
        ):
            raise ValueError(f"{name}, {year}: shares do not sum to 100")
    print(f"\n{name}:")
    print(result.to_string(index=False))
    print("\nPercentage checks by year:")
    print(result.groupby("Date")[["group_share", "average_share"]].sum())

gender.to_json(DATA_DIR / "topic2.json", orient="records", indent=2)
race.to_json(DATA_DIR / "topic3.json", orient="records", indent=2)
