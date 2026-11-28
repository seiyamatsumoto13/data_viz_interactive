// Load SVG designs
const designs = {
    wealth: await d3.xml("images/topic1.svg"),
    sex: await d3.xml("images/topic2.svg"),
    race: await d3.xml("images/topic3.svg")
};

// Load datasets without using cached files
const datasets = {
    wealth: await d3.json("data/topic1.json", { cache: "no-store" }),
    sex: await d3.json("data/topic2.json", { cache: "no-store" }),
    race: await d3.json("data/topic3.json", { cache: "no-store" })
};

console.log("Loaded datasets:", datasets);

// Import the initial SVG
const svgNode = designs.wealth.documentElement;

d3.select("#chart")
    .node()
    .appendChild(svgNode);

const svg = d3.select(svgNode);

svg.attr("width", "100%")
    .style("height", "auto");

// Remove the original Symbol Sets and sample coin
svg.select("#_1_wealth_group")
    .selectAll(":scope > g:not([id]), :scope > use")
    .remove();

// Hide unnecessary initial elements
svg.select("#_1_wealth_group")
    .style("display", "none");

svg.select("#slider")
    .style("display", "none");

svg.select("#topic_line")
    .style("display", "none");

svg.select("#scale_line")
    .style("display", "none");

// Select the US map
const map = svg.select("#map").node();
const bounds = map.getBBox();

// Generate a random position inside the map
function randomPosition() {
    let x;
    let y;

    do {
        x = bounds.x + Math.random() * bounds.width;
        y = bounds.y + Math.random() * bounds.height;
    } while (!map.isPointInFill(new DOMPoint(x, y)));

    return { x, y };
}

// Generate exactly 1,000 coins
const coinCount = 1000;
const coinSize = 12;

const coins = d3.range(coinCount).map(id => ({
    id: id,
    ...randomPosition()
}));

// Create the dynamic coin layer
const coinLayer = svg.append("g")
    .attr("id", "dynamic_coins");

// Draw the original Illustrator coin 1,000 times
const coinElements = coinLayer.selectAll("use")
    .data(coins, d => d.id)
    .join("use")
    .attr("href", "#coin")
    .attr("width", coinSize)
    .attr("height", coinSize)
    .attr("x", d => d.x - coinSize / 2)
    .attr("y", d => d.y - coinSize / 2);

// Group colors: preserve the original coin artwork and its highlights.
const groupColors = {
    "Top 1%": "#e05451", "Next 9%": "#f4a68b",
    "Middle 40%": "#f6c144", "Bottom 50%": "#c49a6c",
    Male: "#35a990", Female: "#f1d047",
    Asian: "#f94414", White: "#d1e487", Hispanic: "#eeaa2b",
    Black: "#a59f2f", Other: "#bcbec0"
};
// Use inherited CSS variables so each SVG use can have its own colors.
const coinSymbol = svg.select("#coin");
coinSymbol.select(".cls-21").style("fill", "var(--coin-base, #feb122)");
coinSymbol.select(".cls-9").style("fill", "var(--coin-highlight, #ffc739)");
coinSymbol.select(".cls-2").style("stroke", "var(--coin-highlight, #ffc739)");
function updateCoinColors() {
    coinElements.interrupt("coin-color").transition("coin-color").duration(1200)
        .styleTween("--coin-base", function(d) {
            const from = this.style.getPropertyValue("--coin-base") || "#feb122";
            return d3.interpolateRgb(from, groupColors[d.group] || "#feb122");
        })
        .styleTween("--coin-highlight", function(d) {
            const from = this.style.getPropertyValue("--coin-highlight") || "#ffc739";
            const to = d3.interpolateRgb(groupColors[d.group] || "#feb122", "#ffffff")(0.30);
            return d3.interpolateRgb(from, to);
        });
}

// Confirm the number of coins
console.log("Number of coins:", coins.length);

// Create force simulation
const simulation = d3.forceSimulation(coins)
    .velocityDecay(0.6)
    .alphaDecay(0.012)
    .force("collision", d3.forceCollide(coinSize / 2 + 0.3)
        .strength(1)
        .iterations(8))
    .on("tick", () => {
        coinElements
            .attr("x", d => d.x - coinSize / 2)
            .attr("y", d => d.y - coinSize / 2);
    })
    .stop();

// Define wealth group destinations
const wealthPositions = {
    "Top 1%": {
        x: 520,
        y: 250,
        label: "value_top1"
    },
    "Next 9%": {
        x: 875,
        y: 325,
        label: "value_next9"
    },
    "Middle 40%": {
        x: 520,
        y: 515,
        label: "value_middle40"
    },
    "Bottom 50%": {
        x: 875,
        y: 570,
        label: "value_bottom50"
    }
};

