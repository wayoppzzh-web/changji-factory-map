import './vendor/leaflet/leaflet.js';

const leaflet = globalThis.leaflet;
const defaultCenter = { lat: 27, lon: 111 };
const individualKinds = new Set(['factory', 'project', 'person', 'member', 'origin']);
const tileUrl = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const tileCredit = '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>';
const fallbackCredit = '<a href="https://www.naturalearthdata.com/about/terms-of-use/">Natural Earth</a>';

function latLng(coordinates) {
  return leaflet.latLng(coordinates.lat, coordinates.lon);
}

function validPoint(point) {
  return Number.isFinite(point.lat) && Math.abs(point.lat) <= 90 && Number.isFinite(point.lon) && Math.abs(point.lon) <= 180;
}

function markerContent(point) {
  const content = document.createElement('div');
  const pin = document.createElement('span');
  const label = document.createElement('span');
  const aggregate = !individualKinds.has(point.kind);
  const count = Math.max(0, Number(point.count) || 0);
  const diameter = aggregate ? Math.min(46, 28 + Math.sqrt(count) * 3) : 32;
  content.className = 'street-marker-content';
  content.style.setProperty('--pin-size', diameter + 'px');
  const kind = individualKinds.has(point.kind) ? point.kind : 'cluster';
  pin.className = 'street-pin street-pin--' + kind;
  if (aggregate) pin.textContent = count;
  else {
    const glyph = document.createElement('span');
    glyph.setAttribute('aria-hidden', 'true');
    pin.append(glyph);
  }
  if (point.active) content.classList.add('is-active');
  label.className = 'street-marker-label';
  label.textContent = point.label;
  content.append(pin, label);
  return leaflet.divIcon({ className: 'street-marker', html: content, iconSize: [diameter, diameter], iconAnchor: [diameter / 2, diameter / 2] });
}

function clearLongSegments(line) {
  const sections = [[]];
  for (const [longitude, latitude] of line) {
    let last = sections.at(-1);
    if (last.length && Math.abs(last.at(-1)[1] - longitude) > 180) {
      last = [];
      sections.push(last);
    }
    last.push([latitude, longitude]);
  }
  return sections.filter(section => section.length > 1);
}

async function geometry(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error('Local map geometry unavailable');
  return response.json();
}

