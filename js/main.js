// -----------------------------------------------------------------------------
// 1. Animation settings and initial setup
// -----------------------------------------------------------------------------
// Animation settings (milliseconds). Adjust these to taste.
const timing = {
    title: 300, titleFade: 600,
    map: 600, mapFade: 900,
    introduction: 2000, introFade: 900,
    introNavFade: 500, navActivateFade: 750,
    summaryDelay: 200, summaryFade: 800, summaryExitFade: 600,
    summaryOpacity: 0.50,
    introExit: 300, introExitFade: 500,
    coinStart: 1200, coinSpread: 2700, coinFade: 1350,
    groups: 5000, movement: 5000, numbers: 7500,
    iconFade: 1250, numberFade: 1250,
    navigation: 550, measureFade: 350, trendFade: 800,
    switchMovement: 850, switchIcons: 1300, switchNumbers: 2800,
    tooltipDelay: 400, tooltipFade: 400
};

// Load SVG designs
const designs = {
    intro: await d3.xml("images/intro.svg"),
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


// Import the initial SVG
const svgNode = designs.wealth.documentElement;

d3.select("#chart")
    .node()
    .appendChild(svgNode);

const svg = d3.select(svgNode);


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


// -----------------------------------------------------------------------------
// 2. Coin layout, colors and simulation
// -----------------------------------------------------------------------------
// Select the US map
const map = svg.select("#map").node();
const bounds = map.getBBox();
const mapOpacity = Number(getComputedStyle(map).opacity);

// Pack coins on a lightly jittered hexagonal lattice inside the map.
const coinCount = 1000;
const coinSize = 12;
function mapPositions() {
    for (let size = coinSize; size >= 4; size -= 0.25) {
        const spacing = size + 2.6;
        const points = [];
        for (let row = 0, y = bounds.y + size/2; y < bounds.y + bounds.height; row++, y += spacing * Math.sqrt(3)/2) {
            for (let x = bounds.x + size/2 + (row % 2)*spacing/2; x < bounds.x + bounds.width; x += spacing) {
                const px = x + (Math.random()-0.5)*1.6;
                const py = y + (Math.random()-0.5)*1.6;
                if (map.isPointInFill(new DOMPoint(px,py)) &&
                    d3.range(8).every(i => map.isPointInFill(new DOMPoint(px+size/2*Math.cos(i*Math.PI/4),py+size/2*Math.sin(i*Math.PI/4))))) points.push({x:px,y:py});
            }
        }
        if (points.length >= coinCount) return {size, points:d3.shuffle(points).slice(0,coinCount)};
    }
    throw new Error("Unable to pack coins inside map");
}
const initialLayout = mapPositions();
const coins = initialLayout.points.map((p,id) => ({id,...p}));
// A loose wave from northeast to southwest, with randomized local arrivals.
const arrivalOrder = [...coins];
coins.forEach(d => { d.arrivalScore = -(d.x-bounds.x)/bounds.width + (d.y-bounds.y)/bounds.height + Math.random()*0.65; });
arrivalOrder.sort((a,b) => a.arrivalScore-b.arrivalScore).forEach((d,i) => { d.arrivalRank=i; });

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
    "Top 1%": "#f98381", "Next 9%": "#e99b5f",
    "Middle 40%": "#f6c144", "Bottom 50%": "#c6a989",
    Male: "#43c9ac", Female: "#f8ae53",
    Asian: "#ffa288", White: "#9ed096", Hispanic: "#eeaa2b",
    Black: "#c4bd3d", Other: "#caa986"
};
// Use inherited CSS variables so each SVG use can have its own colors.
const coinSymbol = svg.select("#coin");
coinSymbol.select(".cls-35").style("fill", "var(--coin-base, #feb122)");
coinSymbol.select(".cls-19").style("fill", "var(--coin-highlight, #ffc739)");
coinSymbol.select(".cls-4").style("stroke", "var(--coin-highlight, #ffc739)");
function updateCoinColors() {
    coinElements.interrupt("coin-color")
        .style("--coin-base", d => groupColors[d.group] || "#feb122")
        .style("--coin-highlight", d => d3.interpolateRgb(groupColors[d.group] || "#feb122", "#ffffff")(0.30));
}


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