// Move the existing wealth artwork and numbers with their cluster centers.
// Prepend a translation to preserve Illustrator's original transforms.
function shiftArtwork(selection, dx, dy) {
    selection.each(function() {
        const old = this.getAttribute("transform") || "";
        this.setAttribute("transform", `translate(${dx},${dy}) ${old}`.trim());
    });
}
const wealthOriginalCenters = {
    "Top 1%": [540, 270], "Next 9%": [850, 350],
    "Middle 40%": [540, 500], "Bottom 50%": [850, 550]
};
for (const [group, p] of Object.entries(wealthPositions)) {
    const [x, y] = wealthOriginalCenters[group];
    const suffix = p.label.replace("value_", "");
    shiftArtwork(svg.selectAll(`#${p.label}, #icon_${suffix}, #text_${suffix}`), p.x-x, p.y-y);
}

shiftArtwork(svg.selectAll("#icon_top1, #text_top1"), 0, 20);

// Replace Illustrator's individually positioned tspans with normal text.
// Fixed baselines leave room for the larger selected label and underline.
const navLabels = {
    topic1: { text: "Wealth Group", y: 214.22 },
    topic2: { text: "Sex", y: 248.22 },
    topic3: { text: "Race/Ethnicity", y: 282.22 },
    scale1: { text: "Total Share", y: 350.22 },
    scale2: { text: "Per Person", y: 384.22 }
};
for (const [id, item] of Object.entries(navLabels)) {
    svg.select(`#${id}`).attr("transform", null)
        .attr("x", 48.17).attr("y", item.y)
        .style("letter-spacing", "normal")
        .style("font-kerning", "normal")
        .style("font-size", "14pt").text(item.text);
}
function updateNavigation(ids, selected, lineId) {
    ids.forEach(id => svg.select(`#${id}`)
        .style("font-size", id === selected ? "16pt" : "14pt"));
    const label = svg.select(`#${selected}`).node();
    const box = label.getBBox();
    svg.select(`#${lineId}`).attr("transform", null)
        .attr("x1", box.x).attr("x2", box.x + box.width)
        .attr("y1", box.y + box.height + 3)
        .attr("y2", box.y + box.height + 3);
}
function updateTopicFont(selectedTopic) {
    updateNavigation(["topic1", "topic2", "topic3"], selectedTopic, "topic_line");
}
function updateScaleFont(selectedScale) {
    updateNavigation(["scale1", "scale2"], selectedScale, "scale_line");
}

// Allocate 1000 coins based on percentages
function allocateCoins(data, mode) {
    if (data.some(d => !Number.isFinite(d[mode]))) {
        throw new Error(`Missing or invalid ${mode} data`);
    }
    const groups = data.map(d => ({
        group: d.group,
        count: Math.floor(d[mode] * 10),
        remainder: (d[mode] * 10) % 1
    }));

    const remaining = coinCount -
        d3.sum(groups, d => d.count);

    const ranked = [...groups]
        .sort((a, b) => b.remainder - a.remainder);

    for (let i = 0; i < remaining; i++) {
        ranked[i].count++;
    }

    return groups;
}

let selectedYear = 2025;
let selectedMode = "group_share";
let activeTopic = null;
let movementTimer;
function moveCoins(delay = 1000) {
    clearTimeout(movementTimer);
    simulation.stop();
    movementTimer = setTimeout(() => {
        updateCoinColors();
        simulation
            .force("x", d3.forceX(d => d.targetX).strength(0.07))
            .force("y", d3.forceY(d => d.targetY).strength(0.07))
            .alpha(1).restart();
    }, delay);
}