export function createStreetMap({ onSelect, onPlace, onViewport } = {}) {
  const element = document.getElementById('street-map');
  const offlineNotice = document.createElement('span');
  const canvas = document.createElement('div');
  offlineNotice.className = 'street-offline';
  offlineNotice.role = 'status';
  offlineNotice.hidden = true;
  canvas.className = 'street-surface';
  element.append(canvas, offlineNotice);
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const map = leaflet.map(canvas, {
    zoomControl: false, attributionControl: true, preferCanvas: true, zoomSnap: .5,
    zoomDelta: 1, minZoom: 2, maxZoom: 20, worldCopyJump: true,
    zoomAnimation: !reduceMotion, fadeAnimation: !reduceMotion
  }).setView(latLng(defaultCenter), 5);
  map.attributionControl.setPrefix(false);

  const coordsElement = document.getElementById('map-coords');
  let coordsText = '';
  function paintCoords(point) {
    /* 街区图收起时不要写读数：两个视图共用同一个元素，谁在显示谁负责。 */
    if (!coordsElement || element.hidden) return;
    const ns = point.lat >= 0 ? 'N' : 'S';
    const ew = point.lng >= 0 ? 'E' : 'W';
    const zoom = map.getZoom();
    /* 精度跟着缩放走。Z2 时画面横跨几个大洲，写到小数点后四位是假精确
       （0.0001° ≈ 11 米，而这个视野一格是一千多公里）。 */
    const digits = zoom >= 13 ? 4 : zoom >= 9 ? 3 : 2;
    const text = Math.abs(point.lat).toFixed(digits) + '° ' + ns + '   ' +
      Math.abs(point.lng).toFixed(digits) + '° ' + ew + '\n' +
      'Z ' + (Number.isInteger(zoom) ? zoom : zoom.toFixed(1)) + ' · WGS 84';
    /* 只在文字真的变了才写。地图平移时每帧都写一次 textContent，会让这块浮层
       跟着重排，叠加在移动的瓦片上就是可见的抖。 */
    if (text === coordsText) return;
    coordsText = text;
    coordsElement.textContent = text;
  }
  let coordsFrame = 0;
  map.on('mousemove', event => {
    if (coordsFrame) return;
    coordsFrame = requestAnimationFrame(() => {
      coordsFrame = 0;
      paintCoords(event.latlng);
    });
  });
  map.on('zoomend moveend', () => paintCoords(map.getCenter()));
  paintCoords(map.getCenter());
  const tiles = leaflet.tileLayer(tileUrl, {
    attribution: tileCredit, maxNativeZoom: 19, maxZoom: 20, referrerPolicy: 'strict-origin-when-cross-origin'
  });
  const fallback = leaflet.layerGroup();
  const markerLayer = leaflet.layerGroup().addTo(map);
  const markers = new Map();
  let state = { level: 'world', center: defaultCenter, points: [] };
  let needsCenter = true;
  let visible = !element.hidden;
  let placement = false;
  let offline = false;
  let language = document.documentElement.lang.startsWith('en') ? 'en' : 'zh';
  let source = 'programmatic';
  let loadedTiles = 0;
  let offlineTimer;

  function getViewport() {
    const center = map.getCenter().wrap();
    const bounds = map.getBounds();
    return {
      center: { lat: center.lat, lon: center.lng },
      zoom: map.getZoom(),
      bounds: { north: bounds.getNorth(), south: bounds.getSouth(), west: bounds.getWest(), east: bounds.getEast() }
    };
  }

  function updateNotice() {
    offlineNotice.textContent = language === 'en'
      ? 'Street tiles unavailable · pins remain usable'
      : '街道底图暂不可用 · 仍可查看点位';
    offlineNotice.hidden = !offline;
  }

  function showFallback(active) {
    if (offline === active) return;
    offline = active;
    if (active) {
      fallback.addTo(map);
      map.attributionControl.addAttribution(fallbackCredit);
    } else {
      fallback.removeFrom(map);
      map.attributionControl.removeAttribution(fallbackCredit);
    }
    updateNotice();
  }

  Promise.all([geometry('/maps/world.json'), geometry('/maps/china.json')]).then(([world, china]) => {
    const drawLine = (lines, color, weight) => {
      const segments = lines.flatMap(clearLongSegments);
      leaflet.polyline(segments, { color, weight, interactive: false }).addTo(fallback);
    };
    drawLine(world.coast, '#9cb0aa', 1.1);
    drawLine(world.borders, '#abb4a6', .9);
    drawLine(china.provinces, '#b5bdaf', .85);
    drawLine(china.rivers, '#9cbdc6', 1);
  }).catch(() => null);

  tiles.on({
    loading: () => {
      loadedTiles = 0;
      clearTimeout(offlineTimer);
      offlineTimer = setTimeout(() => {
        if (!loadedTiles) showFallback(true);
      }, 5500);
    },
    tileload: () => {
      loadedTiles++;
      showFallback(false);
    },
    load: () => {
      clearTimeout(offlineTimer);
      if (!loadedTiles) showFallback(true);
    }
  });
  if (visible) tiles.addTo(map);

  function markerAccessibleName(marker, point) {
    const node = marker.getElement();
    if (!node) return;
    node.setAttribute('aria-label', point.label);
    node.title = point.label;
  }

  function syncMarkers() {
    const visibleIds = new Set(state.points.map(point => point.id));
    for (const [id, current] of markers) {
      if (!visibleIds.has(id)) {
        markerLayer.removeLayer(current.marker);
        markers.delete(id);
      }
    }
    for (const point of state.points) {
      const current = markers.get(point.id);
      if (!current) {
        const marker = leaflet.marker(latLng(point), {
          icon: markerContent(point), keyboard: true, zIndexOffset: point.active ? 800 : 0
        }).addTo(markerLayer);
        marker.on('click', () => {
          if (placement) placePoint(marker.getLatLng());
          else onSelect?.(point.id);
        });
        markerAccessibleName(marker, point);
        markers.set(point.id, { marker, point });
        continue;
      }
      const { marker, point: previous } = current;
      if (previous.lat !== point.lat || previous.lon !== point.lon) marker.setLatLng(latLng(point));
      if (previous.label !== point.label || previous.kind !== point.kind || previous.count !== point.count || previous.active !== point.active) {
        marker.setIcon(markerContent(point));
        marker.setZIndexOffset(point.active ? 800 : 0);
        markerAccessibleName(marker, point);
      }
      current.point = point;
    }
  }

  function moveTo(center, zoom, initiatedBy = 'programmatic', animate = !reduceMotion) {
    if (!validPoint(center)) return;
    if (map.getCenter().distanceTo(latLng(center)) < .1 && map.getZoom() === zoom) return;
    map.stop();
    source = initiatedBy;
    map.setView(latLng(center), zoom, { animate });
  }

  function recenter() {
    needsCenter = false;
    const { level, center, points } = state;
    const standard = level === 'city' ? 12 : level === 'province' ? 7 : center.lon < 0 ? 4 : 5;
    const aggregates = points.filter(point => point.kind === (level === 'city' ? 'factory' : 'city'));
    if (level === 'world' || aggregates.length < 2) return moveTo(center, standard);

    const bounds = leaflet.latLngBounds([latLng(center), ...aggregates.map(latLng)]);
    const zoom = Math.max(standard - 1, Math.min(standard + 1.5, map.getBoundsZoom(bounds, false, [92, 110])));
    moveTo(center, zoom);
  }

  function placePoint(point) {
    const position = point.wrap();
    onPlace?.({ lat: position.lat, lon: position.lng });
  }

  function startUserMove() {
    source = 'user';
  }

  map.on('dragstart boxzoomstart', startUserMove);
  for (const event of ['wheel', 'touchstart', 'dblclick', 'keydown']) {
    canvas.addEventListener(event, startUserMove, { passive: true, capture: true });
  }
  map.on('moveend', () => {
    const completedSource = source;
    source = 'programmatic';
    if (visible) onViewport?.({ ...getViewport(), source: completedSource });
  });
  map.on('click', event => {
    if (placement) placePoint(event.latlng);
  });

  return {
    update({ level, center = defaultCenter, points }) {
      needsCenter ||= level !== state.level || center.lat !== state.center.lat || center.lon !== state.center.lon;
      state = { level, center, points: points.filter(validPoint) };
      if (!visible) return;
      if (needsCenter) recenter();
      syncMarkers();
    },
    setPlacement(active) {
      placement = Boolean(active && onPlace);
      element.classList.toggle('placing', placement);
    },
    setLanguage(locale) {
      language = locale;
      updateNotice();
    },
    setVisible(active) {
      if (visible === active) return;
      visible = active;
      element.hidden = !active;
      if (!active) {
        map.stop();
        clearTimeout(offlineTimer);
        tiles.removeFrom(map);
        coordsText = '';
        if (coordsElement) coordsElement.textContent = '';
        return;
      }
      map.invalidateSize({ animate: false, pan: false });
      if (needsCenter) recenter();
      syncMarkers();
      tiles.addTo(map);
      paintCoords(map.getCenter());
    },
    focus(center, zoom = map.getZoom()) {
      moveTo(center, zoom, 'programmatic', false);
    },
    fitPoints(points) {
      const coordinates = points.filter(validPoint).map(latLng);
      if (!coordinates.length) return;
      map.stop();
      source = 'programmatic';
      map.fitBounds(leaflet.latLngBounds(coordinates), { padding: [55, 60], maxZoom: 14, animate: false });
    },
    getViewport,
    zoomIn() {
      moveTo(getViewport().center, Math.min(20, map.getZoom() + 1), 'user');
    },
    zoomOut() {
      moveTo(getViewport().center, Math.max(2, map.getZoom() - 1), 'user');
    },
    recenter,
    destroy() {
      clearTimeout(offlineTimer);
      map.remove();
      element.replaceChildren();
    }
  };
}
