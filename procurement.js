const markets = [
  ['AE', /\b(?:Dubai|UAE|United Arab Emirates)\b/i],
  ['US', /\b(?:USA|United States|New York|Los Angeles)\b/i],
  ['DE', /\b(?:Germany|Berlin)\b/i],
  ['GB', /\b(?:UK|United Kingdom|London)\b/i],
  ['SG', /\bSingapore\b/i], ['JP', /\b(?:Japan|Tokyo)\b/i],
  ['CA', /\b(?:Canada|Toronto)\b/i], ['MX', /\b(?:Mexico|Mexico City)\b/i],
  ['FR', /\b(?:France|Paris)\b/i], ['VN', /\b(?:Vietnam|Ho Chi Minh City)\b/i],
  ['AU', /\b(?:Australia|Sydney)\b/i], ['CN', /\b(?:China|Foshan|Shenzhen|Dongguan|Guangzhou)\b/i]
];

const products = [
  { id: 'chairs', zh: '餐椅与座椅', en: 'Chairs and seating', terms: /\b(?:dining |lounge )?chairs?\b|\bseating\b|餐椅|座椅|休闲椅|皮椅/i },
  { id: 'sofas', zh: '沙发与卡座', en: 'Sofas and banquettes', terms: /\b(?:sofas?|couches?|banquettes?)\b|沙发|卡座/i },
  { id: 'furniture', zh: '家具', en: 'Furniture', terms: /\bfurniture\b|家具/i, industry: 'furniture' },
  { id: 'hardware', zh: '电子硬件', en: 'Electronic hardware', terms: /\b(?:hardware|electronics|pcbs?|sensors?|enclosures?|circuit boards?|gateways?)\b|电子|硬件|电路板|传感器|外壳|网关/i, industry: 'electronics' }
];