// Display wealth distribution
function showWealth(animateLabels = true) {
    activeTopic = "wealth";
    selectedYear = nearestYear(selectedYear, availableYears[activeTopic]);
    updateModeNavigation();
    setTimelineEnabled(true);
    raceLayer.style("display", "none");
    updateTopicFont("topic1");
    // Hide Sex illustrations
    sexLayer.style("display", "none");

    // Reset navigation underline
    svg.select("#topic_line")
        .attr("transform", null);

    const data = datasets.wealth.filter(
        d => d.Date === `${selectedYear}:Q4`
    );

    if (data.length !== 4) {
        console.error("Wealth data not found:", data);
        return;
    }

    const groups = allocateCoins(data, selectedMode);

    // Show the wealth group
    svg.select("#_1_wealth_group")
        .style("display", null)
        .raise();

    // Fade in icons and group names
    if (animateLabels) {
    svg.selectAll(
        "#icon_top1, #icon_next9, #icon_middle40, #icon_bottom50, " +
        "#text_top1, #text_next9, #text_middle40, #text_bottom50"
    )
        .interrupt()
        .style("opacity", 0)
        .transition()
        .duration(1000)
        .style("opacity", 1);

    // Fade in numerical labels afterward
    svg.selectAll(
        "#value_top1, #value_next9, #value_middle40, #value_bottom50"
    )
        .interrupt()
        .style("opacity", 0)
        .transition()
        .delay(400)
        .duration(1000)
        .style("opacity", 1);

    }
    svg.select("#slider")
        .style("display", null);
    updateTimeline();

    svg.select("#topic_line")
        .style("display", null);

    svg.select("#scale_line")
        .style("display", null);

    // Assign destinations to individual coins
    let index = 0;

    groups.forEach(group => {
        const position = wealthPositions[group.group];

        for (let i = 0; i < group.count; i++) {
            coins[index].targetX = position.x + (Math.random() - 0.5) * 200;
            coins[index].targetY = position.y + (Math.random() - 0.5) * 10;
            coins[index].group = group.group;

            index++;
        }

        // Update numerical labels
        svg.select("#" + position.label)
            .select("tspan")
            .text(group.count);
    });

    moveCoins(animateLabels ? 1000 : 0);
}

// Activate Wealth Group navigation
svg.select("#topic1")
    .style("cursor", "pointer")
    .on("click", () => showWealth());



// Import topic2 Sex illustrations
const sexSource = designs.sex.documentElement;

const sexLayer = svg.append("g")
    .attr("id", "sex_layer");

const sexElementIds = [
    "icon_male",
    "icon_female",
    "text_male",
    "text_female",
    "value_male",
    "value_female"
];

sexElementIds.forEach(id => {
    const element = sexSource.querySelector("#" + id);

    if (element) {
        sexLayer.node().appendChild(
            element.cloneNode(true)
        );
    }
});

sexLayer.style("display", "none");

// // Fix Sex labels while preserving the original font
// sexLayer.select("#text_male")
//     .text("Male")
//     .style("fill", "#000000");

// sexLayer.select("#text_female")
//     .text("Female")
//     .style("fill", "#000000");

// Get the original font style from Topic 1
const originalLabel = d3.select("#text_top1");
const fontSource = originalLabel.select("tspan").node()
    || originalLabel.node();

const originalFont = window.getComputedStyle(fontSource);

// Apply the same font style to the Sex labels
sexLayer.select("#text_male")
    .text("Male")
    .style("font-family", originalFont.fontFamily)
    .style("font-size", originalFont.fontSize)
    .style("font-weight", originalFont.fontWeight)
    .style("font-style", originalFont.fontStyle)
    .style("fill", "#000000");

sexLayer.select("#text_female")
    .text("Female")
    .style("font-family", originalFont.fontFamily)
    .style("font-size", originalFont.fontSize)
    .style("font-weight", originalFont.fontWeight)
    .style("font-style", originalFont.fontStyle)
    .style("fill", "#000000");


// Define Sex group destinations
const sexPositions = {
    "Male": {
        x: 500,
        y: 400,
        label: "value_male"
    },
    "Female": {
        x: 900,
        y: 400,
        label: "value_female"
    }
};

// Display Sex distribution
function showSex(animateLabels = true) {
    activeTopic = "sex";
    selectedYear = nearestYear(selectedYear, availableYears[activeTopic]);
    updateModeNavigation();
    setTimelineEnabled(true);
    raceLayer.style("display", "none");
    updateTopicFont("topic2");
    const data = datasets.sex.filter(
        d => String(d.Date) === String(selectedYear)
    );

    if (data.length !== 2) {
        console.error("Sex data not found:", data);
        return;
    }

    const groups = allocateCoins(data, selectedMode);

    // Hide wealth illustrations
    svg.select("#_1_wealth_group")
        .style("display", "none");

    // Timeline uses the available earnings years.

    // Show Sex illustrations
    sexLayer
        .style("display", null)
        .raise();

    // Fade in icons and group names
    if (animateLabels) {
    sexLayer.selectAll(
        "#icon_male, #icon_female, " +
        "#text_male, #text_female"
    )
        .interrupt()
        .style("opacity", 0)
        .transition()
        .duration(500)
        .style("opacity", 1);

    // Fade in numerical labels
    sexLayer.selectAll(
        "#value_male, #value_female"
    )
        .interrupt()
        .style("opacity", 0)
        .transition()
        .delay(500)
        .duration(500)
        .style("opacity", 1);

    }
    // Assign new destinations
    let index = 0;

    groups.forEach(group => {
        const position = sexPositions[group.group];

        for (let i = 0; i < group.count; i++) {
            coins[index].targetX =
                position.x + (Math.random() - 0.5) * 100;

            coins[index].targetY =
                position.y + (Math.random() - 0.5) * 10;

            coins[index].group = group.group;

            index++;
        }

        // Update numerical labels
        sexLayer.select("#" + position.label)
            .select("tspan")
            .text(group.count);
    });

    // Move the navigation underline
    svg.select("#topic_line")
        .style("display", null);

    // Show Total Share underline
    svg.select("#scale_line")
        .style("display", null);

    moveCoins(animateLabels ? 1000 : 0);
}

