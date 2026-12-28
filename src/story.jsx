import React from 'react';

export const sections = [
  ['Overview', 'overview', ''],
  ['Study area', 'study-area', ''],
  ['Methodology', 'methodology', 'exclusions'],
  ['Criteria', 'criteria', 'slope'],
  ['Data sources', 'data-sources', ''],
  ['Results', 'results', 'sites'],
  ['Limitations', 'limitations', ''],
  ['About', 'about', '']
];

const criteria = [
  { id: 'slope', name: 'Slope', meaning: 'Slope is derived from Copernicus DEM GLO-30 and expressed as a percentage. Cells above 15% are excluded. Lower slopes receive higher scores.',
    columns: ['Slope %', 'Score'], rows: [['≤ 2', 5], ['≤ 5', 4], ['≤ 8', 3], ['≤ 10', 2], ['> 10', 1]] },
  { id: 'river_dist', name: 'River distance', meaning: 'Distance from mapped rivers and streams is measured in metres. Cells less than 100 m away are excluded. Shorter distances receive higher scores. The site notes identify proximity to the river as useful for discharging treated water.',
    columns: ['River distance (m)', 'Score'], rows: [['≤ 300', 5], ['≤ 600', 4], ['≤ 1000', 3], ['≤ 2000', 2], ['> 2000', 1]] },
  { id: 'road_dist', name: 'Road distance', meaning: 'Distance from mapped roads is measured in metres. Shorter distances receive higher scores, reflecting road access in the screening.',
    columns: ['Road distance (m)', 'Score'], rows: [['≤ 200', 5], ['≤ 500', 4], ['≤ 1000', 3], ['≤ 2000', 2], ['> 2000', 1]] },
  { id: 'house_dist', name: 'Distance from houses', meaning: 'WorldCover built-up land is used as a proxy for houses. Cells less than 300 m away are excluded. Scores are highest at 800–1500 m and lower farther away. This criterion has the largest AHP weight.',
    columns: ['House distance (m)', 'Score'], rows: [['Under 500', 2], ['500 to 800', 4], ['800 to 1500', 5], ['1500 to 2500', 3], ['2500 or more', 2]] },
  { id: 'landcover', name: 'Land cover', meaning: 'ESA WorldCover classes are scored by land cover type. Water and herbaceous wetland are excluded. Bare or sparse land receives the highest score.',
    columns: ['Land cover', 'Score'], rows: [['Bare or sparse (60)', 5], ['Grassland (30), shrubland (20)', 4], ['Cropland (40)', 3], ['Any other', 1]] }
];

const sources = [
  ['Boundary', 'geoBoundaries 6.0 ADM2', 'Study area', 'https://www.geoboundaries.org/'],
  ['Elevation', 'Copernicus DEM GLO-30', 'Slope', 'https://developers.google.com/earth-engine/datasets/catalog/COPERNICUS_DEM_GLO30'],
  ['Land cover', 'ESA WorldCover 2021 v200', 'Land score, houses, water, wetland', 'https://developers.google.com/earth-engine/datasets/catalog/ESA_WorldCover_v200'],
  ['Height above nearest drainage', 'MERIT Hydro v1.0.1', 'Flood proxy', 'https://developers.google.com/earth-engine/datasets/catalog/MERIT_Hydro_v1_0_1'],
  ['Rivers', 'OpenStreetMap', 'River distance', 'https://www.openstreetmap.org/'],
  ['Roads', 'OpenStreetMap', 'Road distance', 'https://www.openstreetmap.org/']
];
const workflow = [
  ['Export inputs', 'Export boundary, elevation, slope, land cover and HAND from Earth Engine.'],
  ['Prepare rivers and roads', 'Reproject to EPSG:32629, clip to a 2 km buffer and rasterize on the slope grid.'],
  ['Measure distances', 'Calculate river, road and built-up land distances in metres.'],
  ['Score and mask', 'Apply the exclusion rules, score five criteria from 1 to 5 and combine them with AHP weights.'],
  ['Review patches', 'Keep pixels scoring at least 4, polygonize, retain patches of at least 5 ha and review candidates visually.']
];
const limits = 'No soil, geology, water table, sewer network, land ownership or cost data were included. No field visit or sensitivity analysis was completed. HAND is a simple flood proxy, not a flood model. WorldCover 2021 built-up land may miss houses and newer construction. Power lines and rail corridors are not part of the automated mask and were only checked visually. Forest is not excluded, and some high-scoring areas intersect mapped forest. The official boundary of Ramsar Site 1486 (Oued El Maleh wetlands) is not clipped from the mask. Future development, including the Hassan II Stadium area, is not considered.';

function ScoreTable({ criterion }) {
  return <table><thead><tr>{criterion.columns.map(c => <th key={c} scope="col">{c}</th>)}</tr></thead>
    <tbody>{criterion.rows.map(([range, score]) => <tr key={range}><td>{range}</td><td>{score}</td></tr>)}</tbody></table>;
}

