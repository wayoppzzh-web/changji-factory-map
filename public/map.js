const radians = Math.PI / 180;
const defaultCenter = { lat: 27, lon: 111 };
const minLatitude = -78;
const maxLatitude = 78;
const minimumZoom = .55;
const maximumZooms = { world: 4, province: 55, city: 145 };
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const wrap = longitude => ((longitude + 540) % 360 + 360) % 360 - 180;

export function zoomGlobe(level, current, factor) {
  return clamp(current * factor, minimumZoom, maximumZooms[level]);
}

export function globeViewport(width, height, zoom) {
  return { x: width * .5, y: height * .545, radius: Math.min(width, height) * .429 * zoom };
}

export function globeVector(longitude, latitude) {
  const lat = latitude * radians;
  const lon = longitude * radians;
  return [Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon)];
}

export function globeProjection(center, radius = 1, originX = 0, originY = 0) {
  const [cameraX, cameraY, cameraZ] = globeVector(center.lon, center.lat);
  const lon = center.lon * radians;
  const sinLon = Math.sin(lon);
  const cosLon = Math.cos(lon);
  const verticalX = -cameraY * sinLon;
  const verticalY = Math.cos(center.lat * radians);
  const verticalZ = -cameraY * cosLon;
  return ([x, y, z]) => ({
    x: originX + radius * (x * cosLon - z * sinLon),
    y: originY - radius * (x * verticalX + y * verticalY + z * verticalZ),
    depth: x * cameraX + y * cameraY + z * cameraZ
  });
}

export function globeUnproject(center, east, north) {
  const square = east * east + north * north;
  if (square > 1) return null;
  const depth = Math.sqrt(1 - square);
  const latitude = center.lat * radians;
  const sinLat = Math.sin(latitude);
  const cosLat = Math.cos(latitude);
  return {
    lat: Math.asin(clamp(north * cosLat + depth * sinLat, -1, 1)) / radians,
    lon: wrap(center.lon + Math.atan2(east, depth * cosLat - north * sinLat) / radians)
  };
}

function geoLine(line) {
  return line.map(([longitude, latitude]) => globeVector(longitude, latitude));
}

function sampleAngles(start, end, step, toVector) {
  const line = [];
  for (let angle = start; angle <= end; angle += step) line.push(toVector(angle));
  return line;
}

function gridGeometry(step) {
  const grid = [];
  for (let lat = -90 + step; lat < 90; lat += step) {
    grid.push(sampleAngles(-180, 180, Math.min(step, 3), lon => globeVector(lon, lat)));
  }
  for (let lon = -180; lon < 180; lon += step) {
    grid.push(sampleAngles(-90, 90, Math.min(step, 3), lat => globeVector(lon, lat)));
  }
  return grid;
}

function palette(context, x, y, radius, stops) {
  const gradient = context.createRadialGradient(x, y, 0, x, y, radius);
  for (const [offset, color] of stops) gradient.addColorStop(offset, color);
  return gradient;
}

function strokeGeometry(context, geometry, project, color, width) {
  context.beginPath();
  for (const line of geometry) {
    let visible = false;
    for (const vector of line) {
      const point = project(vector);
      if (point.depth > 0.002) {
        if (visible) context.lineTo(point.x, point.y);
        else context.moveTo(point.x, point.y);
      }
      visible = point.depth > 0.002;
    }
  }
  context.strokeStyle = color;
  context.lineWidth = width;
  context.stroke();
}

/* 画布上真正会变的东西只有球体那一圈。底色是静止的（见 globe.css 里的 CSS 渐变），
   球心也固定在 width/2、height*.545，缩放时只有半径变。所以每帧只需要清掉
   上一帧的球面范围再重画，不必把整幅 330 万像素重铺一遍。
   取两帧半径的较大值，缩放时不会在球外留一圈残影。 */
function sphereExtent(radius) {
  return Math.max(radius + SPHERE_PAD, radius * 1.12 + 30);
}

/* 刻度环跟着球体走，半径每帧都可能变，所以不进缓存——它只有 74 段，很便宜。 */
function paintAtlasGuide(context, width, height, x, y, radius) {
  if (radius > Math.min(width, height) * .9) return;
  const guide = radius * 1.12;
  context.strokeStyle = 'rgba(60, 60, 67, .14)';
  context.lineWidth = .65;
  context.beginPath();
  context.arc(x, y, guide, 0, Math.PI * 2);
  context.moveTo(x - guide, y);
  context.lineTo(x + guide, y);
  context.moveTo(x, y - guide);
  context.lineTo(x, y + guide);
  for (let tick = 0; tick < 72; tick++) {
    const angle = tick * Math.PI / 36;
    const cosine = Math.cos(angle);
    const sine = Math.sin(angle);
    const outer = guide + (tick % 6 === 0 ? 8 : 4);
    context.moveTo(x + guide * cosine, y + guide * sine);
    context.lineTo(x + outer * cosine, y + outer * sine);
  }
  context.stroke();
  context.fillStyle = '#86868b';
  context.font = '10px ui-monospace, monospace';
  context.textAlign = 'center';
  if (y - guide > 25) context.fillText('N', x, y - guide - 14);
  if (y + guide < height - 25) context.fillText('S', x, y + guide + 21);
}

