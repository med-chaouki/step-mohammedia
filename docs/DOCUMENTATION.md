# Mohammedia wastewater site screening: technical documentation

Preliminary GIS screening of places for a local wastewater treatment plant with
water reuse in Mohammedia, Morocco. It is **not** an engineering or siting study.

- Live site: https://step-mohammedia.vercel.app/
- Code: https://github.com/med-chaouki/step-mohammedia

## 1. Context
- Study area: Mohammedia boundary from geoBoundaries ADM2, about 279 km2 as used
  here (computed from the published GeoJSON; not checked against official limits).
- A 2020-era press article reports that Mohammedia's wastewater is sent to the
  Sidi Bernoussi (Eaucean) station:
  https://aujourdhui.ma/economie/lydec-la-durabilite-comme-leitmotiv
  Current status not verified.

## 2. Technologies
| Use | Tool |
|---|---|
| Data extraction | Google Earth Engine |
| Vector and raster analysis | QGIS, GDAL tools, QuickOSM |
| Web export | Python (GDAL, NumPy) in QGIS |
| Website | React 19, Vite 6, MapLibre GL 5 |
| Hosting | Vercel (static, no backend) |

## 3. Data sources
| Data | Source | Use |
|---|---|---|
| Boundary | geoBoundaries 6.0 ADM2 (`WM/geoLab/geoBoundaries/600/ADM2`) | Study area |
| Elevation | Copernicus DEM GLO-30 (`COPERNICUS/DEM/GLO30`) | Slope |
| Land cover | ESA WorldCover 2021 v200 (`ESA/WorldCover/v200`) | Land score, houses, water, wetland |
| Height above nearest drainage | MERIT Hydro v1.0.1, band `hnd`, about 90 m | Flood proxy |
| Rivers | OpenStreetMap `waterway` = river, stream | River distance |
| Roads | OpenStreetMap `highway` = motorway, trunk, primary, secondary, tertiary | Road distance |

OSM data was downloaded in December 2026. (c) OpenStreetMap contributors (ODbL).
Check each provider's licence and attribution terms before reuse.

## 4. Coordinate reference systems
| Stage | CRS |
|---|---|
| Analysis | EPSG:32629 (WGS 84 / UTM 29N), 30 m grid, 697 x 827 cells |
| GeoJSON | EPSG:4326 |
| PNG overlays | EPSG:3857, placed with 4 lon/lat corners (`bounds.json`) |

## 5. Workflow
1. Export boundary, elevation, slope (%), land cover and HAND from Earth Engine.
2. Download rivers and roads; reproject to EPSG:32629; clip to a 2 km buffer.
3. Rasterize rivers and roads on the slope grid.
4. Distance rasters in metres: river, road, and houses (land cover class 50).
5. Exclusion mask.
6. Score five criteria from 1 to 5.
7. Weighted overlay (AHP) multiplied by the mask.
8. Keep pixels >= 4, polygonize, keep patches >= 5 ha, take the mean score.
9. Choose three candidates by visual review.
10. Export web files.

## 6. Exclusion rules
A cell is allowed only if all are true. These are screening assumptions,
**not Moroccan regulations**.

| Rule | Allowed |
|---|---|
| Distance from built-up land | >= 300 m |
| Distance from river or stream | >= 100 m |
| Slope | <= 15 % |
| Height above nearest drainage | >= 5 m |
| Land cover | not water (80), not herbaceous wetland (90) |

About 61 km2 (22 % of the study area) remains scored.

## 7. Scoring
| Score | Slope % | River m | Road m |
|---|---|---|---|
| 5 | <= 2 | <= 300 | <= 200 |
| 4 | <= 5 | <= 600 | <= 500 |
| 3 | <= 8 | <= 1000 | <= 1000 |
| 2 | <= 10 | <= 2000 | <= 2000 |
| 1 | > 10 | > 2000 | > 2000 |

| Distance from houses (m) | Score |
|---|---|
| under 500 | 2 |
| 500 to 800 | 4 |
| 800 to 1500 | 5 |
| 1500 to 2500 | 3 |
| 2500 or more | 2 |

| Land cover | Score |
|---|---|
| Bare or sparse (60) | 5 |
| Grassland (30), shrubland (20) | 4 |
| Cropland (40) | 3 |
| Any other | 1 |

## 8. AHP weights
| Comparison | Value |
|---|---|
| Houses over river / slope / land / road | 2 / 2 / 3 / 4 |
| River over slope / land / road | 1 / 2 / 3 |
| Slope over land / road | 2 / 3 |
| Land over road | 2 |

Weights: houses 0.376, river 0.215, slope 0.215, land cover 0.120, road 0.074.
Consistency ratio 0.007 (limit 0.10). The judgments were proposed with AI
assistance and adopted for this project; no expert panel was consulted.

## 9. Results
- 11 candidate patches, mean scores from 4.02 to 4.31.
- Selected: rank 1 (4.08, 5.9 ha), rank 2 (4.17, 5.4 ha), rank 3 (4.18, 7.7 ha).
- The ranks order the three selected sites only. The selection was manual:
  a patch located in mapped forest was rejected, so these are not simply the
  three highest scores. Their scores are too close to separate them on score alone. Candidate 1 is the preferred site to verify because no power line or rail crossing was seen on it, although its score is the lowest of the three.

## 10. Limitations
- No soil, geology, water table, sewer network, land ownership or cost data.
- No field visit and no sensitivity analysis.
- Forest is not in the exclusion mask (it only scores low on land cover).
- The Ramsar wetland of Oued El Maleh is not excluded with its official boundary.
- HAND is a simple flood proxy, not a flood model.
- Built-up land from WorldCover 2021 may miss houses and newer construction.
- Power lines and rail corridors are not part of the automated mask and were only checked visually. Planned projects (for example the Hassan II Stadium area) are not in the analysis.
- AI tools assisted with scripts, method choices and the website code.

## 11. Run locally
    npm install
    npm run dev

Data files are in `public/data/`.

## Author
GitHub: med-chaouki
