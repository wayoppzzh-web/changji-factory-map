export function inDirectoryScope(record, scope) {
  if (scope === 'overseas') return Boolean(record.countryId && record.countryId !== 'CN');
  return !scope || record.cityId === scope || record.countryId === scope;
}

export function collaboratorsInCity({ factories, people }, scope) {
  return {
    people: people.filter(record => inDirectoryScope(record, scope)),
    factories: factories.filter(record => inDirectoryScope(record, scope))
  };
}

export function collaboratorLocation(record, city, language) {
  const local = (item, field) => (language === 'en' ? item?.en?.[field] : '') || item?.[field] || '';
  const cityName = local(city, 'name');
  const area = local(record, 'address') || local(record, 'label') || local(record, 'district');
  return [cityName && !area.toLowerCase().includes(cityName.toLowerCase()) ? cityName : '', area]
    .filter(Boolean).join(' · ');
}
