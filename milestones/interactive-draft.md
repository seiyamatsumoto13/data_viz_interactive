# If America Had 1000 Coins

Seiya Matsumoto

## Goal

The goal of this project is to help users intuitively understand economic inequality in the United States by visualizing monetary distributions using 1,000 coins.

The original concept remains the same with the first proposal, but I increased the number of coins from 100 to 1,000 and expanded the topics to wealth groups, sex, and race/ethnicity.

Users can compare total monetary shares and relative average amounts per household or person to compare them equaly, as well as explore how these distributions have changed over time.

## Data Challenges

The current prototype uses actual data rather than mock data.

The data comes from two sources:
- Federal Reserve: Distributional Financial Accounts (DFA)
- U.S. Census Bureau: Current Population Survey Annual Social and Economic Supplement (CPS ASEC)

The challenge was that historical CPS data files have different formats and variable definitions depending on the year. I processed and standardized these datasets using Python and exported the results as JSON files.

## Walk Through

1. When users open the webpage, 1,000 coins appear across a map of the United States.
2. Users select one of three topics: Wealth Group, Sex, or Race/Ethnicity. The coins automatically move into groups and change colors according to the selected topic.
3. Users can switch between Total Share and Per Person to compare aggregate monetary distributions and relative average amounts across groups.
4. Users can select a year on the timeline to explore historical changes in these distributions. The coins dynamically rearrange themselves based on the selected year.

The visualization uses D3.js to animate the movement and distribution of the coins.

![Initial view](interactive-draft_image/initial.png)
![Wealth distribution](interactive-draft_image/wealth.png)
![Wealth distribution per person](interactive-draft_image/wealth_person.png)
![Sex distribution](interactive-draft_image/sex.png)
![Race and ethnicity distribution](interactive-draft_image/race:ethnicity.png)


## Questions

1. Is the distinction between Total Share and Per Person intuitive enough?
2. Does the animation help users understand economic inequality and its changes over time?
3. How could I improve the layout, readability, and separation of the coin groups?
