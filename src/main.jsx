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
  { id: 'slope', name: 'Slope', colors: ['#1a9850','#fee08b','#d73027'], labels: ['0%','Mid','15%+'] },
  { id: 'landcover', name: 'Land cover', colors: ['#006400','#ffbb22','#ffff4c','#f096ff','#fa0000','#b4b4b4','#0064c8','#0096a0'], labels: ['10 Trees','20 Shrub','30 Grass','40 Crop','50 Built-up','60 Bare','80 Water','90 Wetland'] },
  { id: 'river_dist', name: 'River distance', colors: ['#08306b','#6baed6','#f7fbff'], labels: ['0 m','Mid','3000 m+'] },
  { id: 'road_dist', name: 'Road distance', colors: ['#08306b','#6baed6','#f7fbff'], labels: ['0 m','Mid','2000 m+'] },
  { id: 'house_dist', name: 'House distance', colors: ['#d73027','#fee08b','#1a9850'], labels: ['0 m','Mid','1500 m+'] },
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
  ['Candidate sites', 'The three sites are candidates to verify, not final choices. Their ranks compare only the three manually selected sites.', 'sites'],
  ['Limits', 'Five criteria and a simple flood proxy are used. There is no soil, geology, water table, sewer network, land ownership or cost data. No field visit or sensitivity analysis was completed.', 'sites']
];
const extras = [{ id: '', name: 'Study area' }, { id: 'exclusions', name: 'Exclusions', colors: ['#626b75'], labels: ['Excluded zone'] }, { id: 'sites', name: 'Candidate sites', colors: ['#f59e0b'], labels: ['Candidate site'] }];
const options = [...extras.slice(0,1), ...layers, ...extras.slice(1)];
const dataPath = file => '/data/' + file;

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
  </>;
}

function App() {
  const container = useRef(null), map = useRef(null), sections = useRef([]);
  const [active, setActive] = useState(''), [ready, setReady] = useState(false);
  const [error, setError] = useState(''), [attempt, setAttempt] = useState(0);
  const [sites, setSites] = useState([]), [chapter, setChapter] = useState(0);
  const [opacity, setOpacity] = useState(78), [expanded, setExpanded] = useState(false);
  const boundsRef = useRef(null);
  useEffect(() => {
    let disposed = false, instance;
    setReady(false); setError('');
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
    Promise.all([read('bounds.json'), read('study_area.geojson'), read('exclusions.geojson'), read('sites.geojson'), ...layers.map(l => preload(l.id))])
      .then(([bounds, area, exclusions, candidates]) => {
        if (disposed) return;
        boundsRef.current = bounds;
        setSites([...candidates.features].sort((a,b) => a.properties.rank - b.properties.rank));
        const m = new maplibregl.Map({ container: container.current, center: bounds[0], zoom: 9,
          style: { version: 8, sources: { osm: { type: 'raster', tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], tileSize: 256, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' } },
            layers: [{ id: 'osm', type: 'raster', source: 'osm' }] } });
        instance = m; map.current = m;
        m.addControl(new maplibregl.NavigationControl(), 'top-right');
        m.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-left');
        m.on('error', e => { if (!disposed) setError(e.error?.message || 'A map image or tile could not be loaded.'); });
        m.on('load', () => {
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
          setReady(true);
        });
      }).catch(e => { if (!disposed) setError(e.message); });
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
  }, [active, ready, opacity]);
  useEffect(() => {
    let frame = 0, previous = -1;
    const update = () => {
      frame = 0;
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
    const coords = s.geometry.type === 'MultiPolygon' ? s.geometry.coordinates.flat(2) : s.geometry.coordinates.flat(1);
    const b = new maplibregl.LngLatBounds();
    coords.forEach(c => b.extend(c));
    map.current?.fitBounds(b, { padding: 60, maxZoom: 15, duration: 600 });
  }
  return <>
    <nav className="topbar" aria-label="Sections"><a className="brand" href="#study-area">Mohammedia Site Screening</a>
      <div className="nav-links"><a href="#study-area">Study area</a><a href="#suitability">Suitability</a><a href="#candidate-sites">Sites</a><a href="#limits">Limits</a></div>
    </nav>
    <header className="hero"><div><span className="eyebrow">Mohammedia · Morocco</span><h1>Wastewater site screening</h1></div>
      <p>Preliminary GIS screening for a local treatment plant with water reuse.</p></header>
    <main className="layout">
      <aside className="story" aria-label="Map story">
        {chapters.map(([title, body], i) => <section key={title} id={title.toLowerCase().replaceAll(' ', '-')} data-index={i} ref={el => sections.current[i] = el} className={chapter === i ? 'current' : ''}>
          <span className="number">{String(i + 1).padStart(2, '0')}</span><h2>{title}</h2><p>{body}</p>
          {title === 'Candidate sites' && (sites.length ? sites.map(s => <button className="site" key={s.properties.rank} onClick={() => focusSite(s)}>
            <strong>Candidate {s.properties.rank} · {s.properties.score}</strong><span>{s.properties.area_ha} ha · {s.properties.reason}</span></button>) : ready && <p>No sites available.</p>)}
        </section>)}
      </aside>
      <div className="map-panel"><div ref={container} className="map" aria-label="Interactive screening map" />
        {!ready && !error && <div className="map-status" role="status"><span className="spinner" /> Loading map layers</div>}
        {error && <div className="map-status error" role="alert"><span>Map could not fully load. {error}</span><button onClick={() => setAttempt(n => n + 1)}>Retry</button></div>}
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