// -----------------------------------------------------------------------------
// 3. Wealth artwork and navigation labels
// -----------------------------------------------------------------------------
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
const basicColor = "#414042";
svg.selectAll("#icon_top1 *, #icon_next9 *, #icon_middle40 *, #icon_bottom50 *").each(function() {
    const fill = getComputedStyle(this).fill;
    if (fill !== "none" && fill !== "rgb(255, 255, 255)") d3.select(this).style("fill", basicColor);
});
svg.selectAll("#navigation *").each(function() {
    const c = getComputedStyle(this);
    for (const key of ["fill", "stroke"]) {
        if (c[key] === "rgb(88, 89, 91)") d3.select(this).style(key, basicColor);
    }
});
let currentTopicLabel = null;
let currentScaleLabel = null;
function updateTopicFont(selected) {
    if (currentTopicLabel === selected) return;
    currentTopicLabel = selected;
    const names = {topic1:"Wealth Group", topic2:"Sex", topic3:"Race/Ethnicity"};
    const line = svg.select("#topic_line");
    line.interrupt("nav").transition("nav").duration(timing.navigation/2).style("opacity",0);
    for (const [id,name] of Object.entries(names)) {
        const label = svg.select(`#${id}`);
        label.text(name).interrupt("nav").transition("nav").duration(timing.navigation)
            .style("font-size", id === selected ? "14pt" : "12pt")
            .on("end", function() {
                if (id !== selected || currentTopicLabel !== selected) return;
                const box = this.getBBox();
                const matrix = line.node().parentNode.getCTM().inverse().multiply(this.getCTM());
                const y = (this.y.baseVal.numberOfItems ? this.y.baseVal.getItem(0).value : 0)+1.5;
                const a = new DOMPoint(box.x,y).matrixTransform(matrix);
                const b = new DOMPoint(box.x+box.width,y).matrixTransform(matrix);
                line.interrupt("nav").attr("transform",null).attr("x1",a.x).attr("x2",b.x).attr("y1",a.y).attr("y2",b.y)
                    .style("display",null).transition("nav").duration(timing.navigation/2).style("opacity",1);
            });
    }
}
function updateScaleFont(selected, immediate = false) {
    if (!immediate && currentScaleLabel === selected) return;
    currentScaleLabel = selected;
    const total = selected === "scale1";
    svg.select("#measure_hit_total").style("display", total ? "none" : null);
    svg.select("#measure_hit_person").style("display", total ? null : "none");
    const label = svg.select("#scale1").interrupt("measure");
    const write = () => label.text(total ? "Total Share" : "Per Person").attr("transform",null)
        .attr("x",total ? 49.09 : 134.06).attr("y",401.41).attr("text-anchor",total ? "start" : "middle");
    if (immediate) write().style("opacity",1);
    else label.transition("measure").duration(timing.measureFade).style("opacity",0).on("end", () => {
        write().transition("measure").duration(timing.measureFade).style("opacity",1);
    });
    svg.select("#scale_left").interrupt("measure").transition("measure").duration(timing.measureFade).style("fill",total ? basicColor : "white").style("stroke",basicColor);
    svg.select("#scale_right").interrupt("measure").transition("measure").duration(timing.measureFade).style("fill",total ? "white" : basicColor).style("stroke",basicColor);
}
// -----------------------------------------------------------------------------
// 4. Coin allocation, audio and movement
// -----------------------------------------------------------------------------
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
let movementTimer, movementSoundTimer;
const soundLead = 100;
// Recorded coin sound; M toggles audio on or off.
let coinAudio, coinBuffer, coinLoad, coinMaster, coinMuted = false, previousGroups = null;
function unlockCoinAudio() {
    if (coinMuted) return;
    try {
        const Audio = window.AudioContext || window.webkitAudioContext;
        if (!Audio) return;
        if (!coinAudio) {
            coinAudio = new Audio();
            coinMaster = coinAudio.createGain();
            coinMaster.gain.value = 1;
            coinMaster.connect(coinAudio.destination);
        }
        if (coinAudio.state === "suspended") coinAudio.resume().catch(() => {});
        coinLoad ||= fetch("data/coin.wav")
            .then(r => { if (!r.ok) throw new Error("Coin audio unavailable"); return r.arrayBuffer(); })
            .then(bytes => coinAudio.decodeAudioData(bytes))
            .then(buffer => { coinBuffer = buffer; })
            .catch(error => { console.warn(error); coinLoad = null; });
    } catch (_) { /* Audio is optional. */ }
}
document.addEventListener("pointerdown", unlockCoinAudio, true);
document.addEventListener("keydown", event => {
    if (event.key.toLowerCase() === "m" && !event.repeat) {
        coinMuted = !coinMuted;
        if (!coinMuted) unlockCoinAudio();
        if (coinMaster) coinMaster.gain.value = coinMuted ? 0 : 1;
    }
});
function playCoinSound(changed) {
    if (coinMuted || !coinAudio || !coinBuffer || coinAudio.state !== "running" || changed === 0) return;
    const count = changed < 80 ? 3 : changed < 350 ? 7 : 13;
    const spacing = 0.075;
    const now = coinAudio.currentTime;
    for (let i = 0; i < count; i++) {
        const source = coinAudio.createBufferSource();
        const gain = coinAudio.createGain();
        source.buffer = coinBuffer;
        source.playbackRate.value = 0.94 + Math.random() * 0.12;
        gain.gain.value = (0.10 + Math.random() * 0.04) / Math.sqrt(count / 3);
        source.connect(gain).connect(coinMaster);
        source.start(now + i * spacing + (i ? Math.random() * 0.035 : 0), 0.025);
    }
}
function moveCoins(delay = 1000) {
    clearTimeout(movementTimer);
    clearTimeout(movementSoundTimer);
    simulation.stop();
    const changed = previousGroups ? coins.filter((d,i) => d.group !== previousGroups[i]).length : coinCount;
    if (delay > soundLead) movementSoundTimer = setTimeout(() => playCoinSound(changed), delay - soundLead);
    else playCoinSound(changed);
    movementTimer = setTimeout(() => {
        previousGroups = coins.map(d => d.group);
        updateCoinColors();
        coinElements.attr("width", coinSize).attr("height", coinSize);
        coins.forEach(d => { d.vx = d.vy = 0; });
        simulation
            .force("x", d3.forceX(d => d.targetX).strength(0.1))
            .force("y", d3.forceY(d => d.targetY).strength(0.1))
            .alpha(1).restart();
    }, delay);
}

