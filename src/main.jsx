import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import './style.css';

const layers = [
  ['slope', 'Slope'], ['landcover', 'Land cover'], ['river_dist', 'Distance from river'],
  ['road_dist', 'Distance from road'], ['house_dist', 'Distance from houses'],
  ['suitability', 'Suitability']
];
const chapters = [
  ['Study area', 'A preliminary screening of potential locations for a local wastewater treatment plant with water reuse.', ''],
  ...layers.slice(0, 5).map(([id, label]) => [label, `Explore the supplied ${label.toLowerCase()} criterion overlay within the study area.`, id]),
  ['Exclusions', 'Excluded zones are shown in grey. Select a zone to inspect its recorded reason.', 'exclusions'],
  ['Suitability', 'The combined suitability layer uses five weighted criteria.', 'suitability'],
  ['Three candidate sites', 'These three sites are candidates to verify, not final choices. Review each site’s recorded constraints and arrange field checks.', 'sites'],
  ['Limits', 'This screening uses five criteria and a simple flood proxy. It does not include soil, geology, water table, sewer network or land ownership data. No field visit was completed. Engineering and field verification are needed.', 'sites']
];

function App() {
  const container = useRef(null), map = useRef(null);
  const [active, setActive] = useState(''), [ready, setReady] = useState(false);
  const [error, setError] = useState(''), [weights, setWeights] = useState([]);
  const [sites, setSites] = useState([]), [chapter, setChapter] = useState(0);
  const sections = useRef([]);
  useEffect(() => {
    let disposed = false;
    const read = async (file) => {
      const response = await fetch(`/data/${file}`);
      if (!response.ok) throw new Error(`Could not load ${file}`);
      return response.json();
    };
    Promise.all(['bounds.json', 'study_area.geojson', 'exclusions.geojson', 'sites.geojson', 'weights.json'].map(read))
      .then(([bounds, area, exclusions, candidates, w]) => {
        if (disposed) return;
        setWeights(w); setSites([...candidates.features].sort((a,b) => a.properties.rank - b.properties.rank));
        const m = new maplibregl.Map({ container: container.current, center: [-7.39, 33.61], zoom: 10,
          style: { version: 8, sources: { osm: { type: 'raster', tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], tileSize: 256, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' } },
            layers: [{ id: 'osm', type: 'raster', source: 'osm' }] } });
        map.current = m;
        m.addControl(new maplibregl.NavigationControl(), 'top-right');
        m.on('load', () => {
          for (const [id] of layers) {
            m.addSource(id, { type: 'image', url: `/data/${id}.png`, coordinates: bounds });
            m.addLayer({ id, type: 'raster', source: id, layout: { visibility: 'none' }, paint: { 'raster-opacity': 0.78, 'raster-fade-duration': 0 } });
          }
          m.addSource('area', { type: 'geojson', data: area });
          m.addLayer({ id: 'area-line', type: 'line', source: 'area', paint: { 'line-color': '#143f53', 'line-width': 2, 'line-dasharray': [3, 2] } });
          m.addSource('exclusions', { type: 'geojson', data: exclusions });
          m.addLayer({ id: 'exclusions', type: 'fill', source: 'exclusions', layout: { visibility: 'none' }, paint: { 'fill-color': '#626b75', 'fill-opacity': 0.7 } });
          m.addSource('sites', { type: 'geojson', data: candidates });
          m.addLayer({ id: 'site-fill', type: 'fill', source: 'sites', layout: { visibility: 'none' }, paint: { 'fill-color': '#f59e0b', 'fill-opacity': 0.65 } });
          m.addLayer({ id: 'site-line', type: 'line', source: 'sites', layout: { visibility: 'none' }, paint: { 'line-color': '#713f12', 'line-width': 2 } });
          for (const id of ['site-fill', 'exclusions']) {
            m.on('click', id, e => {
              const p = e.features[0].properties;
              const content = document.createElement('div');
              content.textContent = id === 'site-fill' ? `Candidate ${p.rank} · score ${p.score} · ${p.area_ha} ha. ${p.reason}` : (p.reason || 'Excluded zone');
              new maplibregl.Popup().setLngLat(e.lngLat).setDOMContent(content).addTo(m);
            });
          }
          m.fitBounds([bounds[3], bounds[1]], { padding: 45, duration: 0 });
          setReady(true);
        });
      }).catch(e => { if (!disposed) setError(e.message); });
    return () => { disposed = true; map.current?.remove(); map.current = null; };
  }, []);
  useEffect(() => {
    if (!ready) return;
    const m = map.current;
    for (const [id] of layers) m.setLayoutProperty(id, 'visibility', active === id ? 'visible' : 'none');
    m.setLayoutProperty('exclusions', 'visibility', active === 'exclusions' ? 'visible' : 'none');
    for (const id of ['site-fill', 'site-line']) m.setLayoutProperty(id, 'visibility', active === 'sites' ? 'visible' : 'none');
  }, [active, ready]);
  useEffect(() => {
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) if (entry.isIntersecting) {
        const index = Number(entry.target.dataset.index);
        setChapter(index); setActive(chapters[index][2]);
      }
    }, { rootMargin: '-35% 0px -50% 0px' });
    sections.current.forEach(s => s && observer.observe(s));
    return () => observer.disconnect();
  }, []);
  function selectLayer(id) { setActive(id); }
  function focusSite(feature) {
    setActive('sites');
    const pairs = feature.geometry.type === 'MultiPolygon' ? feature.geometry.coordinates.flat(2) : feature.geometry.coordinates.flat(1);
    if (pairs.length && map.current) {
      const b = new maplibregl.LngLatBounds(); pairs.forEach(c => b.extend(c));
      map.current.fitBounds(b, { padding: 90, maxZoom: 15, duration: 900 });
    }
  }
  return <main>
    <header><span className="eyebrow">Mohammedia · Oued El Maleh</span><h1>Wastewater site screening</h1><p>Explore the evidence behind three candidates for verification.</p></header>
    <div className="layout">
      <aside className="story">
        {chapters.map(([title, body], i) => <section key={title} data-index={i} ref={el => sections.current[i] = el} className={chapter === i ? 'current' : ''}>
          <span className="number">{String(i + 1).padStart(2, '0')}</span><h2>{title}</h2><p>{body}</p>
          {title === 'Suitability' && <ul>{weights.map(w => <li key={w.criterion}>{w.criterion} · {(w.weight * 100).toFixed(1)}%</li>)}</ul>}
          {title === 'Three candidate sites' && sites.map(s => <button className="site" key={s.properties.rank} onClick={() => focusSite(s)}>
            <strong>Candidate {s.properties.rank} · {s.properties.score}</strong><span>{s.properties.area_ha} ha · {s.properties.reason}</span></button>)}
        </section>)}
      </aside>
      <div className="map-panel"><div ref={container} className="map" />
        {error && <div className="notice">{error}</div>}
        <div className="controls"><label htmlFor="layer">Map layer</label><select id="layer" value={active} onChange={e => selectLayer(e.target.value)}>
          <option value="">Study area</option>{layers.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          <option value="exclusions">Exclusions</option><option value="sites">Candidate sites</option>
        </select><p>{active === 'exclusions' ? 'Grey · excluded zones' : active === 'sites' ? 'Gold · candidates to verify' : active ? 'Supplied raster overlay' : 'Dashed line · study boundary'}</p></div>
      </div>
    </div>
  </main>;
}
createRoot(document.getElementById('root')).render(<App />);