/* 球体的明暗是一整块径向渐变，外加一层 31px 的模糊投影。这两样每帧重画一次，
   在 2044×1616 的画布上是 25ms——一帧预算的三分之二就没了，球体一转就掉帧。
   但它的形状只由半径决定，跟经纬度无关：拖动和滑行时半径根本不变。
   所以按半径分档缓存成一张贴图，命中缓存后每帧只剩一次 drawImage（约 2.4ms）。
   分档取半径的 2%，缩放时不会每帧重建，也不会看到明暗跳动。 */
let sphereCache = null;     // 惰性创建：这个模块也会被 Node 的投影测试直接 import
let sphereKey = '';
let sphereRadius = 0;
const SPHERE_PAD = 64;   // 投影要落在球外：模糊 31 的 1.5 倍再加下移 11，留到 64

function paintSphere(context, x, y, radius, density) {
  const step = Math.max(4, radius * .02);
  const quantized = Math.max(step, Math.round(radius / step) * step);
  const key = Math.round(quantized * density) + '@' + Math.round(density * 100);
  if (key !== sphereKey) {
    sphereKey = key;
    sphereRadius = quantized;
    sphereCache ||= document.createElement('canvas');
    const side = Math.ceil((quantized + SPHERE_PAD) * 2 * density);
    sphereCache.width = side;
    sphereCache.height = side;
    const cache = sphereCache.getContext('2d');
    cache.setTransform(density, 0, 0, density, 0, 0);
    const center = quantized + SPHERE_PAD;
    cache.beginPath();
    cache.arc(center, center, quantized, 0, 2 * Math.PI);
    cache.shadowColor = 'rgba(0, 0, 0, .14)';
    cache.shadowBlur = 31;
    cache.shadowOffsetY = 11;
    cache.fillStyle = palette(cache, center - quantized * .23, center - quantized * .24, quantized * 1.38, [
      [0, '#eef0f2'], [.42, '#e2e5e9'], [.75, '#cfd4da'], [1, '#bcc3cb']
    ]);
    cache.fill();
  }
  const extent = sphereRadius + SPHERE_PAD;
  context.drawImage(sphereCache, x - extent, y - extent, extent * 2, extent * 2);
  context.beginPath();
  context.arc(x, y, radius, 0, 2 * Math.PI);
  context.clip();
}

function terrainTexture(path, bounds) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext('2d', { willReadFrequently: true });
      context.drawImage(image, 0, 0);
      const { width, height } = canvas;
      const pixels = context.getImageData(0, 0, width, height).data;
      /* 采样要用到的除法在加载时算完。下面那个循环每帧要跑三十万次，
         每像素两次除法就是六十万次，光这一项就顶得上整个循环的一半。 */
      resolve({
        bounds, width, height, pixels,
        scaleX: width / (bounds.east - bounds.west),
        scaleY: height / (bounds.north - bounds.south),
        maxX: width - 1,
        maxY: height - 1
      });
    };
    image.onerror = () => reject(new Error('Could not load map relief: ' + path));
    image.src = path;
  });
}

/* 双线性采样。底图是 1620×810（每度 4.5 个纹素），球面上中心约每度 6.5 像素，
   也就是放大约 1.4 倍。原来取最近邻：转动时每个纹素的边界一跳一跳地挪半个像素，
   整片地形看起来在爬，静止时又看不出问题——这正是「转的时候纹路在动」。
   双线性把这一步抹平，代价是每像素多三次乘加。结果写进调用方给的数组，
   避免每个像素都新建数组。 */
const sampleColor = [0, 0, 0];
const detailColor = [0, 0, 0];

function sampleBilinear(texture, longitude, latitude, out = sampleColor) {
  const { bounds, width, pixels, scaleX, scaleY, maxX, maxY } = texture;
  let column = (longitude - bounds.west) * scaleX - .5;
  if (column < 0) column = 0; else if (column > maxX) column = maxX;
  let row = (bounds.north - latitude) * scaleY - .5;
  if (row < 0) row = 0; else if (row > maxY) row = maxY;
  const left = column | 0;
  const top = row | 0;
  const right = left < maxX ? left + 1 : left;
  const bottom = top < maxY ? top + 1 : top;
  const xWeight = column - left;
  const yWeight = row - top;
  const topLeft = (top * width + left) * 4;
  const topRight = (top * width + right) * 4;
  const bottomLeft = (bottom * width + left) * 4;
  const bottomRight = (bottom * width + right) * 4;
  for (let channel = 0; channel < 3; channel++) {
    const firstRow = pixels[topLeft + channel] * (1 - xWeight) + pixels[topRight + channel] * xWeight;
    const secondRow = pixels[bottomLeft + channel] * (1 - xWeight) + pixels[bottomRight + channel] * xWeight;
    out[channel] = firstRow * (1 - yWeight) + secondRow * yWeight;
  }
}