function fadeGroupOut(layer) {
    layer.selectAll("*").interrupt();
    if (layer.style("display") === "none") return;
    layer.interrupt("group").transition("group").duration(timing.iconFade)
        .style("opacity",0).on("end", () => layer.style("display","none"));
}
function revealGroup(layer) {
    const result = layer.interrupt("group").style("opacity",1).style("display",null).raise();
    svg.select("#navigation").raise();
    return result;
}
// -----------------------------------------------------------------------------
// 5. Wealth group view
// -----------------------------------------------------------------------------
// Display wealth distribution
function showWealth(animateLabels = true, opening = false) {
    introLayer.style("display", "none");
    coinLayer.style("display", null);
    activeTopic = "wealth";
    selectedYear = nearestYear(selectedYear, availableYears[activeTopic]);
    updateModeNavigation();
    setTimelineEnabled(true);
    fadeGroupOut(raceLayer);
    updateTopicFont("topic1");
    // Hide Sex illustrations
    fadeGroupOut(sexLayer);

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
    revealGroup(svg.select("#_1_wealth_group"));

    // Fade in icons and group names
    if (animateLabels) {
    svg.selectAll(
        "#icon_top1, #icon_next9, #icon_middle40, #icon_bottom50, " +
        "#text_top1, #text_next9, #text_middle40, #text_bottom50"
    )
        .interrupt()
        .style("opacity", 0)
        .transition()
        .delay(opening ? 0 : timing.switchIcons)
        .duration(timing.iconFade)
        .style("opacity", 1);

    // Fade in numerical labels afterward
    svg.selectAll(
        "#value_top1, #value_next9, #value_middle40, #value_bottom50"
    )
        .interrupt()
        .style("opacity", 0)
        .transition()
        .delay(opening ? timing.numbers-timing.groups : timing.switchNumbers)
        .duration(timing.numberFade)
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
            coins[index].targetX = position.x + (Math.random() - 0.5) * Math.min(200, Math.max(0, (group.count - 1) * 2));
            coins[index].targetY = position.y + (Math.random() - 0.5) * Math.min(50, Math.max(0, (group.count - 1) * 0.5));
            coins[index].group = group.group;

            index++;
        }

        // Update numerical labels
        svg.select("#" + position.label)
            .select("tspan")
            .text(group.count);
    });

    moveCoins(animateLabels ? (opening ? timing.movement-timing.groups : timing.switchMovement) : 0);
}

// Activate Wealth Group navigation
svg.select("#topic1")
    .on("click", () => navigateTopic("wealth"));


// -----------------------------------------------------------------------------
// 6. Sex view
// -----------------------------------------------------------------------------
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

sexLayer.selectAll("#icon_male, #icon_female, #icon_male *, #icon_female *").style("fill", basicColor);
sexLayer.selectAll("#value_male, #value_female").attr("class", null).style("font-family", "Kavivanar-Regular, Kavivanar, cursive").style("font-size", "48px").style("fill", basicColor);
fadeGroupOut(sexLayer);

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
    .style("fill", "#414042");

sexLayer.select("#text_female")
    .text("Female")
    .style("font-family", originalFont.fontFamily)
    .style("font-size", originalFont.fontSize)
    .style("font-weight", originalFont.fontWeight)
    .style("font-style", originalFont.fontStyle)
    .style("fill", "#414042");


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
    introLayer.style("display", "none");
    coinLayer.style("display", null);
    activeTopic = "sex";
    selectedYear = nearestYear(selectedYear, availableYears[activeTopic]);
    updateModeNavigation();
    setTimelineEnabled(true);
    fadeGroupOut(raceLayer);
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
    fadeGroupOut(svg.select("#_1_wealth_group"));

    // Timeline uses the available earnings years.

    // Show Sex illustrations
    revealGroup(sexLayer);

    // Fade in icons and group names
    if (animateLabels) {
    sexLayer.selectAll(
        "#icon_male, #icon_female, " +
        "#text_male, #text_female"
    )
        .interrupt()
        .style("opacity", 0)
        .transition()
        .delay(timing.switchIcons)
        .duration(timing.iconFade)
        .style("opacity", 1);

    // Fade in numerical labels
    sexLayer.selectAll(
        "#value_male, #value_female"
    )
        .interrupt()
        .style("opacity", 0)
        .transition()
        .delay(timing.switchNumbers)
        .duration(timing.numberFade)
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

    moveCoins(animateLabels ? timing.switchMovement : 0);
}

