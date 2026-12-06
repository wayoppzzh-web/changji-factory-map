import { distanceMeters } from './public/geo-search.js';

export const visitTimeZone = 'Asia/Shanghai';
const dayInMilliseconds = 86_400_000;
const dailyTimes = ['10:00', '14:30'];
const leatherTerms = /皮质|真皮|皮革|皮料|皮沙发|皮椅|leather/i;
const industryTopics = {
  furniture: /^(?:家具(?:制造)?|furniture(?: manufacturing)?)$/i,
  electronics: /^(?:电子(?:制造|硬件)?|硬件|electronics|(?:electronic )?hardware)$/i
};

export function parseVisitDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = Date.parse(value + 'T00:00:00Z');
  return Number.isFinite(date) && new Date(date).toISOString().slice(0, 10) === value ? date : null;
}

export function validVisitTime(value) {
  return typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
}

function matchFactory(factory, topic) {
  const text = [factory.name, factory.product, factory.summary, factory.category,
    factory.en?.name, factory.en?.product, factory.en?.summary].filter(Boolean).join(' ');
  if (text.toLowerCase().includes(topic.toLowerCase())) return true;
  if (leatherTerms.test(topic)) {
    const products = [/沙发|sofa/i, /座椅|餐椅|皮椅|chair/i].filter(pattern => pattern.test(topic));
    return factory.industry === 'furniture' && leatherTerms.test(text)
      && (!products.length || products.some(pattern => pattern.test(text)));
  }
  return industryTopics[factory.industry]?.test(topic) ?? false;
}

export function visitClock(now) {
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: visitTimeZone }).format(now);
  const time = new Intl.DateTimeFormat('en-GB', {
    timeZone: visitTimeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).format(now);
  return { today, time };
}

export function planVisits({ city, startDate, endDate, count, topic, requirement, shortlisted = false }, factories, now) {
  const start = parseVisitDate(startDate);
  const end = parseVisitDate(endDate);
  const clock = visitClock(now);
  if (start === null || end === null || startDate < clock.today || end < start
    || end - start >= 60 * dayInMilliseconds) {
    return { error: 'dateRange' };
  }
  if (!Number.isInteger(count) || count < 1 || count > 12) return { error: 'count' };

  const eligible = factories.filter(factory => factory.cityId === city.id && factory.visits === true
    && distanceMeters(city, factory) !== null && (shortlisted || matchFactory(factory, topic)));
  const days = Array.from({ length: (end - start) / dayInMilliseconds + 1 }, (_, index) =>
    new Date(start + index * dayInMilliseconds).toISOString().slice(0, 10));
  const available = days.map(date => dailyTimes.filter(time => date !== clock.today || time > clock.time)
    .map(time => ({ date, time })));
  const slots = [0, 1].flatMap(index => available.map(day => day[index])).filter(Boolean)
    .slice(0, Math.min(count, eligible.length)).sort(compareStops);
  const stops = [];
  let previous = city;
  for (const slot of slots) {
    const closest = eligible.map(factory => ({ factory, distance: distanceMeters(previous, factory) }))
      .reduce((first, second) => first.distance <= second.distance ? first : second).factory;
    eligible.splice(eligible.indexOf(closest), 1);
    stops.push({
      ...slot, factoryId: closest.id, name: closest.name, area: closest.label,
      product: closest.product, lat: closest.lat, lon: closest.lon,
      en: { name: closest.en?.name, area: closest.en?.label, product: closest.en?.product }
    });
    previous = closest;
  }
  return {
    startDate, endDate, count, topic, requirement, cityId: city.id, timeZone: visitTimeZone,
    eligibleCount: eligible.length + stops.length, availableSlots: available.flat().length, stops
  };
}

export function compareStops(first, second) {
  return (first.date + first.time).localeCompare(second.date + second.time);
}

export function reviseVisitStops(plan, selections, now = new Date()) {
  if (!Array.isArray(selections) || !selections.length || selections.length > plan.stops.length) return null;
  const { today, time: currentTime } = visitClock(now);
  const factories = new Set();
  const slots = new Set();
  const stops = [];
  for (const choice of selections) {
    const known = plan.stops.find(stop => stop.factoryId === choice?.factoryId);
    if (!known || factories.has(known.factoryId) || parseVisitDate(choice.date) === null || !validVisitTime(choice.time)
      || choice.date < plan.startDate || choice.date > plan.endDate || choice.date < today
      || (choice.date === today && choice.time <= currentTime)) return null;
    const slot = choice.date + ' ' + choice.time;
    if (slots.has(slot)) return null;
    factories.add(known.factoryId);
    slots.add(slot);
    stops.push({ ...known, date: choice.date, time: choice.time });
  }
  return stops.sort(compareStops);
}
