# Redesign plan (for the coding agent)

## Rules
- Keep the scroll story: scrolling changes the map layer.
- Use only facts from `docs/DOCUMENTATION.md` and `public/data/`. Invent nothing.
- One phase at a time: build, check desktop and mobile in a browser, commit.

## Look
- Name on screen: "Mohammedia Site Screening".
- Colors: navy #123d4b, teal #1c7ea6, mint #a9dbd1, paper #f4f3ed, ink #183a48,
  site amber #f59e0b.
- Font: Inter, actually loaded (self-hosted). Type scale 14/16/20/28/44 px.
  Spacing in steps of 8 px.

## Phase 1: foundation and map
- Full-height layout: slim top bar with section links, story left, map right.
  Replace the tall header with a short hero that fits above the map.
- Add `public/favicon.svg` and link it in `index.html`; add a meta description.
- A legend for **every** layer, replacing "Supplied raster overlay":

| Layer | Legend |
|---|---|
| Slope | 0 % #1a9850, mid #fee08b, 15 %+ #d73027 |
| River distance | 0 m #08306b, mid #6baed6, 3000 m+ #f7fbff |
| Road distance | 0 m #08306b, mid #6baed6, 2000 m+ #f7fbff |
| House distance | 0 m #d73027, mid #fee08b, 1500 m+ #1a9850 |
| Suitability | score 1 #d73027, 3 #fee08b, 5 #1a9850; blank = excluded |
| Land cover | 10 #006400 trees, 20 #ffbb22 shrub, 30 #ffff4c grass, 40 #f096ff crop, 50 #fa0000 built-up, 60 #b4b4b4 bare, 80 #0064c8 water, 90 #0096a0 wetland |

- Opacity slider, "reset view" button, scale bar.
- States: loading spinner until layers are ready; error message with "Retry"
  (also for failed images and tiles); "no sites" message if the list is empty.

## Phase 2: information sections (in this order)
Overview, Study area, Methodology, Criteria, Data sources, Results,
Limitations, About. Each scroll step sets its map layer and camera.
- Methodology: a 5-step visual flow.
- Criteria: weight bars from `weights.json` plus the score tables.
- Data sources: table with links.
- Results: 3 site cards (rank, score, area, checks to do); click flies to the site.
  Say that selection was manual and ranks compare only these three.
- About: GitHub med-chaouki, technologies, link to the documentation.
- Rewrite "Explore the supplied ... overlay": say what each criterion means,
  its rule and why it matters.

## Phase 3: what makes it different
- Intro fly-in from Morocco to Mohammedia.
- Sites pulse on the Results step.
- 3D terrain toggle, only with a terrain source whose terms allow it, credited.
- Satellite basemap toggle, same condition, to check sites.
- Respect `prefers-reduced-motion`.

## Mobile
Map fixed on the top 50 % of the screen, story cards scroll below, layer
selector and legend collapse into one button, touch targets 44 px.

## Done when
- No console errors; `npm run build` passes.
- Keyboard can reach every control; text contrast is readable.
- A new visitor can say what the project is from the first screen.