// Activate Sex navigation
svg.select("#topic2")
    .on("click", () => navigateTopic("sex"));


// -----------------------------------------------------------------------------
// 7. Race and ethnicity view
// -----------------------------------------------------------------------------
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
        const outlined = [...raceSource.querySelector("#_3_race_ethnisity").children].filter(el => el.localName === "g" && el.querySelector("path") && !el.querySelector("use"));
        const source = raceSource.querySelector("#" + id) || (kind === "name" ? outlined[ ["Asian", "Hispanic", "Black", "White", "Other"].indexOf(group)] : null);
        if (!source) throw new Error(`Missing race SVG element: ${id}`);
        const clone = source.cloneNode(true);
        clone.id = `race_${kind}_${group.toLowerCase()}`;
        // Outlined names retain their original paths and positions.
        for (const el of [clone, ...clone.querySelectorAll("*")]) {
            el.removeAttribute("class");
            if (kind === "name") el.setAttribute("fill", basicColor);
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
                .text("");
        }
    }
}
fadeGroupOut(raceLayer);

function showRace(animateLabels = true) {
    introLayer.style("display", "none");
    coinLayer.style("display", null);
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
    fadeGroupOut(svg.select("#_1_wealth_group"));
    fadeGroupOut(sexLayer);
    revealGroup(raceLayer);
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
        .transition().delay(timing.switchIcons).duration(timing.iconFade).style("opacity", 1);
    raceLayer.selectAll('[id^="race_value_"]').interrupt().style("opacity", 0)
        .transition().delay(timing.switchNumbers).duration(timing.numberFade).style("opacity", 1);
    }
    moveCoins(animateLabels ? timing.switchMovement : 0);
}
svg.select("#topic3").on("click", () => navigateTopic("race"));

// -----------------------------------------------------------------------------
// 8. Timeline and measure controls
// -----------------------------------------------------------------------------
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
const timeline = svg.select("#slider").empty() ? svg.select("#Timeline") : svg.select("#slider");
const timelineLine = timeline.select("#line");
const x1 = +timelineLine.attr("x1"), x2 = +timelineLine.attr("x2");
const y = +timelineLine.attr("y1");
const yearScale = d3.scaleLinear().domain([1990, 2025]).range([x1, x2]).clamp(true);
const trendDot = timeline.select("#dots").selectAll("circle").filter(function() { return +this.getAttribute("cx") < x1; });
timeline.select("#dots").selectAll("circle").filter(function() { return +this.getAttribute("cx") >= x1; }).style("display", "none");
trendDot.style("fill", "none").style("stroke", basicColor).style("stroke-width", 1.5);
timeline.selectAll("circle.year-tick").data(d3.range(1990, 2026, 5)).join("circle")
    .attr("class", "year-tick").attr("cx", yearScale).attr("cy", y).attr("r", 2.5);
const yearHandle = timeline.append("circle").attr("r", 5).attr("cy", y).style("fill", "#414042");
const yearLabel = timeline.append("text").attr("y", y + 25).attr("text-anchor", "middle")
    .style("font-size", "14px").style("fill", "#414042");