// Activate Sex navigation
svg.select("#topic2")
    .style("cursor", "pointer")
    .on("click", () => showSex());


// Topic 3: import only the five names and five numerical labels.
const raceSource = designs.race.documentElement;
const raceLayer = svg.append("g").attr("id", "race_layer");
// Revised SVG IDs: the JSON uses Other, while the SVG uses others.
const racePositions = {
    Asian:    { x: 530, y: 225, suffix: "asian" },
    Black:    { x: 875, y: 455, suffix: "black" },
    Hispanic: { x: 515, y: 445, suffix: "hispanic" },
    White:    { x: 875, y: 210, suffix: "white" },
    Other:    { x: 690, y: 590, suffix: "others" }
};
const raceOriginalCenters = {
    Asian: [555, 285], Black: [840, 435], Hispanic: [555, 440],
    White: [850, 260], Other: [690, 555]
};
for (const [group, p] of Object.entries(racePositions)) {
    for (const [kind, prefix] of [["name", "text"], ["value", "value"]]) {
        const id = `${prefix}_${p.suffix}`;
        const source = raceSource.querySelector("#" + id);
        if (!source) throw new Error(`Missing race SVG element: ${id}`);
        const clone = source.cloneNode(true);
        clone.id = `race_${kind}_${group.toLowerCase()}`;
        // Outlined names retain their original paths and positions.
        for (const el of [clone, ...clone.querySelectorAll("*")]) {
            el.removeAttribute("class");
        }
        raceLayer.node().appendChild(clone);
        if (kind === "name") {
            const [x, y] = raceOriginalCenters[group];
            shiftArtwork(d3.select(clone), p.x-x, p.y-y);
            // Align selected names vertically with their numerical labels.
            if (["Hispanic", "Black", "Other"].includes(group)) {
                const box = clone.getBBox();
                const matrix = raceLayer.node().getCTM().inverse().multiply(clone.getCTM());
                const center = new DOMPoint(box.x + box.width / 2, box.y + box.height / 2).matrixTransform(matrix);
                shiftArtwork(d3.select(clone), group === "Other" ? -35 : 0, p.y - center.y + (group === "Other" ? 35 : 0));
            }
        }
        if (kind === "value") {
            d3.select(clone).attr("transform", null).attr("x", p.x).attr("y", p.y)
                .attr("text-anchor", "middle").attr("dominant-baseline", "central")
                .style("font-family", "Kavivanar-Regular, Kavivanar, cursive")
                .style("font-size", "48px").style("fill", "black").text("");
        }
    }
}
raceLayer.style("display", "none");

function showRace(animateLabels = true) {
    activeTopic = "race";
    selectedYear = nearestYear(selectedYear, availableYears[activeTopic]);
    updateModeNavigation();
    setTimelineEnabled(true);
    const data = datasets.race.filter(d => String(d.Date) === String(selectedYear));
    if (data.length !== 5) {
        console.error("Race data not found:", data);
        return;
    }
    const groups = allocateCoins(data, selectedMode);
    svg.select("#_1_wealth_group").style("display", "none");
    sexLayer.style("display", "none");
    raceLayer.style("display", null).raise();
    updateTopicFont("topic3");
    svg.select("#topic_line").style("display", null);
    svg.select("#scale_line").style("display", null);
    let index = 0;
    groups.forEach(group => {
        const p = racePositions[group.group];
        for (let i = 0; i < group.count; i++) {
            coins[index].targetX = p.x + (Math.random() - 0.5) * (group.group === "White" ? 200 : 70);
            coins[index].targetY = p.y + (Math.random() - 0.5) * 10;
            coins[index].group = group.group;
            index++;
        }
        raceLayer.select(`#race_value_${group.group.toLowerCase()}`).text(group.count);
    });
    if (animateLabels) {
    raceLayer.selectAll('[id^="race_name_"]').interrupt().style("opacity", 0)
        .transition().duration(500).style("opacity", 1);
    raceLayer.selectAll('[id^="race_value_"]').interrupt().style("opacity", 0)
        .transition().delay(500).duration(500).style("opacity", 1);
    }
    moveCoins(animateLabels ? 1000 : 0);
}
svg.select("#topic3").style("cursor", "pointer").on("click", () => showRace());