/* 反投影的三角函数只跟「这个像素落在球面的哪一点」有关，跟经度无关：
   lat 和「经度偏移」都只由 north/east 决定，绕轴转动时它们一个都不变。
   所以把这三样缓存下来，转动时每像素只剩一次加法、一次采样。
   缓存键包含半径和中心纬度，缩放或上下俯仰时自然失效。 */
let reliefCache = null;

function paintRelief(context, terrain, camera, width, height, originX, originY, radius) {
  const { canvas, pixels, world, detail } = terrain;
  /* 这里原来有个「移动时降到 0.45 分辨率、停下来再补一帧」的开关，已经删掉：
     实测省不下什么，但松手的一瞬间地形从 700×553 掉到 315×249 再放大 4.4 倍，
     纹路会当场变糊，看起来像整片地形在游。 */
  const scale = Math.min(.92, 700 / Math.max(width, height));
  const columns = Math.max(1, Math.round(width * scale));
  const rows = Math.max(1, Math.round(height * scale));
  if (canvas.width !== columns || canvas.height !== rows || !terrain.image) {
    canvas.width = columns;
    canvas.height = rows;
    terrain.image = pixels.createImageData(columns, rows);
  }
  const output = terrain.image.data;
  const lat = camera.lat * radians;
  const sinLat = Math.sin(lat);
  const cosLat = Math.cos(lat);
  const mappedX = originX * columns / width;
  const mappedY = originY * rows / height;
  const radiusX = radius * columns / width;
  const radiusY = radius * rows / height;
  const terrainBlend = clamp((camera.zoom - 1.8) / 3, 0, 1);
  const useDetail = detail && terrainBlend > .05;
  const firstRow = Math.max(0, Math.ceil(mappedY - radiusY - 1));
  const lastRow = Math.min(rows, Math.ceil(mappedY + radiusY + 1));

  const key = columns + 'x' + rows + '|' + radiusX.toFixed(2) + '|' + radiusY.toFixed(2)
    + '|' + mappedX.toFixed(2) + '|' + mappedY.toFixed(2) + '|' + camera.lat.toFixed(4);
  if (!reliefCache || reliefCache.key !== key) {
    const size = columns * rows;
    reliefCache = {
      key,
      lonOffset: new Float32Array(size),
      latitude: new Float32Array(size),
      depth: new Float32Array(size),
      ready: false
    };
  }
  const { lonOffset, latitude: latitudes, depth: depths } = reliefCache;
  const recompute = !reliefCache.ready;

  output.fill(0);
  for (let row = firstRow; row < lastRow; row++) {
    const north = (mappedY - row - .5) / radiusY;
    const extent = Math.sqrt(Math.max(0, 1 - north * north));
    const firstColumn = Math.max(0, Math.ceil(mappedX - extent * radiusX - .5));
    const lastColumn = Math.min(columns, Math.floor(mappedX + extent * radiusX + .5));
    for (let column = firstColumn; column < lastColumn; column++) {
      const east = (column + .5 - mappedX) / radiusX;
      const index = row * columns + column;
      let depth = depths[index];
      if (recompute) {
        depth = Math.sqrt(Math.max(0, 1 - north * north - east * east));
        depths[index] = depth;
        lonOffset[index] = Math.atan2(east, depth * cosLat - north * sinLat) / radians;
        latitudes[index] = Math.asin(clamp(north * cosLat + depth * sinLat, -1, 1)) / radians;
      }
      let longitude = camera.lon + lonOffset[index];
      if (longitude < -180) longitude += 360;
      if (longitude >= 180) longitude -= 360;
      const latitude = latitudes[index];
      sampleBilinear(world, longitude, latitude);
      const inDetail = useDetail && longitude >= detail.bounds.west && longitude <= detail.bounds.east
        && latitude >= detail.bounds.south && latitude <= detail.bounds.north;
      const offset = index * 4;
      const shade = .73 + depth * .22 - east * .038 + north * .025;
      if (!inDetail) {
        for (let channel = 0; channel < 3; channel++) {
          output[offset + channel] = sampleColor[channel] * shade + 11;
        }
      } else {
        smoothTerrainPixel(output, offset, detail, longitude, latitude, terrainBlend, shade);
      }
      output[offset + 3] = 255;
    }
  }
  reliefCache.ready = true;
  pixels.putImageData(terrain.image, 0, 0);
  /* 只把球面那一块放大回主画布，不是整幅。整幅是 330 万像素的插值放大，
     单这一句就 15ms；球面只占其中约六成，其余全是会被裁掉的白工。 */
  const pad = 2;
  const left = Math.max(0, mappedX - radiusX - pad);
  const top = Math.max(0, mappedY - radiusY - pad);
  const right = Math.min(columns, mappedX + radiusX + pad);
  const bottom = Math.min(rows, mappedY + radiusY + pad);
  const ratio = width / columns;
  context.drawImage(canvas,
    left, top, right - left, bottom - top,
    left * ratio, top * ratio, (right - left) * ratio, (bottom - top) * ratio);
}