const materialPattern = /\b(?:genuine |real |faux |synthetic |pu )?leather\b|真皮|皮革|皮质|皮料|人造革/i;
const specificLeather = /\b(?:genuine|real|faux|synthetic|PU) leather\b/i;
const datePattern = /\b(?:20\d{2}-\d{2}-\d{2}|(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.? \d{1,2}(?:st|nd|rd|th)?(?:,? 20\d{2})?)\b/i;
const shippingTerms = /\b(?:EXW|FOB|FCA|CIF|CFR|DAP|DDP)\b(?: +(?:Jebel Ali|Dubai|Shenzhen|Guangzhou|Foshan|Shanghai|Hong Kong|Ningbo))?/gi;

export const procurementProducts = products.map(({ id, zh, en }) => ({ id, zh, en }));

export function parseInquiry(source) {
  const sentences = source.split(/[\n!?;]+|(?<=[.])\s+(?=[A-Z])/);
  const shipping = sentences.filter(line => /\b(?:deliver\w*|arrival|arriv\w*|ship\w*|destination|on.site)\b/i.test(line));
  const datedDelivery = shipping.find(line => datePattern.test(line) && /\b(?:order|bulk|delivery|deliver|arriv\w*|on.site)\b/i.test(line))
    || shipping.find(line => datePattern.test(line)) || '';
  const delivery = shipping.join(' ');
  const buyerLocation = sentences.find(line => /\b(?:hotel|buyer|customer|project|store|based)\b.*\b(?:in|at|based)\b/i.test(line)) || '';
  const quantity = /\b(?:qty\.?|quantity|order quantity)\s*[:=]?\s*(\d[\d,]*)\b/i.exec(source)?.[1]
    || /\b(\d[\d,]*)\s+(?:(?:genuine|real|faux|synthetic|pu|leather|dining|lounge|upholstered|hotel|custom|wooden|pieces|pcs|units|sets)\s+(?:of\s+)?){0,6}(?:chairs?|sofas?|banquettes?|tables?|furniture|pcbs?|sensors?|enclosures?|gateways?)\b/i.exec(source)?.[1]
    || /\b(\d[\d,]*)\s+(?:pieces|pcs|units|sets)\b/i.exec(source)?.[1];
  const parsedQuantity = Number(quantity?.replaceAll(',', ''));
  const deliveryCountry = markets.find(([, pattern]) => pattern.test(delivery))?.[0]
    || markets.find(([, pattern]) => pattern.test(buyerLocation))?.[0] || '';
  const material = specificLeather.exec(source)?.[0] || materialPattern.exec(source)?.[0] || '';
  return {
    product: products.find(item => item.terms.test(source))?.id || '',
    quantity: Number.isSafeInteger(parsedQuantity) && parsedQuantity > 0 && parsedQuantity <= 1000000 ? parsedQuantity : null,
    material,
    deliveryCountry,
    deliveryDate: datePattern.exec(datedDelivery)?.[0] || '',
    supplierCity: '',
    strictMOQ: true
  };
}

export function procurementNotes({ quantity, material, deliveryDate, product }, source = '') {
  const quotes = [...new Set((source.match(shippingTerms) || []).map(term => term.toUpperCase()))].slice(0, 3);
  const seatHeight = /\bseat height(?:\s+of)?\s*[:=]?\s*(\d{2,3}(?:\.\d+)?\s*(?:mm|cm|inches|in))\b/i.exec(source)?.[1]
    || /\b(\d{2,3}(?:\.\d+)?\s*(?:mm|cm|inches|in))\s+seat height\b/i.exec(source)?.[1];
  const colors = [...new Set((source.match(/\b(?:warm tan|dark brown|cognac|ivory|charcoal|navy|olive|walnut)\b/gi) || [])
    .map(color => color.toLowerCase()))].slice(0, 3);
  const sample = /\bpre-production\b/i.test(source) ? 'a pre-production sample' : 'a sample';
  const notes = [
    quantity ? 'Can you accept an initial order of ' + quantity + ' units? What is the MOQ per model or finish?'
      : 'What is the MOQ per model or finish, and what changes for a trial order?',
    material ? 'Can you confirm ' + material + ' on the finished product?'
      + (colors.length ? ' Can you show ' + colors.join(' and ') + ' swatches and explain any color variation between batches?'
        : ' Which grades and finishes are available, and can you share swatches?')
      : 'Which materials and finishes are available, and can you send the relevant specification sheet?',
    'For ' + sample + ', what are the cost, lead time and approval steps? Is the fee credited against the bulk order?',
    deliveryDate ? 'Does ' + deliveryDate + ' mean factory dispatch, port arrival, or delivery to the final address? When must we approve the sample to meet it?'
      : 'How long are sample approval, production and transit expected to take, and when can you commit to a delivery window?',
    quotes.length ? 'Could you itemize the ' + quotes.join(' and ') + ' quotes, including unit price, freight, insurance, duties, exclusions and payment terms?'
      : 'What does the unit quote include, what costs are extra, and when is each payment due?'
  ];
  if (seatHeight || /\b(?:wear|abrasion|test report|scratch|load capacity|weight limit)\b/i.test(source) || product === 'chairs') {
    notes.push((seatHeight ? 'Can you confirm the requested ' + seatHeight + ' seat height and its tolerance?' : 'Can you share the finished dimensions and tolerances?')
      + ' Which wear or load test reports are available for this exact model?');
  }
  if (/\b(?:cartons?|packing|packaging|stackable|stacking|pallets?)\b/i.test(source)) {
    notes.push('What are the packed dimensions, gross weight and units per carton? Can you share a packing list or photos before shipment?');
  }
  if (/\b(?:warranty|after-sales|spares?|replacement|defects?)\b/i.test(source)) {
    notes.push('What is covered by the warranty, and how are transit damage, defective items and replacement parts handled for overseas buyers?');
  }
  return notes;
}

export function matchProcurement(criteria, factories, people, selectedIds = [], includeIntermediaries = false) {
  const category = products.find(product => product.id === criteria.product);
  const selected = new Set(selectedIds);
  const candidates = factories.filter(factory => {
    if (criteria.supplierCity && factory.cityId !== criteria.supplierCity) return false;
    const listedProducts = [factory.name, factory.product, factory.en?.name, factory.en?.product].filter(Boolean).join(' ');
    const text = [listedProducts, factory.summary, factory.en?.summary]
      .filter(Boolean).join(' ');
    const matchingCategory = !category || (category.industry ? category.industry === factory.industry : category.terms.test(listedProducts));
    return matchingCategory && (!criteria.material || (materialPattern.test(criteria.material)
      ? materialPattern.test(text) : text.toLowerCase().includes(criteria.material.toLowerCase())));
  }).map(factory => ({
    factory,
    moqStatus: !criteria.quantity || !Number.isInteger(factory.moq) ? 'unknown'
      : factory.moq > criteria.quantity ? 'above' : 'within'
  })).sort((first, second) => (first.moqStatus === 'above') - (second.moqStatus === 'above'));
  const selectedCountries = new Set(candidates.filter(({ factory, moqStatus }) =>
    selected.has(factory.id) && (!criteria.strictMOQ || moqStatus !== 'above')).map(({ factory }) => factory.countryId || 'CN'));
  const intermediaries = includeIntermediaries ? [...selectedCountries].flatMap(countryId => people.filter(person =>
    (person.countryId || 'CN') === countryId
    && (person.procurementIntermediary || /采购顾问|渠道顾问|渠道拓展|本地商务|分销渠道调研|sourcing consultant|distribution|channel consultant/i.test(person.role || ''))
  ).slice(0, 2)) : [];
  return { candidates, intermediaries };
}