// Shared timeline: wealth uses Q4; earnings use available annual records.
const availableYears = Object.fromEntries(Object.entries(datasets).map(([topic, rows]) => {
    const years = rows.filter(d => topic !== "wealth" || /:Q4$/.test(String(d.Date)))
        .map(d => Number(String(d.Date).split(":")[0]))
        .filter(year => Number.isFinite(year) && year >= 1990 && year <= 2025 && year % 5 === 0);
    return [topic, [...new Set(years)].sort((a, b) => a - b)];
}));
function nearestYear(year, years) {
    return years.reduce((best, candidate) =>
        Math.abs(candidate - year) < Math.abs(best - year) ? candidate : best, years[0]);
}
const timeline = svg.select("#slider");
const timelineLine = timeline.select("#line");
const x1 = +timelineLine.attr("x1"), x2 = +timelineLine.attr("x2");
const y = +timelineLine.attr("y1");
const yearScale = d3.scaleLinear().domain([1990, 2025]).range([x1, x2]).clamp(true);
timeline.select("#dots").style("display", "none");
timeline.selectAll("circle.year-tick").data(d3.range(1990, 2026, 5)).join("circle")
    .attr("class", "year-tick").attr("cx", yearScale).attr("cy", y).attr("r", 2.5);
const yearHandle = timeline.append("circle").attr("r", 5).attr("cy", y).style("fill", "black");
const yearLabel = timeline.append("text").attr("y", y + 25).attr("text-anchor", "middle")
    .style("font-size", "14px").style("fill", "black");
function updateTimeline() {
    const years = availableYears[activeTopic] || [];
    timeline.selectAll("circle.year-tick")
        .style("fill", d => years.includes(d) ? "black" : "#cccccc");
    timeline.selectAll("#years text").each(function() {
        const label = d3.select(this);
        const color = years.includes(Number(label.text().trim())) ? "black" : "#aaaaaa";
        label.style("fill", color);
        label.selectAll("tspan").style("fill", color);
    });
    yearHandle.attr("cx", yearScale(selectedYear));
    yearLabel.attr("x", yearScale(selectedYear)).text(selectedYear)
        .style("display", selectedYear % 5 === 0 ? "none" : null);
}
function selectYear(x) {
    if (!activeTopic) return;
    const years = availableYears[activeTopic];
    if (years.length < 2) return;
    const requestedYear = yearScale.invert(x);
    if (requestedYear < years[0] - 0.5 || requestedYear > years[years.length - 1] + 0.5) return;
    const year = nearestYear(requestedYear, years);
    if (year === selectedYear) return;
    selectedYear = year;
    if (activeTopic === "wealth") showWealth(false);
    else if (activeTopic === "sex") showSex(false);
    else if (activeTopic === "race") showRace(false);
}
timeline.append("rect").attr("x", x1 - 10).attr("y", y - 24)
    .attr("width", x2 - x1 + 20).attr("height", 40).style("fill", "transparent")
    .style("cursor", "pointer")
    .on("click", event => selectYear(d3.pointer(event, timeline.node())[0]))
    .call(d3.drag().container(() => timeline.node()).on("start drag", event => selectYear(event.x)));
updateTimeline();

updateScaleFont("scale1");

// Total Share / Per Person navigation
function updateModeNavigation() {
    updateScaleFont(selectedMode === "group_share" ? "scale1" : "scale2");
    svg.select("#scale_line").style("display", null);
}
function setMode(mode) {
    if (selectedMode === mode) return;
    selectedMode = mode;
    updateModeNavigation();
    if (activeTopic === "wealth") showWealth(false);
    else if (activeTopic === "sex") showSex(false);
    else if (activeTopic === "race") showRace(false);
}
svg.select("#scale1").style("cursor", "pointer").on("click", () => setMode("group_share"));
svg.select("#scale2").style("cursor", "pointer").on("click", () => setMode("average_share"));



function setTimelineEnabled(enabled) {
    const interactive = enabled && (availableYears[activeTopic] || []).length > 1;
    timeline.style("display", null).style("opacity", interactive ? 1 : 0.35)
        .style("pointer-events", interactive ? null : "none");
    updateTimeline();
}
setTimelineEnabled(false);