function updateTimeline() {
    const years = availableYears[activeTopic] || [];
    timeline.selectAll("circle.year-tick")
        .style("fill", d => years.includes(d) ? "#414042" : "#cccccc");
    timeline.selectAll("#years text").each(function() {
        const label = d3.select(this);
        const color = (this.id === "trend" || this.id === "trend_button") ? basicColor : years.includes(Number(label.text().trim())) ? basicColor : "#aaaaaa";
        label.style("fill", color);
        label.selectAll("tspan").style("fill", color);
    });
    yearHandle.attr("cx", yearScale(selectedYear));
    yearLabel.attr("x", yearScale(selectedYear)).text(selectedYear)
        .style("display", selectedYear % 5 === 0 ? "none" : null);
}
function selectYear(x) {
    if (trendVisible) return;
    hideSummary();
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
    .call(d3.drag().filter(event => !trendVisible && !event.ctrlKey && !event.button).container(() => timeline.node()).on("start drag", event => selectYear(event.x)));
updateTimeline();

updateScaleFont("scale1");

// Total Share / Per Person navigation
function updateModeNavigation() {
    updateScaleFont(selectedMode === "group_share" ? "scale1" : "scale2");
    svg.select("#scale_line").style("display", null);
}
function setMode(mode) {
    if (openingInProgress) return;
    if (!activeTopic) {
        selectedMode = mode;
        navigateTopic("wealth");
        return;
    }
    if (selectedMode === mode) return;
    selectedMode = mode;
    updateModeNavigation();
    if (activeTopic === "wealth") showWealth(false);
    else if (activeTopic === "sex") showSex(false);
    else if (activeTopic === "race") showRace(false);
    showSummary(900);
}
// Larger invisible targets around the inactive icon and its white dot.
const measureGroup = svg.select("#scale_left").node().parentNode;
for (const [id, x, width, mode] of [
    ["measure_hit_total", 37, 68, "group_share"],
    ["measure_hit_person", 119, 62, "average_share"]
]) {
    d3.select(measureGroup).append("rect").attr("id", id)
        .attr("x", x).attr("y", 342).attr("width", width).attr("height", 49)
        .attr("fill", "transparent").style("cursor", "pointer")
        .on("click", () => setMode(mode));
}
svg.select("#measure_hit_total").style("display", "none");
svg.select("#scale1").style("cursor", "default");

function setTimelineEnabled(enabled) {
    const interactive = enabled && (availableYears[activeTopic] || []).length > 1;
    timeline.style("display", null).style("opacity", interactive ? 1 : 0.35)
        .style("pointer-events", interactive ? null : "none");
    updateTimeline();
}
setTimelineEnabled(false);


// -----------------------------------------------------------------------------
// 9. Historical trend chart
// -----------------------------------------------------------------------------
// Historical trend: a read-only overlay, dismissed by the next click.
const trendFont = window.getComputedStyle(svg.select("#topic1").node()).fontFamily;
const trendLayer = svg.append("g").attr("id", "historical_trend").style("display", "none").style("pointer-events", "none");
let trendVisible = false;
function closeTrend() {
    trendVisible = false;
    trendDot.style("fill", "none");
    trendLayer.interrupt("trend").transition("trend").duration(timing.trendFade).style("opacity",0).on("end", () => trendLayer.style("display","none"));
}
function showTrend() {
    hideSummary();
    if (!activeTopic || availableYears[activeTopic].length < 2) return;
    const years = availableYears[activeTopic];
    const rows = datasets[activeTopic].filter(d => {
        const year = Number(String(d.Date).split(":")[0]);
        return years.includes(year) && (activeTopic !== "wealth" || /:Q4$/.test(String(d.Date))) && Number.isFinite(d[selectedMode]);
    }).map(d => ({year: Number(String(d.Date).split(":")[0]), group: d.group, value: d[selectedMode]}));
    if (!rows.length) return;
    trendLayer.selectAll("*").remove();
    trendLayer.interrupt("trend").style("opacity",0).raise().style("display", null).style("font-family", trendFont).style("fill", basicColor);
    trendVisible = true;
    trendLayer.transition("trend").duration(timing.trendFade).style("opacity",1);
    svg.select("#navigation").raise();
    trendDot.style("fill", basicColor);
    const left = 275, top = 132.75, width = 900, height = 499.5;
    trendLayer.append("rect").attr("x", left).attr("y", top).attr("width", width * 0.95).attr("height", height).attr("fill", "#f5f5f5").attr("opacity", 0.90);
    const g = trendLayer.append("g").attr("transform", `translate(${left+width*0.15},${top+height*0.22})`);
    const w = width*0.61, h = height*0.62;
    const x = d3.scaleLinear().domain(d3.extent(years)).range([0,w]);
    const y = d3.scaleLinear().domain([Math.min(0,d3.min(rows,d=>d.value)),Math.max(10,d3.max(rows,d=>d.value))]).nice().range([h,0]);
    const category = {wealth: "Wealth Group", sex: "Sex", race: "Race/Ethnicity"}[activeTopic];
    const measure = selectedMode === "group_share" ? "Total Share" : "Per Person";
    const heading = trendLayer.append("text").attr("x",left+width/2).attr("y",top+height*0.13).attr("text-anchor","middle");
    heading.append("tspan").attr("font-size",21).text(category);
    heading.append("tspan").attr("font-size",18).text(` — ${activeTopic === "wealth" ? "Wealth" : "Earnings"} distribution (${measure})`);
    g.append("g").call(d3.axisLeft(y).ticks(5).tickFormat(d=>`${d}%`));
    g.append("g").attr("transform",`translate(0,${h})`).call(d3.axisBottom(x).tickValues(years).tickFormat(d3.format("d")));
    g.selectAll(".domain, .tick line").attr("stroke",basicColor);
    g.selectAll(".tick text").attr("fill",basicColor).style("font-family",trendFont).style("font-size","13px");
    const line = d3.line().x(d=>x(d.year)).y(d=>y(d.value));
    const series = Array.from(d3.group(rows,d=>d.group), ([name,values])=>({name,values:values.sort((a,b)=>a.year-b.year)}));
    const order = {wealth: ["Top 1%", "Next 9%", "Middle 40%", "Bottom 50%"], sex: ["Male", "Female"], race: ["White", "Hispanic", "Black", "Asian", "Other"]}[activeTopic];
    series.sort((a,b) => (order.indexOf(a.name) < 0 ? 99 : order.indexOf(a.name)) - (order.indexOf(b.name) < 0 ? 99 : order.indexOf(b.name)));
    g.selectAll("path.trend-series").data(series).join("path").attr("class","trend-series").attr("fill","none").attr("stroke",d=>groupColors[d.name] || basicColor).attr("stroke-width",3).attr("d",d=>line(d.values));
    const legend = trendLayer.append("g").attr("transform",`translate(${left+width*0.78},${top+height*0.22})`);
    series.forEach((d,i)=>{
        legend.append("line").attr("x1",0).attr("x2",15).attr("y1",i*22).attr("y2",i*22).attr("stroke",groupColors[d.name] || basicColor).attr("stroke-width",3);
        legend.append("text").attr("x",20).attr("y",i*22+4).attr("font-size",13).text(d.name);
    });
}
// Consume the next click anywhere, including the timeline, before navigation.
document.addEventListener("click", event => {
    if (!trendVisible) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    closeTrend();
    hideTooltip();
}, true);
// Use the Illustrator button if exported; otherwise add a temporary one.
let trendButton = svg.select("#trend");
if (!trendButton.empty()) trendButton.attr("id", "trend_button");
if (trendButton.empty()) {
    trendButton = timeline.append("g").attr("id","trend_button").attr("transform",`translate(${x1-75},${y})`);
    trendButton.append("rect").attr("x",-65).attr("y",-30).attr("width",120).attr("height",40).attr("fill","transparent");
    trendButton.append("text").attr("y",-12).attr("text-anchor","middle").attr("fill",basicColor).style("font-family",trendFont).attr("font-size",14).text("Show trend");
    trendButton.append("circle").attr("r",4).attr("fill","none").attr("stroke",basicColor);
}
trendButton.style("cursor","pointer").style("fill",basicColor).style("opacity",1).on("click",showTrend);
trendButton.selectAll("tspan").style("fill",basicColor).style("opacity",1);
trendDot.style("cursor","pointer").style("pointer-events","all").on("click",showTrend);
if (trendButton.node().localName === "text") { const node = trendButton.node(); const raw = node.getBBox(); const m = timeline.node().getCTM().inverse().multiply(node.getCTM()); const p = new DOMPoint(raw.x,raw.y).matrixTransform(m); const b = {x:p.x,y:p.y,width:raw.width,height:raw.height}; timeline.append("rect").attr("id","trend_hit").attr("x",b.x-4).attr("y",b.y-4).attr("width",b.width+8).attr("height",b.height+25).attr("fill","transparent").style("cursor","pointer").on("click",showTrend); }

// -----------------------------------------------------------------------------
// 10. Introduction and opening animation
// -----------------------------------------------------------------------------
// Intro: retain Illustrator positions, use explicit styles to avoid class conflicts.
const introLayer = svg.append("g").attr("id", "intro_layer");
const introArt = designs.intro.documentElement.querySelector("#_0_intro").cloneNode(true);
introLayer.node().appendChild(introArt);
introLayer.selectAll("text, tspan").attr("class", null).style("font-family", trendFont).style("font-size", "22px").style("fill", basicColor);
const introNav = svg.selectAll("#Category, #Measure, #Sources");
let openingTimer;
let unlockTimer;
let openingInProgress = false;
function setIntroNavigation(enabled) {
    introNav.interrupt("activate").style("pointer-events", null)
        .transition("activate").duration(timing.navActivateFade).style("opacity", enabled ? 1 : 0.40);
}
function navigateTopic(topic) {
    if (openingInProgress) return;
    if (!activeTopic) {
        introLayer.interrupt("intro").style("display", "none");
        introNav.interrupt("intro");
        timeline.interrupt("intro");
        svg.select("#title").interrupt("intro").style("opacity", 1);
        svg.select("#map").interrupt("intro").style("opacity", mapOpacity);
        coinElements.interrupt("arrival").style("opacity", 1);
        setIntroNavigation(true);
    }
    ({wealth: showWealth, sex: showSex, race: showRace})[topic]();
    showSummary(timing.switchNumbers + timing.numberFade);
}
function startOpening() {
    if (openingInProgress || activeTopic || Number(introLayer.style("opacity")) < 0.99) return;
    openingInProgress = true;
    unlockCoinAudio();
    introLayer.selectAll("path").classed("intro-start-pulse", false);
    introLayer.interrupt("intro").transition("intro").delay(timing.introExit).duration(timing.introExitFade).style("opacity",0)
        .on("end", () => introLayer.style("display","none"));
    // Temporarily prevent changes while the introductory sequence runs.
    introNav.style("pointer-events","none");
    coinLayer.style("display",null);
    coinElements.interrupt("arrival").style("opacity",0)
        .transition("arrival").delay(d => timing.coinStart + d.arrivalRank/(coinCount-1)*timing.coinSpread).duration(timing.coinFade).style("opacity",1);
    openingTimer = setTimeout(() => {
        showWealth(true, true);
        setIntroNavigation(true);
        introNav.style("pointer-events", "none");
        timeline.style("pointer-events", "none");
        unlockTimer = setTimeout(() => { openingInProgress = false; setIntroNavigation(true); setTimelineEnabled(true); }, Math.max(timing.numbers-timing.groups+timing.numberFade, 2500));
        showSummary(timing.numbers - timing.groups + timing.numberFade);
    }, timing.groups);
}
introLayer.selectAll("path").attr("class", "intro-start-pulse").style("fill", basicColor).style("cursor", "pointer").on("click", startOpening);
function showIntro() {
    hideSummary();
    closeTrend(); clearTimeout(movementTimer); clearTimeout(movementSoundTimer); clearTimeout(openingTimer); clearTimeout(unlockTimer); simulation.stop();
    openingInProgress = false;
    introLayer.selectAll("path").classed("intro-start-pulse", false);
    activeTopic = null;
    previousGroups = null;
    selectedYear = 2025;
    selectedMode = "group_share";
    updateTopicFont(null);
    setIntroNavigation(false);
    updateScaleFont("scale1", true);
    currentScaleLabel = null;
    svg.select("#scale1").text("");
    svg.selectAll("#scale_left, #scale_right").interrupt("measure").style("fill","white").style("stroke",basicColor);
    coinElements.interrupt("arrival").interrupt("coin-color").style("opacity",1)
        .style("--coin-base", "#feb122").style("--coin-highlight", "#ffc739");
    coins.forEach((d,i) => { Object.assign(d, initialLayout.points[i]); d.vx = d.vy = 0; d.group = null; });
    coinElements.attr("width",initialLayout.size).attr("height",initialLayout.size).attr("x",d=>d.x-initialLayout.size/2).attr("y",d=>d.y-initialLayout.size/2);
    coinLayer.style("display", "none");
    svg.select("#_1_wealth_group").style("display", "none");
    sexLayer.interrupt("group").style("display", "none"); raceLayer.interrupt("group").style("display", "none");
    svg.select("#topic_line").interrupt("nav").style("display", "none");
    setTimelineEnabled(false);
    svg.select("#title").interrupt("intro").style("opacity",0).transition("intro").delay(timing.title).duration(timing.titleFade).style("opacity",1);
    svg.select("#map").interrupt("intro").style("opacity",0).transition("intro").delay(timing.map).duration(timing.mapFade).style("opacity",mapOpacity);
    introLayer.interrupt("intro").style("display", null).style("opacity",0).raise()
        .transition("intro").delay(timing.introduction).duration(timing.introFade).style("opacity",1)
        .on("end", () => introLayer.selectAll("path").classed("intro-start-pulse", true));
    introNav.interrupt("activate").interrupt("intro").style("opacity",0).transition("intro").delay(timing.introduction).duration(timing.introNavFade).style("opacity",0.65);
    timeline.interrupt("intro").style("opacity",0).transition("intro").delay(timing.introduction).duration(timing.introNavFade).style("opacity",0.35);
}
svg.select("#title").style("cursor", "pointer").on("click", showIntro);
svg.selectAll("#topic1, #topic2, #topic3").style("cursor", "pointer");
// -----------------------------------------------------------------------------
// 11. Narrative summaries
// -----------------------------------------------------------------------------
// Narrative summaries: coordinates are in the original SVG viewBox.
const summaryCopy = {
    wealth: {
        group_share: {x: 395, y: 365, w: 355, text: "The wealthiest 10% of households hold more than two-thirds of America's household wealth, a larger share than in earlier decades."},
        average_share: {x: 565, y: 405, w: 375, text: "The average household in the top 1% holds more than 500 times as much net wealth as one in the bottom 50%. The gap has widened over time."}
    },
    sex: {
        group_share: {x: 540, y: 240, w: 400, text: "Men still account for around 60% of total personal earnings, although the gap has narrowed over time."},
        average_share: {x: 540, y: 240, w: 400, text: "Male earners earn approximately 40% more than female earners on average, down from 70% in 2000."}
    },
    race: {
        group_share: {x: 530, y: 325, w: 360, text: "White earners accounted for nearly 80% of total earnings in 2000. Their share has declined as other groups' shares have grown."},
        average_share: {x: 610, y: 325, w: 360, text: "Average earnings vary considerably across racial and ethnic groups. The highest average is around 77% above the lowest in 2025."}
    }
};
const summaryLayer = svg.append("g").attr("id", "narrative_summary")
    .style("pointer-events", "none").style("display", "none");
function hideSummary() {
    summaryLayer.interrupt("summary").transition("summary").duration(timing.summaryExitFade)
        .style("opacity", 0).on("end", () => summaryLayer.style("display", "none"));
}
function showSummary(delay = 0) {
    const item = summaryCopy[activeTopic]?.[selectedMode];
    if (!item) return;
    summaryLayer.interrupt("summary").selectAll("*").remove();
    summaryLayer.raise().style("display", null).style("opacity", 0);
    const bg = summaryLayer.append("rect").attr("fill", "white").attr("fill-opacity", timing.summaryOpacity);
    const text = summaryLayer.append("text").attr("x", item.x).attr("y", item.y)
        .style("font-family", trendFont).style("font-size", "18px").style("fill", basicColor);
    let line = [];
    let span = text.append("tspan").attr("x", item.x).attr("dy", 0);
    for (const word of item.text.split(/\s+/)) {
        line.push(word); span.text(line.join(" "));
        if (span.node().getComputedTextLength() > item.w && line.length > 1) {
            line.pop(); span.text(line.join(" ")); line = [word];
            span = text.append("tspan").attr("x", item.x).attr("dy", "1.25em").text(word);
        }
    }
    const b = text.node().getBBox();
    bg.attr("x", b.x-7).attr("y", b.y-5).attr("width", b.width+14).attr("height", b.height+10);
    summaryLayer.transition("summary").delay(delay + timing.summaryDelay).duration(timing.summaryFade).style("opacity", 1);
    svg.select("#navigation").raise();
}
// Hide on any click; category/measure handlers then schedule the new summary.
document.addEventListener("click", hideSummary, true);


// -----------------------------------------------------------------------------
// 12. Data sources and tooltips
// -----------------------------------------------------------------------------
// Simplify source labels while retaining the original positions and links.
const sourceSize = parseFloat(getComputedStyle(svg.select("#sources_text").node()).fontSize) || 14;
svg.select("#source_1").text("Federal Reserve").style("font-size", `${sourceSize + 2}px`);
svg.select("#source_2").text("U.S. Census Bureau").style("font-size", `${sourceSize + 2}px`)
    .attr("transform", "translate(48.19 534.03)");
// Official data source links.
for (const [id, url] of Object.entries({source_1: "https://www.federalreserve.gov/releases/z1/dataviz/dfa/", source_2: "https://www.census.gov/data/datasets/time-series/demo/cps/cps-asec.html"})) {
    svg.select(`#${id}`).style("cursor", "pointer").on("click", () => window.open(url, "_blank", "noopener,noreferrer"));
}

// Navigation explanations: a single reusable, noninteractive HTML tooltip.
const tooltip = d3.select("body").append("div")
    .attr("role", "tooltip").attr("id", "navigation-tooltip")
    .style("position", "fixed").style("z-index", "1000")
    .style("pointer-events", "none").style("opacity", 0)
    .style("max-width", "245px").style("padding", "9px 12px")
    .style("background", "#fafafa").style("border", "1px solid #dedede")
    .style("border-radius", "4px").style("color", basicColor)
    .style("font-family", trendFont).style("font-size", "12px")
    .style("line-height", "1.4");
function hideTooltip() {
    tooltip.interrupt("tooltip").transition("tooltip")
        .duration(timing.tooltipFade).style("opacity", 0);
}
function bindTooltip(selector, message) {
    svg.selectAll(selector)
        .on("mouseenter.tooltip", function(event) {
            if (openingInProgress) return;
            tooltip.interrupt("tooltip").style("opacity", 0)
                .text(typeof message === "function" ? message() : message);
            const b = this.getBoundingClientRect();
            const t = tooltip.node().getBoundingClientRect();
            tooltip.style("left", Math.max(8, Math.min(b.right + 12, innerWidth - t.width - 8)) + "px")
                .style("top", Math.max(8, Math.min(b.top, innerHeight - t.height - 8)) + "px")
                .transition("tooltip").delay(timing.tooltipDelay)
                .duration(timing.tooltipFade).style("opacity", 1);
        })
        .on("mouseleave.tooltip click.tooltip", hideTooltip);
}
const totalHelp = "Compares the combined monetary amount of each group.";
const personHelp = "Compares average amounts across groups, regardless of group size.";
bindTooltip("#topic1", "Distribution of household net worth across wealth groups.");
bindTooltip("#topic2", "Distribution of annual personal earnings by sex.");
bindTooltip("#topic3", "Distribution of annual personal earnings by racial and ethnic group.");
bindTooltip("#measure_hit_total", totalHelp);
bindTooltip("#measure_hit_person", personHelp);
bindTooltip("#scale1", () => selectedMode === "group_share" ? totalHelp : personHelp);
bindTooltip("#trend_button, #trend_hit", "View trends across all available years.");
bindTooltip("#title", "Return to the introduction.");

bindTooltip("#source_1", "Distributional Financial Accounts (DFA)");
bindTooltip("#source_2", "Current Population Survey — Annual Social and Economic Supplement (CPS ASEC)");

// Start the visualization after all layers and controls are ready.
showIntro();