function smoothTerrainPixel(output, offset, detail, longitude, latitude, blend, shade) {
  sampleBilinear(detail, longitude, latitude, detailColor);
  for (let channel = 0; channel < 3; channel++) {
    const base = sampleColor[channel];
    output[offset + channel] = (base + (detailColor[channel] - base) * blend) * shade + 11;
  }
}

function paintLandDots(context, points, project, camera, width, height) {
  const size = clamp(camera.zoom * 1.0, 1, 2.3);
  const layers = [[], [], []];
  for (const vector of points) {
    const point = project(vector);
    if (point.depth < 0.01 || point.x < 0 || point.x > width || point.y < 0 || point.y > height) continue;
    const layer = Math.min(layers.length - 1, Math.floor(point.depth * layers.length));
    layers[layer].push(point);
  }
  for (const [index, layer] of layers.entries()) {
    context.fillStyle = 'rgba(90,100,110,' + (.21 + index * .13) + ')';
    for (const point of layer) context.fillRect(point.x - size / 2, point.y - size / 2, size, size);
  }
}

function fillRegionalLand(context, geometry, project) {
  for (const polygon of geometry) {
    const rings = polygon.map(ring => ring.map(project));
    if (rings.some(ring => ring.some(point => point.depth < .01))) continue;
    context.beginPath();
    for (const ring of rings) {
      if (!ring.length) continue;
      context.moveTo(ring[0].x, ring[0].y);
      for (const point of ring.slice(1)) context.lineTo(point.x, point.y);
      context.closePath();
    }
    context.fillStyle = 'rgba(190,196,203,.5)';
    context.fill('evenodd');
    context.save();
    context.clip('evenodd');
    context.fillStyle = 'rgba(90,100,110,.10)';
    for (let row = 2; row < context.canvas.clientHeight; row += 11) {
      for (let column = row % 2; column < context.canvas.clientWidth; column += 12) {
        context.fillRect(column, row, 1, 1);
      }
    }
    context.restore();
    context.strokeStyle = 'rgba(120,130,140,.55)';
    context.lineWidth = .8;
    context.stroke();
  }
}

function positionNearest(anchor, occupied, width, height, preferred) {
  const slots = [[0, 0], [0, -43], [44, -3], [-44, -3], [1, 42], [44, 42], [-44, 42], [-44, -43], [44, -43], [84, 0], [-84, 0]];
  const fits = (x, y) => x >= 18 && y >= 18 && x <= width - 18 && y <= height - 18
    && occupied.every(point => Math.hypot(point.x - x, point.y - y) > 36);
  /* 先试上一次用的槽位。地球缓慢旋转时，两个槽位会在 36px 阈值附近交替成立，
     标记就会在两个位置之间来回跳——看起来像整张图在抖。记住上一次的选择，
     只要它仍然合法就继续用，只在真的失效时才换。 */
  if (preferred !== undefined && slots[preferred]) {
    const [dx, dy] = slots[preferred];
    const x = anchor.x + dx;
    const y = anchor.y + dy;
    if (fits(x, y)) return { x, y, slot: preferred };
  }
  for (let index = 0; index < slots.length; index++) {
    const x = anchor.x + slots[index][0];
    const y = anchor.y + slots[index][1];
    if (fits(x, y)) return { x, y, slot: index };
  }
  return { x: anchor.x, y: anchor.y, slot: undefined };
}

function markerButton(point, onSelect) {
  const button = document.createElement('button');
  button.className = 'globe-marker globe-marker--' + point.kind;
  button.type = 'button';
  button.hidden = true;
  button.setAttribute('aria-label', point.label);
  if (point.count) button.title = point.label + ' · ' + point.count;
  button.dataset.mapPoint = point.id;
  const count = Math.max(0, Number(point.count) || 0);
  let diameter = point.kind === 'member' ? 9 : 12;
  if (point.kind === 'region' || point.kind === 'city') diameter += Math.min(18, Math.sqrt(count) * 3);
  button.style.setProperty('--dot', diameter + 'px');
  button.style.setProperty('--point-glow', String(clamp(.4 + Math.sqrt(count) / 9, .4, .88)));
  const core = document.createElement('span');
  core.className = 'globe-marker-core';
  core.setAttribute('aria-hidden', 'true');
  if (point.kind === 'region' || point.kind === 'city') core.textContent = count || '';
  const label = document.createElement('span');
  label.className = 'globe-marker-label';
  label.setAttribute('aria-hidden', 'true');
  label.textContent = point.label;
  button.append(core, label);
  button.addEventListener('click', () => onSelect(point.id));
  return button;
}

