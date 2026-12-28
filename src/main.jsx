import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import maplibregl from 'maplibre-gl';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';
import 'maplibre-gl/dist/maplibre-gl.css';
import './style.css';

const layers = [
  { id: 'slope', name: 'Slope', colors: ['#1a9850','#fee08b','#d73027'], labels: ['0%','7.5%','15%+'] },
  { id: 'landcover', name: 'Land cover', colors: ['#006400','#ffbb22','#ffff4c','#f096ff','#fa0000','#b4b4b4','#0064c8','#0096a0'], labels: ['10 Trees','20 Shrub','30 Grass','40 Crop','50 Built-up','60 Bare','80 Water','90 Wetland'] },
  { id: 'river_dist', name: 'River distance', colors: ['#08306b','#6baed6','#f7fbff'], labels: ['0 m','1500 m','3000 m+'] },
  { id: 'road_dist', name: 'Road distance', colors: ['#08306b','#6baed6','#f7fbff'], labels: ['0 m','1000 m','2000 m+'] },
  { id: 'house_dist', name: 'House distance', colors: ['#d73027','#fee08b','#1a9850'], labels: ['0 m','750 m','1500 m+'] },
  { id: 'suitability', name: 'Suitability', colors: ['#d73027','#fee08b','#1a9850'], labels: ['Score 1','Score 3','Score 5'] }
];
const chapters = [
  ['Study area', 'Preliminary GIS screening for a local wastewater treatment plant with water reuse in Mohammedia, Morocco.', ''],
  ['Slope', 'Slope is derived from Copernicus DEM GLO-30. Slopes above 15% are excluded by the screening assumptions.', 'slope'],
  ['Land cover', 'ESA WorldCover 2021 supplies land cover classes. Water and herbaceous wetland are excluded.', 'landcover'],
  ['River distance', 'Distance is measured from mapped rivers and streams. Cells within 100 m are excluded.', 'river_dist'],
  ['Road distance', 'Distance from mapped roads is one of the five scored criteria.', 'road_dist'],
  ['House distance', 'Built-up land from WorldCover is used to estimate distance from houses. Cells within 300 m are excluded.', 'house_dist'],
  ['Exclusions', 'The mask also excludes cells with height above nearest drainage below 5 m. These rules are screening assumptions, not Moroccan regulations.', 'exclusions'],
  ['Suitability', 'The five criteria are combined using the supplied AHP weights. Blank areas are excluded.', 'suitability'],
  ['Candidate sites', 'The three sites are candidates to verify, not final choices. Ranks combine the AHP score with a visual check, so the first choice does not have the highest score.', 'sites'],
  ['Limits', 'Five criteria and a simple flood proxy are used. There is no soil, geology, water table, sewer network, land ownership or cost data. No field visit or sensitivity analysis was completed. Forest is not excluded, and some high-scoring areas intersect mapped forest. The official boundary of Ramsar Site 1486 (Oued El Maleh wetlands) is not clipped from the mask. Future development, including the Hassan II Stadium area, is not considered.', '']
];
const extras = [{ id: '', name: 'Study area' }, { id: 'exclusions', name: 'Exclusions', colors: ['#626b75'], labels: ['Excluded zone'] }, { id: 'sites', name: 'Candidate sites', colors: ['#f59e0b'], labels: ['Candidate site'] }];
const options = [...extras.slice(0,1), ...layers, ...extras.slice(1)];
const dataPath = file => '/data/' + file;

function geometryBounds(features) {
  const bounds = new maplibregl.LngLatBounds();
  const visit = coordinates => {
    if (typeof coordinates[0] === 'number') bounds.extend(coordinates);
    else coordinates.forEach(visit);
  };
  features.forEach(feature => visit(feature.geometry.coordinates));
  return bounds;
}

function Legend({ active }) {
  const item = options.find(l => l.id === active);
  if (!item?.colors) return <p className="legend-note"><span className="boundary-key" /> Study boundary</p>;
  const categorical = active === 'landcover';
  return <>
    <div className={categorical ? 'legend-categories' : 'legend-scale'}>
      {item.colors.map((color, i) => <div className="legend-item" key={color}>
        <span className="swatch" style={{ background: color }} /><span>{item.labels[i]}</span>
      </div>)}
    </div>
    {active === 'suitability' && <p className="legend-note">Blank = excluded</p>}
    {active === 'house_dist' && <p className="legend-note">Colours show distance, not score. Scores are highest at 800–1500 m and lower farther away.</p>}
  </>;
}

