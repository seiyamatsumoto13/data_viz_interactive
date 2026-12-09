# data_viz_interactive
Interactive Data Visualization Project — CAPP 30239

# If America Had 1000 Coins

Seiya Matsumoto

## Description

This interactive visualization explores economic inequality in the United States using 1,000 coins to represent the distribution of money. Viewers can explore household net worth by wealth group and personal earnings by sex and race/ethnicity.

Total Share compares the combined monetary amounts of each group. Per Person compares group averages, normalized across groups, rather than their shares of total wealth or earnings. For wealth, the averages are per household. The timeline and historical trend chart show how these distributions have changed over time.

The goal is to make economic inequality easier to understand through a simple visual representation and interactive comparisons.

[View the interactive visualization](https://seiyamatsumoto13.github.io/data_viz_interactive/)

![Screenshot of the interactive visualization](images/screenshot.png)

## Data Sources

- Federal Reserve, [Distributional Financial Accounts (DFA)](https://www.federalreserve.gov/releases/z1/dataviz/dfa/) — household net worth, fourth-quarter observations at five-year intervals, 1990–2025.
- U.S. Census Bureau, [Current Population Survey — Annual Social and Economic Supplement (CPS ASEC)](https://www.census.gov/data/datasets/time-series/demo/cps/cps-asec.html) — personal earnings by sex and race/ethnicity, five-year intervals, 2000–2025.

## Project Structure

- `index.html`: webpage entry point.
- `style.css`: webpage styling.
- `js/`: D3.js visualization and interaction code.
- `images/`: SVG artwork and project screenshot.
- `data/`: processed JSON datasets and coin sound.
- `scripts/`: Python data preparation code.

## Running Locally

From the project directory, run `python3 -m http.server 8000` and open http://localhost:8000/ in a browser.

## Development Notes

The visual elements were designed in Adobe Illustrator, the data was prepared in Python, and the interactive visualization was implemented using JavaScript and D3.js. Feedback from peers, an instractor, and the project fair informed improvements to introduction, navigation, tooltips, and the opening animation.

## Sound Credit

- Coin sound: [Coin_Misc_06](https://freesound.org/people/Valenspire/sounds/699535/)
- Creator: Valenspire
- Source: Freesound
- License: [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)
