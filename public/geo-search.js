const homeProvince = 'guangdong';

function poi(id, cityId, name, english, lat, lon, aliases = []) {
  return { id, cityId, provinceId: homeProvince, name, en: { name: english }, lat, lon, aliases, kind: 'poi', source: 'local' };
}

const places = [
  poi('lecong', 'foshan', '乐从镇', 'Lecong Town', 22.957, 113.099, ['乐从', '顺德乐从', '乐从家具城', 'Lecong Furniture Town']),
  poi('louvre-furniture', 'foshan', '罗浮宫国际家居博览中心', 'Louvre International Furniture Exhibition Center', 22.94747, 113.08394,
    ['罗浮宫', '罗浮宫家具城', '罗浮宫家具博览中心', 'Louvre Furniture Mall', 'Louvre Furniture Center']),
  poi('foshan-shunde', 'foshan', '顺德区', 'Shunde District', 22.805, 113.294, ['顺德', 'Shunde']),
  poi('shenzhen-nanshan', 'shenzhen', '南山区', 'Nanshan District', 22.533, 113.931, ['南山', 'Nanshan']),
  poi('huaqiangbei', 'shenzhen', '华强北', 'Huaqiangbei', 22.54482, 114.08154, ['华强北地铁站', '华强北电子市场', 'Huaqiang North']),
  poi('shenzhen-north', 'shenzhen', '深圳北站', 'Shenzhen North Railway Station', 22.61311, 114.02524, ['深圳北', 'Shenzhen North', 'Shenzhen North Station']),
  poi('songshan-lake', 'dongguan', '松山湖', 'Songshan Lake', 22.93197, 113.86897, ['松山湖园区', '松山湖高新区', 'Songshan Lake Science Park'])
];

function normalize(text) {
  return String(text || '').normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
}

function validPoint(point) {
  return Number.isFinite(point?.lat) && Number.isFinite(point?.lon)
    && Math.abs(point.lat) <= 90 && Math.abs(point.lon) <= 180;
}

function coordinateResult(query, geography) {
  const match = query.normalize('NFKC').match(/^([+-]?\d{1,3}(?:\.\d+)?)\s*(?:,|，|\s+)\s*([+-]?\d{1,3}(?:\.\d+)?)$/);
  if (!match) return null;
  const point = { lat: Number(match[1]), lon: Number(match[2]) };
  if (!validPoint(point)) return null;
  const closest = (geography.cities || []).reduce((result, city) => {
    const distance = distanceMeters(city, point);
    return distance !== null && distance < result.distance ? { city, distance } : result;
  }, { distance: 45000, city: null }).city;
  const name = point.lat + ', ' + point.lon;
  return {
    ...point, id: 'coordinate:' + name, name, en: { name },
    cityId: closest?.id || null, provinceId: closest?.provinceId || null, kind: 'coordinate', source: 'local'
  };
}

function namesOf(place) {
  return [place.name, place.en?.name, ...(place.aliases || [])].filter(Boolean);
}

function contextsFor(place, geography) {
  const province = (geography.provinces || []).find(item => item.id === place.provinceId);
  const city = place.kind === 'poi' ? (geography.cities || []).find(item => item.id === place.cityId) : null;
  return [province?.name, province?.en?.name, city?.name, city?.en?.name].filter(Boolean);
}

function score(query, place, geography) {
  const names = namesOf(place).map(normalize);
  if (names.includes(query)) return 3;
  const contexts = contextsFor(place, geography).map(normalize);
  if (names.some(name => contexts.some(context => name + context === query || context + name === query))) return 2;
  if (names.some(name => name.includes(query))) return 1;
  return 0;
}

export function findLocalPlaces(query, geography = {}) {
  const term = typeof query === 'string' ? query.trim() : '';
  const coordinate = coordinateResult(term, geography);
  if (coordinate) return [coordinate];
  const name = normalize(term);
  if (!name) return [];
  const cities = (geography.cities || []).map(city => ({
    ...city, cityId: city.id, kind: 'city', source: 'local', aliases: [city.name + '市']
  }));
  const provinces = (geography.provinces || []).map(province => ({
    ...province, provinceId: province.id, cityId: null, kind: 'province', source: 'local',
    aliases: [province.name.replace(/省$/, '')]
  }));
  return [...places, ...cities, ...provinces]
    .filter(validPoint)
    .map(place => ({ place, rank: score(name, place, geography) }))
    .filter(result => result.rank)
    .sort((first, second) => second.rank - first.rank)
    .slice(0, 10)
    .map(({ place: { aliases, ...place } }) => place);
}

const radians = degrees => degrees * Math.PI / 180;

export function distanceMeters(origin, target) {
  if (!validPoint(origin) || !validPoint(target)) return null;
  const originLatitude = radians(origin.lat);
  const targetLatitude = radians(target.lat);
  const latitudeDelta = targetLatitude - originLatitude;
  const longitudeDelta = radians(target.lon - origin.lon);
  const chord = Math.sin(latitudeDelta / 2) ** 2
    + Math.cos(originLatitude) * Math.cos(targetLatitude) * Math.sin(longitudeDelta / 2) ** 2;
  return 2 * 6_371_009 * Math.asin(Math.sqrt(Math.min(1, chord)));
}

export function formatDistance(meters, language = 'zh') {
  if (!Number.isFinite(meters) || meters < 0) return '';
  const english = language === 'en';
  const locale = english ? 'en-US' : 'zh-CN';
  const rounded = Math.round(meters);
  if (rounded < 1000) {
    return rounded.toLocaleString(locale) + (english ? ' m' : ' 米');
  }
  return (meters / 1000).toLocaleString(locale, { maximumFractionDigits: 1 }) + (english ? ' km' : ' 公里');
}

export function directionUrl(origin, destination, travelMode = 'driving') {
  if (!validPoint(destination)) return '';
  const directions = new URL('https://www.google.com/maps/dir/');
  directions.searchParams.set('api', '1');
  if (validPoint(origin)) directions.searchParams.set('origin', origin.lat + ',' + origin.lon);
  directions.searchParams.set('destination', destination.lat + ',' + destination.lon);
  const modes = ['driving', 'walking', 'bicycling', 'transit'];
  directions.searchParams.set('travelmode', modes.includes(travelMode) ? travelMode : 'driving');
  return directions.href;
}

export function isWithinBounds(point, bounds) {
  if (!validPoint(point) || !bounds) return false;
  const { north, south, west, east } = bounds;
  if (![north, south, west, east].every(Number.isFinite) || point.lat < south || point.lat > north) return false;
  const eastEdge = east < west ? east + 360 : east;
  const offset = ((point.lon - west) % 360 + 360) % 360;
  return offset <= eastEdge - west;
}