function App() {
  const container = useRef(null), map = useRef(null), sections = useRef([]);
  const hero = useRef(null), layout = useRef(null);
  const [active, setActive] = useState(''), [ready, setReady] = useState(false);
  const [error, setError] = useState(''), [attempt, setAttempt] = useState(0);
  const [sites, setSites] = useState([]), [chapter, setChapter] = useState(0);
  const [weights, setWeights] = useState([]), [loading, setLoading] = useState(true);
  const [opacity, setOpacity] = useState(78), [expanded, setExpanded] = useState(false);
  const boundsRef = useRef(null);
  const previousChapter = useRef(0);
  useEffect(() => {
    let disposed = false, instance;
    setReady(false); setLoading(true); setError('');
    const read = async file => {
      const r = await fetch(dataPath(file));
      if (!r.ok) throw new Error('Could not load ' + file);
      return r.json();
    };
    const preload = id => new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = resolve;
      image.onerror = () => reject(new Error('Could not load ' + id + '.png'));
      image.src = dataPath(id + '.png');
    });
    Promise.all([read('bounds.json'), read('study_area.geojson'), read('exclusions.geojson'), read('sites.geojson'), read('weights.json'), ...layers.map(l => preload(l.id))])
      .then(([bounds, area, exclusions, candidates, criteriaWeights]) => {
        if (disposed) return;
        boundsRef.current = bounds;
        setWeights(criteriaWeights);
        setSites([...candidates.features].sort((a,b) => a.properties.rank - b.properties.rank));
        const m = new maplibregl.Map({ container: container.current, center: bounds[0], zoom: 9,
          style: { version: 8, sources: { osm: { type: 'raster', tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], tileSize: 256, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' } },
            layers: [{ id: 'osm', type: 'raster', source: 'osm' }] } });
        instance = m; map.current = m;
        m.addControl(new maplibregl.NavigationControl(), 'top-right');
        m.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-left');
        m.on('error', e => {
          // Basemap tile failures can be transient and must not block the screening layers.
          if (!disposed && e.sourceId && e.sourceId !== 'osm' && (layers.some(l => l.id === e.sourceId) || ['area','exclusions','sites'].includes(e.sourceId))) {
            setError('Could not load ' + e.sourceId + '.');
          }
        });
        m.on('style.load', () => {
          if (disposed) return;
          for (const { id } of layers) {
            m.addSource(id, { type: 'image', url: dataPath(id + '.png'), coordinates: bounds });
            m.addLayer({ id, type: 'raster', source: id, layout: { visibility: 'none' }, paint: { 'raster-opacity': .78, 'raster-fade-duration': 0 } });
          }
          m.addSource('area', { type: 'geojson', data: area });
          m.addLayer({ id: 'area-line', type: 'line', source: 'area', paint: { 'line-color': '#123d4b', 'line-width': 2, 'line-dasharray': [3,2] } });
          m.addSource('exclusions', { type: 'geojson', data: exclusions });
          m.addLayer({ id: 'exclusions', type: 'fill', source: 'exclusions', layout: { visibility: 'none' }, paint: { 'fill-color': '#626b75', 'fill-opacity': .7 } });
          m.addSource('sites', { type: 'geojson', data: candidates });
          m.addLayer({ id: 'site-fill', type: 'fill', source: 'sites', layout: { visibility: 'none' }, paint: { 'fill-color': '#f59e0b', 'fill-opacity': .65 } });
          m.addLayer({ id: 'site-line', type: 'line', source: 'sites', layout: { visibility: 'none' }, paint: { 'line-color': '#713f12', 'line-width': 2 } });
          for (const id of ['site-fill', 'exclusions']) m.on('click', id, e => {
            const p = e.features[0].properties, content = document.createElement('div');
            content.textContent = id === 'site-fill' ? 'Candidate ' + p.rank + ' · ' + p.score + ' · ' + p.area_ha + ' ha. ' + p.reason : (p.reason || 'Excluded zone');
            new maplibregl.Popup().setLngLat(e.lngLat).setDOMContent(content).addTo(m);
          });
          m.fitBounds([bounds[3], bounds[1]], { padding: 40, duration: 0 });
          setReady(true); setLoading(false);
        });
      }).catch(e => { if (!disposed) { setError(e.message); setLoading(false); } });
    return () => { disposed = true; instance?.remove(); map.current = null; };
  }, [attempt]);
  useEffect(() => {
    if (!ready || !map.current) return;
    const m = map.current;
    for (const { id } of layers) {
      m.setLayoutProperty(id, 'visibility', active === id ? 'visible' : 'none');
      m.setPaintProperty(id, 'raster-opacity', opacity / 100);
    }
    m.setLayoutProperty('exclusions', 'visibility', active === 'exclusions' ? 'visible' : 'none');
    for (const id of ['site-fill', 'site-line']) m.setLayoutProperty(id, 'visibility', active === 'sites' ? 'visible' : 'none');
    m.setPaintProperty('exclusions', 'fill-opacity', opacity / 100);
    m.setPaintProperty('site-fill', 'fill-opacity', opacity / 100);
    m.setPaintProperty('site-line', 'line-opacity', opacity / 100);
  }, [active, ready, opacity]);
  useEffect(() => {
    if (!ready || !map.current) return;
    const m = map.current;
    if (chapter === 8 && sites.length) {
      const mobile = window.innerWidth <= 700;
      const width = m.getContainer().clientWidth;
      const padding = mobile
        ? { top: 64, bottom: 32, left: 24, right: 48 }
        : { top: 40, bottom: 32, left: Math.min(296, Math.round(width * .42)), right: 56 };
      m.fitBounds(geometryBounds(sites), { padding, maxZoom: 15, duration: 0 });
    } else if (previousChapter.current === 8 && boundsRef.current) {
      const b = boundsRef.current;
      m.fitBounds([b[3], b[1]], { padding: 40, duration: 0 });
    }
    previousChapter.current = chapter;
  }, [chapter, ready, sites]);
  useEffect(() => {
    let frame = 0, previous = -1;
    const update = () => {
      frame = 0;
      if (hero.current && layout.current) {
        const visible = Math.max(0, Math.min(hero.current.offsetHeight, hero.current.getBoundingClientRect().bottom - 56));
        layout.current.style.setProperty('--hero-visible', visible + 'px');
      }
      const threshold = window.innerHeight * (window.innerWidth <= 700 ? .76 : .35);
      let index = 0;
      sections.current.forEach((section, i) => {
        if (section && section.getBoundingClientRect().top <= threshold) index = i;
      });
      if (index !== previous) {
        previous = index; setChapter(index); setActive(chapters[index][2]);
      }
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    schedule();
    return () => { window.removeEventListener('scroll', schedule); window.removeEventListener('resize', schedule); cancelAnimationFrame(frame); };
  }, []);
  function resetView() {
    const b = boundsRef.current;
    if (b && map.current) map.current.fitBounds([b[3], b[1]], { padding: 40, duration: 0 });
  }
  function focusSite(s) {
    setActive('sites');
    const b = geometryBounds([s]);
    map.current?.fitBounds(b, { padding: 60, maxZoom: 15, duration: 600 });
  }
  return <>
    <nav className="topbar" aria-label="Sections"><a className="brand" href="#study-area">Mohammedia Site Screening</a>
      <div className="nav-links"><a href="#study-area">Study area</a><a href="#suitability">Suitability</a><a href="#candidate-sites">Sites</a><a href="#limits">Limits</a></div>
    </nav>
    <header className="hero" ref={hero}><div><span className="eyebrow">Mohammedia · Morocco</span><h1>Wastewater site screening</h1></div>
      <p>Preliminary GIS screening for a local treatment plant with water reuse.</p></header>
    <main className="layout" ref={layout}>
      <aside className="story" aria-label="Map story">
        {chapters.map(([title, body], i) => <section key={title} id={title.toLowerCase().replaceAll(' ', '-')} data-index={i} ref={el => sections.current[i] = el} className={chapter === i ? 'current' : ''}>
          <span className="number">{String(i + 1).padStart(2, '0')}</span><h2>{title}</h2><p>{body}</p>
          {title === 'Suitability' && <ul className="weights" aria-label="Criterion weights">{weights.map(w => <li key={w.criterion}>{w.criterion} · {(w.weight * 100).toFixed(1)}%</li>)}</ul>}
          {title === 'Candidate sites' && (sites.length ? sites.map(s => <button className="site" key={s.properties.rank} onClick={() => focusSite(s)}>
            <strong>Candidate {s.properties.rank} · {s.properties.score}</strong><span>{s.properties.area_ha} ha · {s.properties.reason}</span></button>) : ready && <p>No sites available.</p>)}
        </section>)}
      </aside>
      <div className="map-panel"><div ref={container} className="map" aria-label="Interactive screening map" />
        {loading && <div className="map-status" role="status"><span className="spinner" /> Loading map layers</div>}
        {error && <div className="map-status error" role="alert"><span>Map data could not fully load. {error}</span><button onClick={() => setAttempt(n => n + 1)}>Retry</button><button aria-label="Close error" onClick={() => setError('')}>Close</button></div>}
        <div className={'controls' + (expanded ? ' expanded' : '')}>
          <button className="mobile-toggle" aria-expanded={expanded} onClick={() => setExpanded(v => !v)}>Layer &amp; legend</button>
          <div className="control-content">
            <label htmlFor="layer">Map layer</label><select id="layer" value={active} onChange={e => setActive(e.target.value)}>{options.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select>
            <div className="legend" aria-label="Layer legend"><Legend active={active} /></div>
            <label htmlFor="opacity">Opacity · {opacity}%</label><input id="opacity" type="range" min="0" max="100" value={opacity} onChange={e => setOpacity(Number(e.target.value))} />
            <button className="reset" onClick={resetView} disabled={!ready}>Reset view</button>
          </div>
        </div>
      </div>
    </main>
  </>;
}
createRoot(document.getElementById('root')).render(<App />);