async function localGeometry(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(path + ': ' + response.status);
  return response.json();
}

function fitZoom(level, center, points, width, height) {
  if (level === 'world') return 1;
  const project = globeProjection(center);
  const radius = Math.min(width, height) * .445;
  let horizontal = .001;
  let vertical = .001;
  for (const point of points) {
    const projected = project(point.vector);
    if (projected.depth <= .15) continue;
    horizontal = Math.max(horizontal, Math.abs(projected.x));
    vertical = Math.max(vertical, Math.abs(projected.y));
  }
  const horizontalZoom = width * .34 / (radius * horizontal);
  const verticalZoom = height * .33 / (radius * vertical);
  return level === 'province'
    ? clamp(Math.min(horizontalZoom, verticalZoom), 6, 21)
    : clamp(Math.min(horizontalZoom, verticalZoom), 18, 115);
}

export function createIndustryMap({ onSelect, onPlace, controls = {} }) {
  const map = document.getElementById('map-body');
  const canvas = document.getElementById('basemap');
  const markers = document.getElementById('markers');
  const zoomIn = document.getElementById(controls.zoomIn || 'zoom-in');
  const zoomOut = document.getElementById(controls.zoomOut || 'zoom-out');
  const context = canvas.getContext('2d');
  const terrainCanvas = document.createElement('canvas');
  const terrain = { canvas: terrainCanvas, pixels: terrainCanvas.getContext('2d'), world: undefined, detail: undefined };
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const geometry = { points: [], coast: [], borders: [], provinces: [], regional: [], rivers: [] };
  const graticule = gridGeometry(15);
  const regionalGraticule = {};
  const camera = { ...defaultCenter, zoom: 1 };
  const pointers = new Map();
  let state = { level: 'world', center: defaultCenter, points: [] };
  let frame;
  let placing = false;
  let shape = { width: 1, height: 1, density: 1 };
  let lastExtent = 0;   // 上一帧清掉的范围，缩放时用来盖住残影

  map.closest('.map').classList.add('industry-map');

  function measure() {
    const { width, height } = map.getBoundingClientRect();
    if (!width || !height) return;
    const density = Math.min(window.devicePixelRatio || 1, 2);
    shape = { width, height, density };
    canvas.width = Math.round(width * density);
    canvas.height = Math.round(height * density);
    lastExtent = 0;
    invalidate();
  }

  function projectMarkers(project) {
    const { width, height } = shape;
    const occupied = [];
    const prominent = state.points.find(point => point.active) || state.points.reduce((top, point) =>
      point.kind !== 'member' && (!top || top.count < point.count) ? point : top, null);
    const ordered = prominent ? [prominent, ...state.points.filter(point => point !== prominent)] : state.points;
    const compact = width < 550;
    for (const point of ordered) {
      const anchor = project(point.vector);
      const visible = anchor.depth > .045 && anchor.x > -8 && anchor.x < width + 8 && anchor.y > -8 && anchor.y < height + 8;
      point.button.hidden = !visible;
      if (!visible) continue;
      const location = positionNearest(anchor, occupied, width, height, point.slot);
      point.slot = location.slot;
      occupied.push(location);
      point.button.style.setProperty('--x', location.x + 'px');
      point.button.style.setProperty('--y', location.y + 'px');
      point.button.classList.toggle('globe-marker--labeled',
        point === prominent || point.kind === 'member' || (!compact && state.level !== 'world'));
      if (Math.hypot(location.x - anchor.x, location.y - anchor.y) > 6) {
        context.strokeStyle = 'rgba(60,60,67,.35)';
        context.lineWidth = .85;
        context.beginPath();
        context.moveTo(anchor.x, anchor.y);
        context.lineTo(location.x, location.y);
        context.stroke();
      }
    }
  }

  function paint() {
    if (!context) return;
    const { width, height, density } = shape;
    const { x, y, radius } = globeViewport(width, height, camera.zoom);
    const project = globeProjection(camera, radius, x, y);
    context.setTransform(density, 0, 0, density, 0, 0);
    /* 只清球面（含投影和刻度环）那一块，取上一帧与这一帧的较大半径。 */
    const extent = sphereExtent(radius);
    const previous = lastExtent > 0 ? lastExtent : extent;
    const clear = Math.max(extent, previous);
    lastExtent = extent;
    context.clearRect(x - clear, y - clear, clear * 2, clear * 2);
    paintAtlasGuide(context, width, height, x, y, radius);
    context.save();
    paintSphere(context, x, y, radius, density);
    if (terrain.world) paintRelief(context, terrain, camera, width, height, x, y, radius);
    const gridStep = camera.zoom > 32 ? 1 : camera.zoom > 12 ? 3 : camera.zoom > 5 ? 5 : 15;
    if (gridStep > 1) {
      const grid = gridStep === 15 ? graticule : (regionalGraticule[gridStep] ||= gridGeometry(gridStep));
      strokeGeometry(context, grid, project, 'rgba(60,60,67,.15)', .6);
    }
    if (camera.zoom < 5 || Math.abs(camera.lon - 110) > 14 || Math.abs(camera.lat - 24) > 10) {
      if (!terrain.world) paintLandDots(context, geometry.points, project, camera, width, height);
      strokeGeometry(context, geometry.coast, project, 'rgba(60,60,67,.26)', .58);
      strokeGeometry(context, geometry.borders, project, 'rgba(60,60,67,.16)', .66);
    } else {
      if (!terrain.world) fillRegionalLand(context, geometry.regional, project);
      strokeGeometry(context, geometry.rivers, project, 'rgba(0,113,227,.30)', 1.05);
    }
    if (camera.zoom > 1.25) {
      strokeGeometry(context, geometry.provinces, project, 'rgba(60,60,67,.20)', .8);
    }
    context.restore();
    if (radius < width * 1.8) {
      context.strokeStyle = 'rgba(60,60,67,.24)';
      context.lineWidth = .8;
      context.beginPath();
      context.arc(x, y, radius, 0, 2 * Math.PI);
      context.stroke();
    }
    projectMarkers(project);
  }

  // 临界阻尼弹簧：response 是「大约多久到达」，不是固定时长，所以随时可以改目标。
  function spring(from, to, response = .4) {
    return { x: from, to, v: 0, w: 2 * Math.PI / response };
  }
  function stepSpring(s, dt) {
    s.v += (-s.w * s.w * (s.x - s.to) - 2 * s.w * s.v) * dt;
    s.x += s.v * dt;
    return Math.abs(s.x - s.to) < 1e-3 && Math.abs(s.v) < 1e-2;
  }

  // 动量滑行。Apple 的滚动常数是 0.998/毫秒，但那是给无限滚动的列表用的；
  // 地球是个有限物体，0.998 会滑五秒，读起来像在漂。0.99 约一秒收住。
  const GLIDE_DECAY = .99;
  const GLIDE_STOP = 1e-5;        // 度/毫秒；低于此值肉眼看不出在动
  const GLIDE_MAX = .25;          // 度/毫秒，防止一次猛甩把地球转飞
  let motion;
  let glide;
  let lastTick = 0;

  function stopMotion() {
    motion = undefined;
    glide = undefined;
  }

  // 采样最近 100ms 的相机位置，抬手时用来算速度。
  const samples = [];
  function recordSample() {
    const t = performance.now();
    samples.push({ lon: camera.lon, lat: camera.lat, t });
    while (samples.length > 2 && t - samples[0].t > 100) samples.shift();
  }
  function releaseVelocity() {
    if (samples.length < 2) return null;
    const first = samples[0];
    const last = samples[samples.length - 1];
    const span = last.t - first.t;
    if (span < 8) return null;     // 采样太短不可信，宁可不动
    let lon = wrap(last.lon - first.lon) / span;
    let lat = (last.lat - first.lat) / span;
    const speed = Math.hypot(lon, lat);
    if (speed > GLIDE_MAX) {
      lon *= GLIDE_MAX / speed;
      lat *= GLIDE_MAX / speed;
    }
    return { lon, lat };
  }
  function startGlide(velocity) {
    if (Math.hypot(velocity.lon, velocity.lat) < 1e-5) return;
    motion = undefined;
    glide = velocity;
    invalidate();
  }

  function animate(now) {
    frame = undefined;
    /* raw 是「两帧之间真的过去了多久」，用 rAF 的时间戳算，不能用绘制结束时的时间——
       绘制结束时的时间比帧起点晚一整帧，等于把每帧的时长扣掉一次渲染耗时：
       26ms 的画一帧，滑行每帧就只按 7ms 推进，转得比手甩的慢，而且会拖很久才停。
       静止起步时 lastTick 是 0，按一帧算。
       step 用来积分弹簧：半隐式欧拉在步长过大时会发散，所以单独限到 1/30 秒。 */
    const raw = lastTick ? Math.min((now - lastTick) / 1000, .1) : 1 / 60;
    const step = Math.min(raw, 1 / 30);
    lastTick = now;
    if (motion) {
      const settled = [
        stepSpring(motion.lat, step),
        stepSpring(motion.lon, step),
        stepSpring(motion.zoom, step),
      ].every(Boolean);
      camera.lat = clamp(motion.lat.x, minLatitude, maxLatitude);
      camera.lon = wrap(motion.lon.x);
      camera.zoom = Math.exp(motion.zoom.x);
      if (settled) motion = undefined;
    }
    if (glide) {
      const decay = GLIDE_DECAY ** (raw * 1000);
      glide.lon *= decay;
      glide.lat *= decay;
      if (Math.abs(glide.lon) < GLIDE_STOP && Math.abs(glide.lat) < GLIDE_STOP) {
        glide = undefined;
      } else {
        const lat = camera.lat + glide.lat * raw * 1000;
        // 撞到南北边界立刻收速，否则会贴着边持续抖。
        if (lat <= minLatitude || lat >= maxLatitude) glide.lat = 0;
        camera.lat = clamp(lat, minLatitude, maxLatitude);
        camera.lon = wrap(camera.lon + glide.lon * raw * 1000);
      }
    }
    paint();
    if (motion || glide) invalidate();
    else lastTick = 0;   // 动画收住，下次从静止起算，第一帧不会吃到一个巨大的时间差
  }

  function invalidate() {
    if (frame) return;
    frame = requestAnimationFrame(animate);
  }

  function flyToCenter() {
    const to = { ...state.center, zoom: fitZoom(state.level, state.center, state.points, shape.width, shape.height) };
    stopMotion();
    if (reducedMotion) {
      Object.assign(camera, to);
      invalidate();
      return;
    }
    // 从当前屏上值起跳；经度取最短弧，避免跨日界线绕一圈。
    motion = {
      lat: spring(camera.lat, to.lat),
      lon: spring(camera.lon, camera.lon + wrap(to.lon - camera.lon)),
      zoom: spring(Math.log(camera.zoom), Math.log(to.zoom)),
    };
    invalidate();
  }

  function zoom(factor) {
    stopMotion();
    camera.zoom = zoomGlobe(state.level, camera.zoom, factor);
    invalidate();
  }

  zoomIn.addEventListener('click', () => zoom(1.25));
  zoomOut.addEventListener('click', () => zoom(.8));
  document.getElementById(controls.recenter || 'recenter').addEventListener('click', flyToCenter);
  map.addEventListener('wheel', event => {
    event.preventDefault();
    zoom(Math.exp(clamp(-event.deltaY, -260, 260) * .0017));
  }, { passive: false });
  /* 指针捕获丢了的兜底。切窗口、系统弹窗、拖出浏览器边界时 pointerup 可能收不到，
     `pointers` 里就会留着一个永远不会被删的条目——此后鼠标一动地球就跟着转，
     看起来就是「自己会转」。两个出口：窗口失焦时清空，以及在下一次移动时
     发现按键其实已经松开就自愈。 */
  function dropPointers() {
    if (!pointers.size) return;
    for (const id of pointers.keys()) {
      try { map.releasePointerCapture(id); } catch { /* 捕获已经不存在了 */ }
    }
    pointers.clear();
    samples.length = 0;
    map.classList.remove('dragging');
  }
  window.addEventListener('blur', dropPointers);
  document.addEventListener('visibilitychange', () => { if (document.hidden) dropPointers(); });

  map.addEventListener('pointerdown', event => {
    if (placing || event.target.closest('button') || event.button !== 0) return;
    stopMotion();
    samples.length = 0;
    map.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    map.classList.add('dragging');
  });
  map.addEventListener('click', event => {
    if (!placing || event.target.closest('button')) return;
    const { left, top } = map.getBoundingClientRect();
    const { x, y, radius } = globeViewport(shape.width, shape.height, camera.zoom);
    const coordinates = globeUnproject(camera, (event.clientX - left - x) / radius,
      (y - event.clientY + top) / radius);
    if (coordinates) onPlace(coordinates);
  });
  map.addEventListener('pointermove', event => {
    const previous = pointers.get(event.pointerId);
    if (!previous) return;
    if (event.buttons === 0) { dropPointers(); return; }
    const point = { x: event.clientX, y: event.clientY };
    const other = [...pointers.entries()].find(([id]) => id !== event.pointerId)?.[1];
    pointers.set(event.pointerId, point);
    if (other) {
      const before = Math.hypot(previous.x - other.x, previous.y - other.y);
      const after = Math.hypot(point.x - other.x, point.y - other.y);
      if (before > 10 && after > 10) zoom(after / before);
      return;
    }
    const multiplier = 165 / (Math.min(shape.width, shape.height) * camera.zoom);
    camera.lon = wrap(camera.lon - (point.x - previous.x) * multiplier);
    camera.lat = clamp(camera.lat + (point.y - previous.y) * multiplier, minLatitude, maxLatitude);
    recordSample();
    invalidate();
  });
  /* 制图签名：指针停在地球上时，右上角读出真实经纬度。
     这是反投影算出来的，不是装饰——和街区图的坐标读数同位置、同格式，
     两个视图切换时读数不断档。canvas 尺寸为 0 说明当前是街区图，交给它自己写。 */
  const coordsElement = document.getElementById('map-coords');
  let coordsFrame = 0;
  let coordsText = '';
  function paintGlobeCoords(event) {
    if (!coordsElement || !canvas.offsetWidth) return;
    const bounds = map.getBoundingClientRect();
    const { x, y, radius } = globeViewport(shape.width, shape.height, camera.zoom);
    const point = globeUnproject(camera,
      (event.clientX - bounds.left - x) / radius,
      (y - (event.clientY - bounds.top)) / radius);
    /* 指针滑出球面时保留上一次有效读数，不清空。清空会让这块浮层在球体边缘
       反复显示/隐藏——一个带 backdrop-filter 的元素每帧增删合成层，
       球体边缘就会闪。离开地图时才清。 */
    if (!point) return;
    const ns = point.lat >= 0 ? 'N' : 'S';
    const ew = point.lon >= 0 ? 'E' : 'W';
    const text = Math.abs(point.lat).toFixed(2) + '° ' + ns + '   '
      + Math.abs(point.lon).toFixed(2) + '° ' + ew + '\n'
      + 'Z ' + camera.zoom.toFixed(1) + ' · WGS 84';
    if (text === coordsText) return;   // 指针动一像素不必重排一次
    coordsText = text;
    coordsElement.textContent = text;
  }
  map.addEventListener('pointermove', event => {
    if (pointers.size || coordsFrame) return;
    coordsFrame = requestAnimationFrame(() => { coordsFrame = 0; paintGlobeCoords(event); });
  });
  map.addEventListener('pointerleave', () => {
    if (!pointers.size) { coordsText = ''; if (coordsElement) coordsElement.textContent = ''; }
  });

  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    map.addEventListener(event, pointer => {
      pointers.delete(pointer.pointerId);
      if (pointers.size) return;
      map.classList.remove('dragging');
      // 只在真的抬手时接手速度；取消或丢失捕获不该把地球甩出去。
      const velocity = pointer.type === 'pointerup' ? releaseVelocity() : null;
      samples.length = 0;
      if (velocity && !reducedMotion) startGlide(velocity);
    });
  }
  if (!map.hasAttribute('tabindex')) map.tabIndex = 0;
  map.addEventListener('keydown', event => {
    const deltas = { ArrowLeft: [0, -9], ArrowRight: [0, 9], ArrowUp: [8, 0], ArrowDown: [-8, 0] };
    if (event.target !== map || !Object.hasOwn(deltas, event.key)) return;
    event.preventDefault();
    stopMotion();
    const [lat, lon] = deltas[event.key];
    camera.lat = clamp(camera.lat + lat / camera.zoom, minLatitude, maxLatitude);
    camera.lon = wrap(camera.lon + lon / camera.zoom);
    invalidate();
  });
  new ResizeObserver(measure).observe(map);
  measure();

  terrainTexture('/maps/relief-world.jpg', { west: -180, east: 180, south: -90, north: 90 }).then(texture => {
    terrain.world = texture;
    invalidate();
  }).catch(() => null);
  terrainTexture('/maps/relief-east-asia.jpg', { west: 82, east: 142, south: 9, north: 48 }).then(texture => {
    terrain.detail = texture;
    invalidate();
  }).catch(() => null);

  localGeometry('/maps/world.json').then(world => {
    geometry.points = geoLine(world.points);
    geometry.coast = world.coast.map(geoLine);
    geometry.borders = world.borders.map(geoLine);
    invalidate();
  }).catch(error => console.error(error));
  localGeometry('/maps/china.json').then(china => {
    geometry.provinces = china.provinces.map(geoLine);
    geometry.regional = china.coast.map(polygon => polygon.map(geoLine));
    geometry.rivers = china.rivers.map(geoLine);
    invalidate();
  }).catch(error => console.error(error));

  return {
    setPlacement(active) {
      placing = Boolean(active && onPlace);
      map.classList.toggle('placing', placing);
    },
    update({ level, center = defaultCenter, points }) {
      const cameraChanged = level !== state.level || center.lat !== state.center.lat || center.lon !== state.center.lon;
      state = {
        level,
        center,
        points: points.map(point => ({
          ...point,
          vector: globeVector(point.lon, point.lat),
          button: markerButton(point, onSelect)
        }))
      };
      markers.replaceChildren(...state.points.map(point => point.button));
      if (cameraChanged) flyToCenter();
      else invalidate();
    }
  };
}