export function Story({ weights, sites, ready, focusSite, registerStep, chapter }) {
  return <aside className="story" aria-label="Map story">
    {sections.map(([title, id, layer], index) => <section key={id} id={id}
      ref={el => registerStep(id, el, layer)} className={chapter === index ? 'current' : ''}>
      <span className="number">{String(index + 1).padStart(2, '0')}</span><h2>{title}</h2>
      {id === 'overview' && <p>Preliminary GIS screening of places for a local wastewater treatment plant with water reuse in Mohammedia, Morocco. This is not an engineering or siting study.</p>}
      {id === 'study-area' && <>
        <p>The geoBoundaries ADM2 boundary used here covers about 279 km². It was computed from the published GeoJSON and has not been checked against official limits.</p>
        <p>A 2020-era press article reports that wastewater is sent to the Sidi Bernoussi (Eaucean) station. The current status is unverified. <a href="https://aujourdhui.ma/economie/lydec-la-durabilite-comme-leitmotiv">Read the article</a>.</p>
      </>}
      {id === 'methodology' && <>
        <ol className="flow">{workflow.map(([name, text]) => <li key={name}><strong>{name}</strong><p>{text}</p></li>)}</ol>
        <p>About 61 km², or 22% of the study area, remains scored. The exclusion rules are screening assumptions, not Moroccan regulations.</p>
        <details><summary>Exclusion rules</summary><ul>
          <li>At least 300 m from built-up land and 100 m from rivers or streams.</li>
          <li>Slope at most 15% and height above nearest drainage at least 5 m.</li>
          <li>Exclude water (80) and herbaceous wetland (90).</li>
        </ul></details>
      </>}
      {id === 'criteria' && <>
        <p>Five criteria are scored from 1 to 5 and combined using AHP weights. The consistency ratio is 0.007 against a limit of 0.10. AI assisted the proposed judgments, which were adopted without an expert panel.</p>
        <ul className="weight-bars" aria-label="Criterion weights">{weights.map(w => <li key={w.criterion}>
          <div><span>{w.criterion}</span><strong>{(w.weight * 100).toFixed(1)}%</strong></div>
          <span className="weight-track"><span style={{ width: (w.weight * 100) + '%' }} /></span>
        </li>)}</ul>
        {criteria.map(c => <article className="criterion" key={c.id}
          ref={el => registerStep('criterion-' + c.id, el, c.id, index)}>
          <h3>{c.name}</h3><p>{c.meaning}</p><ScoreTable criterion={c} />
        </article>)}
        <article className="criterion" ref={el => registerStep('combined-score', el, 'suitability', index)}>
          <h3>Combined suitability</h3><p>The weighted overlay is multiplied by the exclusion mask. Blank areas are excluded.</p>
        </article>
      </>}
      {id === 'data-sources' && <>
        <div className="table-wrap"><table><thead><tr><th scope="col">Data</th><th scope="col">Source</th><th scope="col">Use</th></tr></thead>
          <tbody>{sources.map(([data, source, use, url]) => <tr key={data}><td>{data}</td><td><a href={url}>{source}</a></td><td>{use}</td></tr>)}</tbody></table></div>
        <p>OSM data was downloaded in December 2026. © OpenStreetMap contributors (ODbL). Check provider licence and attribution terms before reuse.</p>
        <p>Analysis used a 30 m EPSG:32629 grid. GeoJSON uses EPSG:4326 and PNG overlays use EPSG:3857.</p>
      </>}
      {id === 'results' && <>
        <p>There were 11 candidate patches with mean scores from 4.02 to 4.31. Three preliminary candidates were selected manually by visual review. A patch in mapped forest was rejected. Their scores are too close to separate them on score alone. Candidate 1 is the preferred site to verify because no power line or rail crossing was seen on it, although its score is the lowest of the three. Ranks compare only these three sites. Verify each candidate before any choice.</p>
        {sites.length ? sites.map(s => <button className="site" key={s.properties.rank} onClick={() => focusSite(s)}>
          <strong>Candidate {s.properties.rank}</strong><span>Score {s.properties.score} · {s.properties.area_ha} ha</span>
          <span>{s.properties.reason}</span></button>) : ready && <p>No sites available.</p>}
      </>}
      {id === 'limitations' && <><p>{limits}</p><p>AI tools assisted with scripts, method choices and website code.</p></>}
      {id === 'about' && <>
        <p>Code by <a href="https://github.com/med-chaouki">med-chaouki</a>. The website uses React 19, Vite 6 and MapLibre GL 5, hosted statically on Vercel.</p>
        <p>Data extraction used Google Earth Engine. Analysis used QGIS, GDAL and QuickOSM. Python, GDAL and NumPy were used for web export.</p>
        <p><a href="https://github.com/med-chaouki/step-mohammedia/blob/main/docs/DOCUMENTATION.md">Technical documentation</a> · <a href="https://github.com/med-chaouki/step-mohammedia">Repository</a></p>
      </>}
    </section>)}
  </aside>;
}
