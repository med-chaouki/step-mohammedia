import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import maplibregl from 'maplibre-gl';
import { Story, sections as storySections } from './story.jsx';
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
const extras = [{ id: '', name: 'Study area' }, { id: 'exclusions', name: 'Exclusions', colors: ['#626b75'], labels: ['Excluded zone'] }, { id: 'sites', name: 'Candidate sites', colors: ['#1c7ea6','#f59e0b'], labels: ['Rank 1','Ranks 2–3'] }];
const options = [...extras.slice(0,1), ...layers, ...extras.slice(1)];
const dataPath = file => '/data/' + file;
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function geometryBounds(features) {
  const bounds = new maplibregl.LngLatBounds();
  const visit = coordinates => {
    if (typeof coordinates[0] === 'number') bounds.extend(coordinates);
    else coordinates.forEach(visit);
  };
  features.forEach(feature => visit(feature.geometry.coordinates));
  return bounds;
}

// Find an interior point on a horizontal scanline, including polygon holes.
function siteLabelPoint(feature) {
  const polygons = feature.geometry.type === 'MultiPolygon'
    ? feature.geometry.coordinates : [feature.geometry.coordinates];
  let best = null, longest = -1;
  for (const polygon of polygons) {
    const ys = polygon[0].map(p => p[1]);
    const y = (Math.min(...ys) + Math.max(...ys)) / 2;
    const crossings = [];
    for (const ring of polygon) {
      for (let i = 1; i < ring.length; i++) {
        const [a, b] = [ring[i - 1], ring[i]];
        if ((a[1] > y) !== (b[1] > y)) {
          crossings.push(a[0] + (y - a[1]) * (b[0] - a[0]) / (b[1] - a[1]));
        }
      }
    }
    crossings.sort((a, b) => a - b);
    for (let i = 0; i + 1 < crossings.length; i += 2) {
      const width = crossings[i + 1] - crossings[i];
      if (width > longest) {
        longest = width;
        best = [(crossings[i] + crossings[i + 1]) / 2, y];
      }
    }
  }
  return best;
}

function sitePadding(map) {
  return window.innerWidth <= 700
    ? { top: 64, bottom: 32, left: 24, right: 48 }
    : { top: 40, bottom: 32, left: Math.min(296, Math.round(map.getContainer().clientWidth * .42)), right: 56 };
}

function fitResults(map, sites) {
  if (!sites.length) return;
  map.fitBounds(geometryBounds(sites), { padding: sitePadding(map), maxZoom: 15, duration: 0 });
}

function Legend({ active }) {
  const item = options.find(l => l.id === active);
  if (!item?.colors) return <p className="legend-note"><span className="boundary-key" /> Study boundary</p>;
  const categorical = active === 'landcover';
  return <>
    <div className={categorical || active === 'sites' ? 'legend-categories' : 'legend-scale'}>
      {item.colors.map((color, i) => <div className="legend-item" key={color}>
        <span className="swatch" style={{ background: color }} /><span>{item.labels[i]}</span>
      </div>)}
    </div>
    {active === 'suitability' && <p className="legend-note">Blank = excluded</p>}
    {active === 'house_dist' && <p className="legend-note">Colours show distance, not score. Scores are highest at 800–1500 m and lower farther away.</p>}
  </>;
}

