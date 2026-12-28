# WWTP site screening, Mohammedia (Oued El Maleh): 3-day plan

## Goal
An animated web map showing a preliminary screening of places for a local
treatment plant with water reuse. It is not an engineering study.
(Wastewater is reportedly treated at Sidi Bernoussi today; check before publishing.)

## Roles
- Me: GEE and QGIS, result checks, data files
- Agent: website, animation, deployment
- Claude: GEE scripts, QGIS steps, debugging, review

## Schedule
| Day | Me | Agent |
|---|---|---|
| 1 | GEE: boundary, slope, land cover. OSM: river, roads, houses. Export | Map and animation with sample data marked FAKE |
| 2 | QGIS: distances, exclusions, scores, AHP, best 3 sites | Layer panel, legend, story sections |
| 3 | Check sites, export web files, write limits | Real data in, samples removed, deploy |

## Instructions for the agent
- Stack: React + Vite + MapLibre GL, static site on Vercel, no backend.
- Story: fly-in with 3D terrain, criteria layers on scroll, excluded zones
  turn grey, suitability map, best 3 sites pulse.
- Weight sliders only if everything else works.
- Never invent data. Sample data must show "FAKE" on screen and in the file.
- One step at a time; commit each working step.

## Data contract (folder data/)
| File | Content |
|---|---|
| study_area.geojson | Prefecture boundary |
| exclusions.geojson | Excluded zones, field `reason` |
| sites.geojson | `rank`, `score`, `area_ha`, `reason` |
| weights.json | `[{"criterion": "...", "weight": 0.0}]`, sum = 1 |
| slope.png, landcover.png, river_dist.png, road_dist.png, house_dist.png, suitability.png | Transparent overlays, same extent and size |
| bounds.json | `[[lon,lat] x4]`: top-left, top-right, bottom-right, bottom-left |

- Analysis: EPSG:32629, 30 m
- GeoJSON: EPSG:4326
- PNGs: reprojected to EPSG:3857; corners written in lon/lat

## Limits to show on the site
5 criteria, simple flood proxy, no soil, geology, water table, sewer network
or land ownership data, no field visit.
