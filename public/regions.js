export const asia = { lat: 27, lon: 111 };

export function regionView({ geography, items, provinceId, cityId, members }) {
  const province = geography.provinces.find(item => item.id === provinceId);
  const city = geography.cities.find(item => item.id === cityId && item.provinceId === province?.id);
  const level = city ? 'city' : province ? 'province' : 'world';
  const scope = province ? items.filter(item => item.provinceId === province.id) : items;
  if (city) return { level, province, city, items: scope.filter(item => item.cityId === city.id), groups: [], members: [] };
  const groups = (province ? geography.cities.filter(item => item.provinceId === province.id) : geography.provinces)
    .map(place => ({
      ...place,
      count: scope.filter(item => (province ? item.cityId : item.provinceId) === place.id).length
    }))
    .filter(place => place.count > 0)
    .sort((first, second) => second.count - first.count);
  return { level, province, city, items: scope, groups, members: province ? [] : members };
}
