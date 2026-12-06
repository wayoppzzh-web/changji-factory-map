const pair = (zh, en) => ({ zh, en });

const qualityTerms = /瑕疵|缺陷|质检|目检|视觉检测|视觉识别|验收|良品|不良品|品控|\b(?:defects?|blemishes|blemish|flaws?|quality (?:checks?|inspection|control)|visual inspections?|computer vision|acceptance checks?)\b/i;
const furnitureTerms = /家具|餐椅|座椅|沙发|椅子|皮椅|吧凳|软包|实木|酒店客房|\b(?:furniture|chairs?|sofas?|upholstery|upholstered|stools?|hotel rooms?)\b/i;
const hardwareTerms = /电子|硬件|电路|五金|控制板|连接器|传感器|\b(?:electronics?|hardware|pcb|circuit|connector|sensor|enclosure)s?\b/i;
const procurementTerms = /采购|进货|供货|下单|拿货|找厂|找供应商|找货|找.*厂家|买|订|看样|打样|交期|起订|\b(?:buy|sourc(?:e|ing)|purchas(?:e|ing)|order|procur(?:e|ement)|supplier|manufacturer|sample|lead time|MOQ)s?\b/i;
const overseasTerms = /海外|跨境|出海|外贸|出口|国外|国际|海外渠道|\b(?:overseas|international|global market|cross[- ]border|export|foreign buyer)\b/i;
const contentTerms = /拍摄|摄影|短视频|英文目录|双语选品|选品册|宣传|营销|图册|内容|产品目录|\b(?:photograph(?:y|er|s)?|promo|marketing|short video|shoot|product content|catalog(?:ue)?s?)\b/i;
const catalogEvidence = /摄影|拍摄|产品目录|产品图|图册|选品册|用户访谈|photograph|product catalog|sample photos/i;
const catalogDirect = /摄影|拍摄|产品目录|图册|选品册|photograph|product catalog|sample photos/i;
const sampleEvidence = /看样|试样|选样|样机|样品|色卡|打样|展厅|\b(?:swatch|samples?|prototypes?|showrooms?)\b/i;
const directVision = /视觉检测|视觉识别|计算机视觉|图像分类|目标检测|机器视觉|瑕疵识别|computer vision|visual inspection|defect detection|image classification|object detection/i;
const prototypeEvidence = /验收工具|检测原型|用户访谈|交互原型|acceptance tool|interactive prototype/i;
const exportEvidence = /出口包装|出口|外贸|海外|跨境|export packaging|export|overseas|cross.border/i;
const integrationEvidence = /产线视觉|质检系统集成|视觉检测产线|视觉验收产线|vision system integration|production-line vision|on-site visual inspection/i;
const marketSpecialties = [
  /本地化|审校|多语|翻译|locali[sz]|translat/i,
  /渠道|经销|分销|采购|distribution|distributor|retail channels?|buying|sourcing/i,
  /合规|认证|\bCE\b|compliance|certification/i,
  /物流|仓配|海外仓|跨境仓|履约|logistics|fulfil+l?ment|warehous/i,
  /电商|独立站|亚马逊|e[- ]?commerce|shopify|amazon/i,
  /展会|商务对接|trade shows?|business development/i,
  /市场调研|市场研究|市场营销|本地营销|market research|local marketing/i
];

const cityAliases = {
  foshan: /佛山|顺德|乐从|北滘|龙江|\b(?:foshan|shunde|lecong|beijiao|longjiang)\b/i,
  shenzhen: /深圳|南山|华强北|\b(?:shenzhen|nanshan|huaqiangbei)\b/i,
  dongguan: /东莞|松山湖|\b(?:dongguan|songshan lake)\b/i,
  guangzhou: /广州|\bguangzhou\b/i,
  chengdu: /成都|\bchengdu\b/i,
  xiamen: /厦门|\bxiamen\b/i,
  hangzhou: /杭州|\bhangzhou\b/i,
  suzhou: /苏州|\bsuzhou\b/i,
  nanjing: /南京|\bnanjing\b/i,
  ningbo: /宁波|\bningbo\b/i,
  qingdao: /青岛|\bqingdao\b/i
};

