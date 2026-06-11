# 🕰 Horologium — An Isochronic Atlas

*How far is everywhere?*

An interactive world map of **door-to-door travel time** from the world's great
cities, drawn as glowing isochrone contours in the tradition of John George
Bartholomew's famous *Isochronic Distance Chart* of 1914 — rebuilt for the jet
age, with the jet age switchable off.

Open `index.html` in any modern browser. No build step, no dependencies, no
network access required — everything (including the world coastlines) is
hand-built and embedded.

![Horologium](test/shot-london.png)

## What it does

Pick an origin city (33 available, from London to Lagos to Auckland) and the
atlas computes, for **every 0.5° cell on Earth**, the fastest realistic
door-to-door journey combining:

| Mode | Model |
|---|---|
| ✈ **Aviation** | ~240 real airports (IATA, coordinates, hub tier), tier-gated route network, real average block times for benchmark routes, calibrated model elsewhere, plus check-in (90 min), long-haul surcharge, layovers (80 min), arrival formalities (45 min) and real city-centre→airport access times |
| 🚄 **Express rail** | ~70 real corridor segments at published schedule times: Eurostar, TGV, ICE, AVE, Frecciarossa, Sapsan, YHT, Al Boraq, Shinkansen, CR Fuxing, XRL, KTX, THSR, NextGen Acela |
| 🚗 **Roads & ferries** | terrain-aware ground speeds (dense motorway regions 85 km/h … desert/jungle/tundra tracks 22 km/h, icecaps 8 km/h), short-sea ferries at 20 km/h effective |
| 🚶 **Walking** | near-field display model (4.8 km/h) and urban egress baked into access times |

Everything is fused in a single multi-source **Dijkstra** over ~260,000 grid
cells plus the airport and rail graphs, so the map naturally shows the real
phenomena of modern travel-time geography: golden halos around hub airports,
high-speed-rail corridors stretching the glow along their tracks, and vast cold
interiors a day or more from anywhere.

### Features

- **Hover anywhere** for the door-to-door time *and the route that achieves it*
  (e.g. `🛄 check in LHR · 2h15 → ✈ LHR → JFK · 8h45 → 🚗 drive · 1h10`).
- **Mode toggles** — switch aviation, rail or roads off and watch the world
  re-shape. **1914 mode** turns off aviation entirely: the surface-travel world
  of Bartholomew's chart re-appears.
- **Reach statistics** — what share of the world's land is within 6/12/24/48
  hours, and where the remotest road-linked land is.
- ~50 reference places labelled with their computed times, live local time for
  each origin city, animated origin pulse, flight-arc constellation.

## Verified benchmark data

The dataset was researched and cross-checked against published schedules
(2024–2025). Key anchors:

| Journey | Published time | Source |
|---|---|---|
| Eurostar London → Paris | 2 h 16 fastest | [seat61](https://www.seat61.com/trains-and-routes/london-to-paris-by-eurostar.htm), [Eurostar](https://www.eurostar.com/us-en/train/london-to-paris) |
| Beijing → Shanghai (Fuxing G-series) | 4 h 18 fastest | [Wikipedia](https://en.wikipedia.org/wiki/Beijing%E2%80%93Shanghai_high-speed_railway) |
| Tokyo → Shin-Ōsaka (Nozomi) | 2 h 21 fastest | [Wikipedia](https://en.wikipedia.org/wiki/Nozomi_(train)) |
| NYC → Washington (NextGen Acela) | ~2 h 30 | [Amtrak / press](https://mocoshow.com/2025/08/08/dc-to-new-york-in-2-5-hours-with-amtraks-launch-of-nextgen-acela-later-this-month/) |
| JFK ↔ LHR | ~7 h 10 E / ~8 h 05 W | [airmilescalculator](https://www.airmilescalculator.com/flight-time/jfk-to-lhr/) |

The generic flight model `block = 40 min + great-circle km ÷ 13` reproduces
real block times within ~5–10 % across short and long haul; ~35 benchmark
routes use curated real averages instead.

The engine's output is regression-tested against real-world door-to-door
expectations (`test/engine-test.js`, 22 checks): London→Paris ≈ 3½ h,
London→New York ≈ 11 h, Tokyo→Sapporo ≈ 5½ h, Sydney→London ≈ 26 h, etc.

## Honest limitations

- Times assume **perfect connections** beyond fixed overheads — no waiting for
  tomorrow's flight. Think of it as the *infimum* of door-to-door time.
- The route network is a curated model, not a live OAG feed: a handful of
  modelled direct flights don't exist in reality (and vice versa) at the
  regional fringes.
- Coastlines are hand-drawn and stylised (~600 vertices for the whole planet);
  ground speeds are regional averages, not road-by-road routing.
- Antarctica is reachable only by icecap maths, which is why McMurdo reads
  *"beyond the atlas."*

## Project layout

```
index.html          app shell
css/style.css       the observatory look
js/geo.js           hand-authored world coastlines, terrain classes, land bridges
js/data.js          airports, flight overrides, rail network, cities, places
js/engine.js        multimodal Dijkstra engine + route reconstruction
js/projection.js    Robinson projection, forward & inverse
js/render.js        canvas pipeline: warped field, contours, arcs, labels
js/app.js           UI wiring
test/engine-test.js 22 realism regression checks (node test/engine-test.js)
test/render-bmp.js  headless raster dump for visual checks
test/screenshot.js  Playwright screenshot harness
```