function App() {
  const container = useRef(null), map = useRef(null);
  const hero = useRef(null), layout = useRef(null);
  const [active, setActive] = useState(''), [ready, setReady] = useState(false);
  const [error, setError] = useState(''), [attempt, setAttempt] = useState(0);
  const [sites, setSites] = useState([]), [chapter, setChapter] = useState(0);
  const [weights, setWeights] = useState([]), [loading, setLoading] = useState(true);
  const [step, setStep] = useState('overview');
  const [opacity, setOpacity] = useState(78), [expanded, setExpanded] = useState(false);
  const boundsRef = useRef(null);
  const siteMarkers = useRef([]);
  const previousStep = useRef('');
  const introPlayed = useRef(false);
  const introFlying = useRef(false);
  const initialHash = useRef(window.location.hash);
  const hashScrolled = useRef(false);
  const registerStep = (id, element, layer, chapterIndex) => {
    if (!element) return;
    element.dataset.storyStep = id;
    element.dataset.layer = layer;
    element.dataset.chapter = chapterIndex ?? storySections.findIndex(s => s[1] === id);
  };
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
          m.addLayer({ id: 'site-fill', type: 'fill', source: 'sites', layout: { visibility: 'none' }, paint: { 'fill-color': ['case', ['==', ['to-number', ['get', 'rank']], 1], '#1c7ea6', '#f59e0b'], 'fill-opacity': .65 } });
          m.addLayer({ id: 'site-line', type: 'line', source: 'sites', layout: { visibility: 'none' }, paint: { 'line-color': '#713f12', 'line-width': 2 } });
          siteMarkers.current = candidates.features.flatMap(feature => {
            const point = siteLabelPoint(feature);
            if (!point) return [];
            const label = document.createElement('span');
            label.className = 'site-rank-label' + (Number(feature.properties.rank) === 1 ? ' preferred' : '');
            label.textContent = String(feature.properties.rank);
            label.setAttribute('aria-hidden', 'true');
            label.hidden = true;
            return [new maplibregl.Marker({ element: label }).setLngLat(point).addTo(m)];
          });
          for (const id of ['site-fill', 'exclusions']) m.on('click', id, e => {
            const p = e.features[0].properties, content = document.createElement('div');
            content.textContent = id === 'site-fill' ? 'Candidate ' + p.rank + ' · ' + p.score + ' · ' + p.area_ha + ' ha. ' + p.reason : (p.reason || 'Excluded zone');
            new maplibregl.Popup().setLngLat(e.lngLat).setDOMContent(content).addTo(m);
          });
          m.fitBounds([bounds[3], bounds[1]], { padding: 40, duration: 0 });
          setReady(true); setLoading(false);
        });
      }).catch(e => { if (!disposed) { setError(e.message); setLoading(false); } });
    return () => {
      disposed = true;
      siteMarkers.current.forEach(marker => marker.remove());
      siteMarkers.current = [];
      instance?.remove(); map.current = null;
    };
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
    siteMarkers.current.forEach(marker => { marker.getElement().hidden = active !== 'sites'; });
  }, [active, ready, opacity]);
  useEffect(() => {
    if (!ready || !map.current) return;
    const m = map.current;
    if (step === 'results' && sites.length) {
      fitResults(m, sites);
    } else if (previousStep.current !== step && boundsRef.current) {
      const b = boundsRef.current;
      if (!introPlayed.current && !initialHash.current && step === 'overview' && !reducedMotion()) {
        introPlayed.current = true;
        const destination = m.cameraForBounds([b[3], b[1]], { padding: 40 });
        m.jumpTo({ center: [-7, 32], zoom: 5 });
        if (destination) {
          introFlying.current = true;
          m.once('moveend', () => { introFlying.current = false; });
          m.flyTo({ ...destination, duration: 2600, essential: false });
        }
      } else {
        m.fitBounds([b[3], b[1]], { padding: 40, duration: 0 });
      }
    }
    introPlayed.current = true;
    previousStep.current = step;
  }, [step, ready, sites]);
  useEffect(() => {
    if ((!ready && !error) || !initialHash.current || hashScrolled.current) return;
    if (window.location.hash !== initialHash.current) return;
    let id;
    try {
      id = decodeURIComponent(initialHash.current.slice(1));
    } catch {
      return;
    }
    const target = document.getElementById(id);
    if (!target) return;
    const frame = requestAnimationFrame(() => {
      if (window.location.hash !== initialHash.current) return;
      target.scrollIntoView({ block: 'start', behavior: 'instant' });
      hashScrolled.current = true;
    });
    return () => cancelAnimationFrame(frame);
  }, [ready, error]);
  useEffect(() => {
    siteMarkers.current.forEach(marker => {
      marker.getElement().classList.toggle('pulsing', step === 'results');
    });
  }, [step, ready]);
  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const change = () => {
      if (preference.matches && introFlying.current && map.current && boundsRef.current) {
        const b = boundsRef.current;
        map.current.stop().fitBounds([b[3], b[1]], { padding: 40, duration: 0 });
        introFlying.current = false;
      }
    };
    preference.addEventListener('change', change);
    return () => preference.removeEventListener('change', change);
  }, []);
  useEffect(() => {
    if (!ready || !map.current) return;
    let width = window.innerWidth, frame = 0;
    const resize = () => {
      if (width === window.innerWidth) return;
      width = window.innerWidth;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const m = map.current;
        if (!m) return;
        m.resize();
        if (step === 'results') fitResults(m, sites);
        else if (boundsRef.current) {
          const b = boundsRef.current;
          m.fitBounds([b[3], b[1]], { padding: 40, duration: 0 });
        }
      });
    };
    window.addEventListener('resize', resize);
    return () => { window.removeEventListener('resize', resize); cancelAnimationFrame(frame); };
  }, [ready, step, sites]);
  useEffect(() => {
    let frame = 0, previous = -1;
    const update = () => {
      frame = 0;
      if (hero.current && layout.current) {
        const visible = Math.max(0, Math.min(hero.current.offsetHeight, hero.current.getBoundingClientRect().bottom - 56));
        layout.current.style.setProperty('--hero-visible', visible + 'px');
      }
      const threshold = window.innerHeight * (window.innerWidth <= 700 ? .76 : .35);
      const targets = layout.current?.querySelectorAll('[data-story-step]');
      if (!targets?.length) return;
      let current = targets[0];
      targets.forEach(target => {
        if (target.getBoundingClientRect().top <= threshold) current = target;
      });
      if (current.dataset.storyStep !== previous) {
        previous = current.dataset.storyStep;
        setStep(previous); setChapter(Number(current.dataset.chapter)); setActive(current.dataset.layer);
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
    if (map.current) map.current.fitBounds(b, { padding: sitePadding(map.current), maxZoom: 15, duration: reducedMotion() ? 0 : 600 });
  }
  return <>
    <nav className="topbar" aria-label="Sections"><a className="brand" href="#overview">Mohammedia Site Screening</a>
      <div className="nav-links">{storySections.map(([title, id]) => <a key={id} href={'#' + id}>{title}</a>)}</div>
    </nav>
    <header className="hero" ref={hero}><div><span className="eyebrow">Mohammedia · Morocco</span><h1>Wastewater site screening</h1></div>
      <p>Preliminary GIS screening for a local treatment plant with water reuse.</p></header>
    <main className="layout" ref={layout}>
      <Story weights={weights} sites={sites} ready={ready} focusSite={focusSite} registerStep={registerStep} chapter={chapter} />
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