const productTerms = [
  /皮质|皮料|皮革|\bleather\b/i,
  /餐椅|餐桌椅|\bdining chairs?\b/i,
  /沙发|\bsofas?\b/i,
  /实木|\bsolid wood\b/i,
  /吧凳|高脚凳|\bbar stools?\b/i,
  /客房|样板间|\bguest[- ]rooms?\b/i,
  /连接器|\bconnectors?\b/i,
  /线路板|电路板|\bpcbs?\b|circuit boards?/i,
  /外壳|\benclosures?\b/i
];

const genericChinese = /铝合金|外壳|电路板|线束|连接器|传感器|控制板|嵌入式|工控|低功耗|工业设计|机电|试产|打样|白蜡木|橡木|皮革|皮质|休闲椅|餐椅|沙发|照明|灯具|陈列柜|陈列台|传感|摄影|立体建模|酒店|色卡|面料|仓储|温湿度|焊接|质控/g;
const stopWords = new Set([
  'about', 'company', 'factory', 'find', 'from', 'help', 'like', 'look', 'looking', 'maker', 'match',
  'need', 'person', 'place', 'project', 'shops', 'some', 'someone', 'supplier', 'their', 'them',
  'there', 'this', 'visit', 'want', 'where', 'with', 'work'
]);

const fields = {
  factory: ['name', 'product', 'summary', 'category'],
  person: ['name', 'role', 'bio']
};

function texts(candidate, language) {
  const { kind, record } = candidate;
  const data = language === 'en' ? record.en : record;
  return fields[kind].map(key => data?.[key]).filter(value => typeof value === 'string' && value.trim());
}

function snippet(value) {
  return value.length > 116 ? value.slice(0, 113) + '…' : value;
}

function citation(candidate, language, match) {
  const preferred = texts(candidate, language);
  const other = texts(candidate, language === 'en' ? 'zh' : 'en');
  return snippet(preferred.find(match) || other.find(match) || preferred[0] || other[0] || '');
}

function reasonFor(candidate, match, note) {
  return pair(
    '资料提到“' + citation(candidate, 'zh', match) + '”。' + (note?.zh || ''),
    'Profile mentions “' + citation(candidate, 'en', match) + '”.' + (note?.en ? ' ' + note.en : '')
  );
}

function lane(id, title, question, candidates) {
  return { id, title, candidates, question };
}

function candidatesFrom(records, { match, prefer, cities, note }) {
  const seen = new Set();
  return records.filter(candidate => match(candidate.text))
    .sort((left, right) =>
      Number(cities.has(right.record.cityId)) - Number(cities.has(left.record.cityId)) ||
      Number(Boolean(prefer?.(right.text))) - Number(Boolean(prefer?.(left.text)))
    )
    .filter(({ kind, record }) => {
      const key = kind + '/' + record.id;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 3)
    .map(({ kind, record, text }) => {
      const candidate = { kind, record };
      const evidence = prefer?.(text) ? prefer : match;
      return { ...candidate, reason: reasonFor(candidate, evidence, note?.(text)) };
    });
}

function entries(records, kind) {
  return (Array.isArray(records) ? records : []).filter(record => record && record.id).map(record => {
    const candidate = { kind, record };
    return { ...candidate, text: [...texts(candidate, 'zh'), ...texts(candidate, 'en')].join(' ') };
  });
}

function literalTerms(query, matchedCities) {
  const english = (query.toLowerCase().match(/\b[a-z][a-z-]{3,}\b/g) || [])
    .filter(word => !stopWords.has(word) && ![...matchedCities].some(city => cityAliases[city].test(word)));
  return [...new Set([...(query.match(genericChinese) || []), ...english])];
}

function mentionsPlace(query, name) {
  if (!name) return false;
  if (/[^\x00-\x7F]/.test(name)) return query.includes(name);
  return new RegExp('\\b' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i').test(query);
}

function overseasMatch(query, people, overseasCities, scope, candidates) {
  const specialists = marketSpecialties.filter(pattern => pattern.test(query));
  if (!specialists.length) return null;
  const namedCities = overseasCities.filter(city =>
    [city.name, city.en.name].some(name => mentionsPlace(query, name)));
  const namedMarkets = overseasCities.filter(city => [city.country, city.en.country].some(name => mentionsPlace(query, name)));
  const overseasScope = scope === 'overseas' || overseasCities.some(city => city.id === scope || city.countryId === scope);
  if (!overseasScope && !namedCities.length && !namedMarkets.length && !overseasTerms.test(query)) return null;
  const selected = people.filter(({ record }) => record.countryId && record.countryId !== 'CN'
    && (namedCities.length ? namedCities.some(city => city.id === record.cityId)
      : !namedMarkets.length || namedMarkets.some(city => city.countryId === record.countryId)));
  const result = candidates(selected, { match: value => specialists.some(pattern => pattern.test(value)) });
  if (!result.length) return null;
  return lane('market-talent', pair('联系目标市场的人才', 'Find talent in the target market'),
    pair('服务覆盖哪些市场和语种？可以先交付什么？', 'Which markets and languages can you support? What could you deliver first?'), result);
}

export function buildMatches(text, { factories, people, geography, scope } = {}) {
  const query = typeof text === 'string' ? text.normalize('NFKC').trim() : '';
  if (!query) return [];
  const factoryRecords = entries(factories, 'factory');
  const peopleRecords = entries(people, 'person');
  const cities = new Set(Object.keys(cityAliases).filter(city => cityAliases[city].test(query)));
  const industry = furnitureTerms.test(query) ? 'furniture' : hardwareTerms.test(query) ? 'electronics' : '';
  const relevantFactories = factoryRecords.filter(item => !industry || item.record.industry === industry);
  const namedProducts = productTerms.filter(pattern => pattern.test(query));
  const matchesProduct = value => namedProducts.some(pattern => pattern.test(value));
  const preferredProduct = value => namedProducts.length > 0 && namedProducts.every(pattern => pattern.test(value));
  const localCandidates = (records, settings) => candidatesFrom(records, { cities, ...settings });

  if (qualityTerms.test(query)) {
    return [
      lane('inspection-samples', pair('找样品和质检场景', 'Find samples and an inspection setting'),
        pair('能提供哪些合格品和瑕疵照片？瑕疵由谁判定？', 'Which good and defective samples can you share? Who defines a defect?'),
        localCandidates(relevantFactories, {
          match: value => sampleEvidence.test(value) || qualityTerms.test(value),
          prefer: preferredProduct,
          note: () => pair('需确认是否能提供合格和瑕疵样本。', 'Confirm access to both passing and defective samples.')
        })),
      lane('inspection-prototype', pair('找人做检测原型', 'Find a prototype collaborator'),
        pair('先人工抽检还是试做视觉原型？怎样评估误报和漏检？', 'Start with manual checks or a vision prototype? How will we measure false positives and misses?'),
        localCandidates(peopleRecords, {
          match: value => directVision.test(value) || prototypeEvidence.test(value),
          prefer: value => directVision.test(value),
          note: value => !directVision.test(value) && pair('视觉检测经验需确认。', 'Confirm experience with vision inspection.')
        })),
      lane('line-integration', pair('到现场验证流程', 'Verify the workflow on site'),
        pair('需要上产线吗？若需要，谁负责设备接口、照明和验收？', 'Is a production-line rollout needed? If so, who owns interfaces, lighting, and acceptance?'),
        localCandidates([...relevantFactories, ...peopleRecords], { match: value => integrationEvidence.test(value) }))
    ];
  }

  const overseas = overseasMatch(query, peopleRecords, geography?.overseasCities || [], scope, localCandidates);
  if (overseas) return [overseas];

  if (industry === 'furniture' && procurementTerms.test(query) && !contentTerms.test(query)) {
    return [
      lane('suppliers', pair('联系可能的供货厂家', 'Contact possible suppliers'),
        pair('能做这个产品和规格吗？请确认这次的数量、价格、交期和发货方式。', 'Can you make this product to spec? Please confirm this order’s quantity, price, lead time, and delivery terms.'),
        localCandidates(relevantFactories, {
          match: value => !namedProducts.length || matchesProduct(value),
          prefer: preferredProduct,
          note: () => pair('这次订单是否能承接，需联系确认。', 'Confirm availability for this specific order.')
        })),
      lane('sample-review', pair('安排看样或打样', 'Arrange a sample or showroom visit'),
        pair('可以到厂还是寄样？先确认哪些材料、颜色或尺寸？', 'Can you host a visit or send samples? Which materials, colors, or dimensions should we confirm first?'),
        localCandidates(relevantFactories, {
          match: value => sampleEvidence.test(value) && (!namedProducts.length || matchesProduct(value)),
          prefer: preferredProduct,
          note: () => pair('样品和到访时间需另行确认。', 'Confirm sample availability and visit times.')
        }))
    ];
  }

  if (overseasTerms.test(query) || contentTerms.test(query)) {
    return [
      lane('catalog-content', pair('准备产品内容和目录', 'Create product content and a catalog'),
        pair('面向哪个市场？需要什么语种、图片、规格和样品？', 'Which market is this for? What languages, photos, specifications, and samples are needed?'),
        localCandidates(peopleRecords, {
          match: value => catalogEvidence.test(value),
          prefer: value => catalogDirect.test(value),
          note: () => pair('语言能力和跨境项目经验需另外确认。', 'Confirm language skills and cross-border experience.')
        })),
      lane('overseas-sourcing', pair('核实样品和跨境供货条件', 'Verify samples and export terms'),
        pair('谁提供样品、规格文件和包装？是否能发往目标市场？', 'Who provides samples, specifications, and packaging? Can they ship to the target market?'),
        localCandidates(relevantFactories, {
          match: value => exportEvidence.test(value) || sampleEvidence.test(value),
          prefer: value => exportEvidence.test(value),
          note: () => pair('目标市场、合规文件和物流需核实。', 'Confirm market availability, compliance documents, and logistics.')
        }))
    ];
  }

  const terms = literalTerms(query, cities);
  const normalized = query.toLowerCase();
  const matchesTerm = value => terms.some(term => value.toLowerCase().includes(term));
  const matchesName = candidate => [candidate.record.name, candidate.record.en?.name].some(name =>
    typeof name === 'string' && name.trim().length >= 2 && normalized.includes(name.trim().toLowerCase())
  );
  const recognized = [...factoryRecords, ...peopleRecords].filter(candidate => matchesName(candidate) || matchesTerm(candidate.text));
  if (!recognized.length) return [];
  const matchesNameOrTerm = value => matchesTerm(value) || recognized.some(candidate =>
    [candidate.record.name, candidate.record.en?.name].some(name =>
      typeof name === 'string' && value.toLowerCase().includes(name.toLowerCase())
    )
  );
  return [
    lane('record-matches', pair('资料中提到相关内容', 'Profiles with relevant terms'),
      pair('你想找供应商、合作伙伴，还是先了解样品？请补充城市、用途和交付范围。', 'Are you looking for a supplier, a collaborator, or samples? Add the city, intended use, and deliverables.'),
      localCandidates(recognized, { match: matchesNameOrTerm, prefer: matchesTerm }))
  ];
}
