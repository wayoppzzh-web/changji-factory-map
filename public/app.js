import { createIndustryMap } from './map.js';
import { createStreetMap } from './street-map.js';
import { distanceMeters, directionUrl, findLocalPlaces, formatDistance, isWithinBounds } from './geo-search.js';
import { getLanguage, setLanguage, t, localize, translateValue, translateError } from './i18n.js';
import { asia, regionView } from './regions.js';
import { buildMatches } from './collaboration-match.js';
import { buildSummary } from './collaboration-summary.js';
import { collaboratorLocation, collaboratorsInCity, inDirectoryScope } from './collaboration-directory.js';
import { createVisitPlanner } from './visits.js';
import { createMessages } from './messages.js';
import { createProcurementDesk, useProcurementNotes } from './procurements.js';
import { launchBuyerDemo, launchOutsourcingDemo, startBuyerDemo } from './buyer-demo.js';
import { cookingMarkets, openCookingApplication } from './outsourcing-demo.js';

const el = id => document.getElementById(id);
const rehearsalPath = location.pathname.startsWith('/rehearsal/') ? location.pathname.slice(0, -1) : '';
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[char]));
const state = {
  view: 'collaboration', industry: 'furniture', filter: '', query: '', onlySaved: false,
  selected: '', provinceId: 'guangdong', cityId: 'foshan', worldCenter: asia, companyId: '',
  mapMode: 'street', searchOrigin: null, searchBounds: null, mapMoved: false, collaboratorCity: '',
  talentScope: 'overseas', outsourcingScope: '', factoryScope: ''
};
let data;
let toastTimer;
let toastToken = 0;
let industryMap;
let messagesCenter;
let globeMap;
let streetMap;
let mapPoints = new Map();
let fittedDirectoryScope;
let placement;
let placeMatches = [];
let collaboration = { text: '', lanes: [], counterpart: null };
/* 只用来判断「匹配表单是不是第一次渲染」——展开一次就够，之后尊重用户自己收起的动作。 */
let matchDisclosureOpened = false;
const examples = [
  { zh: ['找德国合规顾问', '想找德国硬件出海合规顾问。'], en: ['Find a German compliance adviser', 'Find a hardware export compliance adviser in Germany.'] },
  { zh: ['家具质检', '想在佛山找人帮忙看看，家具面料的瑕疵能不能用 AI 找出来。'], en: ['Furniture inspection', 'Looking for someone near Foshan to see if AI can spot defects in furniture fabric.'] },
  { zh: ['找家具厂', '我们在筹备一家酒店，想找能做皮质餐椅的家具厂，先聊聊打样。'], en: ['Find furniture suppliers', 'We are setting up a hotel and looking for leather dining chair suppliers to discuss samples.'] },
  { zh: ['做海外选品册', '想找人一起拍家具样品，做个给海外买家看的双语选品册。'], en: ['Make an export catalog', 'I need help photographing furniture samples and making a bilingual catalog for overseas buyers.'] }
];

const ui = (zh, en) => getLanguage() === 'en' ? en : zh;

async function api(path, method = 'GET', payload) {
  const response = await fetch(rehearsalPath + '/api/' + path, {
    method,
    ...(payload ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) } : {})
  });
  const result = await response.json();
  if (!response.ok) throw new Error(translateError(result.error, response.status));
  return result;
}

function toast(message) {
  const notice = el('toast');
  const token = ++toastToken;
  clearTimeout(toastTimer);
  notice.textContent = message;
  notice.classList.remove('is-leaving');
  notice.hidden = false;
  // 13px 中文一行约 20 字，2.9 秒读不完；4 秒才够读完再消失。
  toastTimer = setTimeout(() => {
    if (token !== toastToken) return;
    notice.classList.add('is-leaving');
    setTimeout(() => {
      if (token !== toastToken) return;
      notice.hidden = true;
      notice.classList.remove('is-leaving');
    }, 180);
  }, 4000);
}

function distanceLabel(record) {
  if (!state.searchOrigin) return '';
  return formatDistance(distanceMeters(state.searchOrigin, record), getLanguage());
}

/* 私聊入口：列表里每张名片都带一个。
   它是卡片里的第二个按钮，所以卡片本身不能再是 <button>（按钮不能嵌套），
   改成 article + 内层打开按钮，私聊按钮绝对定位在右下角。 */
function chatButton({ factory, person, name, topic = 'person' }) {
  const target = factory
    ? ' data-chat-factory="' + escape(factory) + '"'
    : ' data-chat-person="' + escape(person) + '"';
  return '<button type="button" class="card-chat"' + target
    + ' data-chat-name="' + escape(name) + '" data-chat-topic="' + escape(topic) + '"'
    + ' aria-label="' + escape(ui('私聊 ', 'Message ') + name) + '"'
    + ' title="' + escape(ui('私聊', 'Message')) + '">' + ICON.chat + '</button>';
}

function factoryCard(factory) {
  const saved = data.favorites.includes(factory.id);
  const name = localize(factory, 'name');
  return '<article class="factory-card' + (state.selected === factory.id ? ' selected' : '') + '">'
    + '<button class="card-open" data-factory="' + factory.id + '"><img src="' + escape(factory.image) + '" alt="">'
    + '<span><span class="card-title">' + escape(name) + '</span><span class="card-meta">'
    + escape([localize(factory, 'label'), localize(factory, 'category'), distanceLabel(factory)].filter(Boolean).join(' · ')) + '</span><span class="card-product">'
    + escape(localize(factory, 'product')) + (factory.custom ? ui(' · 接定制', ' · Custom') : '') + '</span></span></button>'
    + '<button class="card-save" data-save="' + factory.id + '" aria-label="'
    + escape((saved ? ui('取消收藏', 'Unsave ') : ui('收藏', 'Save ')) + name)
    + '" aria-pressed="' + saved + '">' + (saved ? '♥' : '♡') + '</button>'
    + chatButton({ factory: factory.id, name, topic: 'factory' }) + '</article>';
}

function opportunityCard(post) {
  const company = data.factories.find(factory => factory.id === post.factoryId);
  const publisher = post.publisherId && data.people.find(person => person.id === post.publisherId);
  const city = directoryCity(post.cityId);
  const label = outsourcingLabel(post.focus) || localize(post, 'type');
  const location = post.countryId ? localize(post, 'address') : localize(city, 'name') || translateValue(post.district);
  const chat = company ? chatButton({ factory: company.id, name: localize(company, 'name'), topic: 'factory' })
    : publisher ? chatButton({ person: publisher.id, name: localize(publisher, 'name'), topic: 'brief' }) : '';
  return '<article class="opportunity-card">'
    + '<button class="record-open" data-post="' + post.id + '">'
    + '<span class="record-top"><span class="tag">' + escape(label) + '</span><span>'
    + escape([location, distanceLabel(post)].filter(Boolean).join(' · ')) + '</span></span>'
    + '<strong>' + escape(localize(post, 'title')) + '</strong><p class="record-preview">' + escape(localize(post, 'detail')) + '</p>'
    + '<span class="record-footer">' + (company ? '<img src="' + escape(company.image) + '" alt="">' : '')
    + escape(localize(company, 'name') || localize(post, 'owner')) + '<span aria-hidden="true">↗</span></span></button>'
    + chat + '</article>';
}

function outsourcingLabel(id) {
  return localize(data?.outsourcingFocuses?.find(focus => focus.id === id), 'name');
}

function personCard(person) {
  const name = localize(person, 'name');
  const city = directoryCity(person.cityId);
  return '<article class="opportunity-card person-card">'
    + '<button class="record-open" data-person="' + person.id + '">'
    + '<span class="record-top"><span class="person-avatar" aria-hidden="true">' + escape(Array.from(name || '').slice(0, 2).join(''))
    + '</span><span>' + escape([person.countryId ? localize(person, 'address') : localize(city, 'name') || localize(person, 'address'),
      distanceLabel(person)].filter(Boolean).join(' · ')) + '</span></span>'
    + '<strong>' + escape(name) + '</strong><span class="person-role">' + escape(localize(person, 'role')) + '</span>'
    + (person.languages ? '<span class="person-role">' + escape(localize(person, 'languages')) + '</span>' : '')
    + '<p class="record-preview">' + escape(localize(person, 'bio')) + '</p></button>'
    + chatButton({ person: person.id, name, topic: 'person' }) + '</article>';
}

function matches(fields) {
  const text = fields.join(' ').toLowerCase();
  return state.query.toLowerCase().trim().split(/\s+/).every(word => text.includes(word));
}

function filteredItems() {
  if (state.view === 'factories') {
    return data.factories.filter(item => item.industry === state.industry
      && (!state.filter || state.filter === item.category)
      && (!state.onlySaved || data.favorites.includes(item.id))
      && inDirectoryScope(item, state.factoryScope)
      && matches([item.name, item.product, item.district, item.category, item.summary, item.label, ...Object.values(item.en || {}),
        item.custom ? '定制 custom' : '', item.visits ? '到访 visit' : '']));
  }
  if (state.view === 'people') {
    return data.people.filter(item => inDirectoryScope(item, state.talentScope)
      && matches([item.name, item.role, item.bio, item.address, item.languages, ...Object.values(item.en || {})]));
  }
  return data.opportunities.filter(item => (!state.filter || state.filter === item.focus || state.filter === item.type)
    && (!state.companyId || item.factoryId === state.companyId)
    && (state.filter === '采购' || item.factoryId || item.publisherId)
    && inDirectoryScope(item, state.outsourcingScope)
    && matches([item.title, item.type, item.owner, item.district, item.address, item.detail, item.deliverable,
      outsourcingLabel(item.focus), ...Object.values(item.en || {})]));
}

function renderShell() {
  const matching = state.view === 'collaboration';
  const showingFactories = state.view === 'factories';
  const showingPeople = state.view === 'people';
  const en = getLanguage() === 'en';
  el('brand-name').textContent = ui('厂集', 'Factory Atlas');
  document.querySelector('.brand').setAttribute('aria-label', el('brand-name').textContent);
  el('main-nav').setAttribute('aria-label', ui('主导航', 'Main navigation'));
  /* 「探访计划 / 探访演示 / 探访路线」三个「探访」分别指行程规划器、自动演示和
     生成结果，读起来像同一件事。规划器改成「探访行程」，和「演示」「路线」分开。 */
  el('visit-open').textContent = ui('探访行程', 'Visit plan');
  el('procurements-open').textContent = ui('采购清单', 'Procurement');
  el('messages-open').textContent = ui('消息', 'Messages');
  /* 演示跑在一个一次性的 /rehearsal/<uuid>/ 工作区里，那个页面里不能再开新演示（会套娃）。
     原来的做法是直接把两个入口 hidden——于是「点一次就再也找不到入口」，
     因为点下去的那一刻就已经站在演示页里了，唯一的回头路是 HUD 底部那个「退出演示」链接。
     现在同一个位置在演示页里改成「退出演示」：入口不会凭空消失，它变成了出口。 */
  const rehearsing = Boolean(rehearsalPath);
  /* 顶栏原来并排两个一模一样的描边按钮：「▶ 探访演示」「▶ 外包演示」。
     样式权重相同、没有一句说明，新用户只能靠猜。现在合成一个「▶ 看演示」，
     点开用两张卡片说清各自跟谁、走几步、看什么。 */
  el('buyer-demo-open').textContent = rehearsing
    ? ui('← 退出演示', '← Exit demo')
    : ui('▶ 看演示', '▶ Watch demo');
  el('buyer-demo-open').hidden = rehearsing ? false : !data?.demoWorkspace;
  if (rehearsing) el('buyer-demo-open').removeAttribute('aria-haspopup');
  else el('buyer-demo-open').setAttribute('aria-haspopup', 'dialog');
  el('page-heading').textContent = matching ? ui('找合作者', 'Find collaborators') : showingPeople ? ui('人才名片', 'People directory') : showingFactories
    ? ui('产业地图', 'Industry map') : ui('外包需求', 'Outsourcing board');
  document.title = ui('厂集 · 全球产业地图', 'Factory Atlas · Global Industry Map');
  document.querySelector('.geo-search').hidden = matching;
  const placePlaceholder = ui('搜索城市、商圈或地标', 'Search a city, district, or landmark');
  el('place-query').placeholder = placePlaceholder;
  el('place-query').setAttribute('aria-label', placePlaceholder);
  el('place-submit').setAttribute('aria-label', ui('搜索地点', 'Find a place'));
  el('account-toggle').setAttribute('aria-label', ui('更多操作', 'More actions'));
  el('reset').textContent = ui('重置演示', 'Reset demo');
  el('language-toggle').textContent = en ? '中文' : 'EN';
  el('language-toggle').setAttribute('aria-label', en ? '切换到中文' : 'Switch to English');
  el('profile-open').textContent = ui('个人资料', 'Profile');
  el('publish-open').hidden = matching;
  el('publish-open').textContent = showingPeople ? ui('＋ 发布名片', '+ Publish profile') : showingFactories
    ? ui('＋ 登记厂家', '+ Add company') : ui('＋ 发布外包帖', '+ Post a brief');
  const views = {
    collaboration: ui('找合作者', 'Collaborate'), factories: ui('找厂家', 'Factories'),
    opportunities: ui('外包需求', 'Outsourcing'), people: ui('人才名片', 'People')
  };
  for (const button of document.querySelectorAll('[data-view]')) {
    button.textContent = views[button.dataset.view];
    button.classList.toggle('is-active', button.dataset.view === state.view);
    button.setAttribute('aria-current', button.dataset.view === state.view ? 'page' : 'false');
  }
  el('favorites-toggle').setAttribute('aria-pressed', state.onlySaved);
  const savedCount = data?.favorites.length || 0;
  el('favorites-toggle').textContent = ui('♡ 收藏', '♡ Saved') + (savedCount ? ' ' + savedCount : '');
  const placeholder = showingPeople ? ui('搜索人才或技能', 'Search people or skills') : showingFactories
    ? ui('搜索厂家或产品', 'Search factories or products')
    : ui('搜索外包需求或公司', 'Search briefs or companies');
  el('query').placeholder = placeholder;
  el('query').setAttribute('aria-label', placeholder);
  el('category-label').textContent = outsourcingLabel(state.filter) || translateValue(state.filter) || ui('筛选', 'Filter');
  el('category-toggle').classList.toggle('is-filtered', Boolean(state.filter));
  el('industry-map').setAttribute('aria-label', el('page-heading').textContent);
  el('map-breadcrumb').setAttribute('aria-label', ui('地图层级', 'Map levels'));
  document.querySelector('.sidebar').setAttribute('aria-label', ui('搜索与结果', 'Search and results'));
  el('street-map').setAttribute('aria-label', ui('街区地图', 'Street map'));
  el('street-controls').setAttribute('aria-label', ui('街区地图控制', 'Street map controls'));
  el('globe-controls').setAttribute('aria-label', ui('地球控制', 'Globe controls'));
  el('filters').setAttribute('aria-label', ui('分类筛选', 'Category filters'));
  el('industry-picker').setAttribute('aria-label', ui('行业', 'Industry'));
  el('outsourcing-filters').setAttribute('aria-label', ui('外包方向', 'Outsourcing focus'));
  el('zoom-in').setAttribute('aria-label', ui('放大地图', 'Zoom in'));
  el('zoom-out').setAttribute('aria-label', ui('缩小地图', 'Zoom out'));
  el('globe-zoom-in').setAttribute('aria-label', ui('放大地球', 'Zoom globe in'));
  el('globe-zoom-out').setAttribute('aria-label', ui('缩小地球', 'Zoom globe out'));
  el('globe-recenter').setAttribute('aria-label', ui('恢复地图视野', 'Reset globe view'));
  el('device-location').setAttribute('aria-label', ui('定位我', 'My location'));
  el('search-area').textContent = ui('搜索此区域', 'Search this area');
  el('search-area').hidden = state.mapMode !== 'street' || !state.mapMoved;
  el('detail').setAttribute('aria-label', ui('详情', 'Details'));
  el('edit').setAttribute('aria-label', ui('编辑', 'Edit'));
  el('media').setAttribute('aria-label', ui('视频预览', 'Video preview'));
}

/* 界面图标：一套线性图标，16 单位画布、1.5 描边、颜色跟随 currentColor。
   原来用的是 ◉ ▤ › ◎ ⌖ 这些字形——它们的基线、字重、光学尺寸全跟着字体走，
   同一屏上会出现五种粗细，看起来像五个人各贴了一个符号。 */
function icon(path, size = 14) {
  return '<svg viewBox="0 0 16 16" width="' + size + '" height="' + size + '" fill="none"'
    + ' stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"'
    + ' aria-hidden="true">' + path + '</svg>';
}
const ICON = {
  globe: icon('<circle cx="8" cy="8" r="5.6"/><ellipse cx="8" cy="8" rx="2.5" ry="5.6"/><path d="M2.4 8h11.2"/>'),
  map: icon('<path d="M2 5.1 6 3.4l4 1.7 4-1.7v7.6l-4 1.7-4-1.7-4 1.7z"/><path d="M6 3.4v7.6M10 5.1v7.6"/>'),
  chevron: icon('<path d="M6.3 3.5 10.7 8l-4.4 4.5"/>', 11),
  target: icon('<circle cx="8" cy="8" r="2.6"/><path d="M8 1.6v2.1M8 12.3v2.1M1.6 8h2.1M12.3 8h2.1"/>'),
  pin: icon('<path d="M8 13.9s4.1-4 4.1-7.1A4.1 4.1 0 0 0 3.9 6.8c0 3.1 4.1 7.1 4.1 7.1z"/><circle cx="8" cy="6.7" r="1.55"/>'),
  /* 气泡用「圆角矩形 + 左下角小尾巴」两笔，而不是一条绕一圈的路径。
     15px 下前者读成对话气泡，后者会缩成一个带尖角的 D。 */
  chat: icon('<rect x="2.6" y="3.1" width="10.8" height="8.2" rx="2.4"/><path d="M5.7 11.3v2.6l2.8-2.6"/>', 15)
};
const CHEVRON = '<span class="glyph" aria-hidden="true">' + ICON.chevron + '</span>';

function regionCard(place, level, highest) {
  const title = localize(place, 'name');
  return '<button class="region-card" data-region="' + place.id + '"><span class="region-symbol" aria-hidden="true">'
    + (level === 'world' ? ICON.target : ICON.pin) + '</span><span class="region-text"><strong>' + escape(title)
    + '</strong><span class="density-track"><span style="--density:' + (100 * place.count / highest)
    + '%"></span></span></span><span class="region-total">' + place.count
    + CHEVRON + '</span></button>';
}

/* 地图图例。之前那轮「去掉小字」把图例整块删了，于是蓝点、深色点和带数字的
   圆点全无解释——一个陌生人看不出「6」是 6 家厂还是 6 个人。
   这里只按当前视图真实出现的类型生成，不放没用到的项。 */
const legendKinds = {
  factory: ['厂家', 'Factory'], person: ['人才', 'Person'], project: ['需求', 'Brief'],
  member: ['团队成员', 'Team member'], origin: ['我的位置', 'My location']
};
const aggregateKinds = new Set(['region', 'city']);

function renderLegend(points) {
  const kinds = [...new Set(points.map(item => item.kind))].filter(kind => legendKinds[kind]);
  const clustered = points.some(item => aggregateKinds.has(item.kind));
  el('map-legend').innerHTML = kinds.map(kind => '<span class="map-legend-item"><i class="map-legend-dot is-'
    + kind + '" aria-hidden="true"></i>' + ui(legendKinds[kind][0], legendKinds[kind][1]) + '</span>').join('')
    + (clustered ? '<span class="map-legend-item"><i class="map-legend-dot is-cluster" aria-hidden="true">3</i>'
      + ui('该地区档案数', 'Profiles here') + '</span>' : '');
  el('map-legend').hidden = !kinds.length && !clustered;
}

function render() {
  renderShell();
  const street = state.mapMode === 'street';
  if (!street || state.view === 'collaboration' || (state.view === 'factories' && !state.factoryScope)) {
    fittedDirectoryScope = undefined;
  }
  streetMap.setLanguage?.(getLanguage());
  const matching = state.view === 'collaboration';
  for (const id of ['directory-controls', 'directory-heading', 'results']) el(id).hidden = matching;
  el('collaboration').hidden = !matching;
  if (matching) {
    renderCollaboration();
    return;
  }
  const showingFactories = state.view === 'factories';
  const showingPeople = state.view === 'people';
  const showingOutsourcing = state.view === 'opportunities';
  const scope = showingFactories ? state.factoryScope : showingPeople ? state.talentScope : state.outsourcingScope;
  const directoryView = !showingFactories || Boolean(scope);
  const overseasLabel = showingFactories ? ui('海外厂家', 'Overseas factories')
    : showingOutsourcing ? ui('海外发布', 'Overseas publishers') : ui('海外人才', 'Overseas talent');
  const industries = data.industries;
  const industry = industries.find(item => item.id === state.industry);
  el('talent-market').hidden = false;
  el('talent-market-label').textContent = ui('市场', 'Market');
  el('talent-scope').innerHTML = directoryOptions(scope, overseasLabel);
  el('industry-picker').hidden = !showingFactories;
  el('industry-picker').innerHTML = industries.map(item => '<button class="industry-button" data-industry="' + item.id
    + '" aria-pressed="' + (item.id === industry.id) + '">' + escape(localize(item, 'name')) + '</button>').join('');
  el('outsourcing-filters').hidden = !showingOutsourcing;
  if (showingOutsourcing) {
    const choices = ['', ...data.outsourcingFocuses.map(focus => focus.id), '采购'];
    el('outsourcing-filters').innerHTML = choices.map(value =>
      '<button class="industry-button" type="button" data-focus-filter="' + escape(value) + '" aria-pressed="'
      + (value === state.filter) + '">' + escape(outsourcingLabel(value) || translateValue(value) || ui('全部', 'All')) + '</button>').join('');
  }
  const filters = showingFactories ? [...new Set(data.factories.filter(item => item.industry === state.industry)
    .map(item => item.category))] : [];
  el('category-menu').hidden = !showingFactories;
  el('filters').innerHTML = ['', ...filters].map(value =>
    '<button class="filter" data-filter="' + escape(value) + '" aria-pressed="' + (value === state.filter)
    + '">' + (escape(outsourcingLabel(value) || translateValue(value)) || ui('全部', 'All')) + '</button>').join('');
  const items = filteredItems();
  const geo = regionView({
    geography: data.geography, items, provinceId: state.provinceId,
    cityId: state.cityId, members: data.members
  });
  const { level, province, city, groups, members } = geo;
  const directoryPlace = directoryView && directoryCity(scope);
  const directoryCenter = directoryView && (directoryPlace
    || data.geography.overseasCities.find(place => place.countryId === scope));
  let recordsInScope = street && state.searchBounds ? items.filter(item => isWithinBounds(item, state.searchBounds)) : geo.items;
  if (state.searchOrigin) {
    // 距离只算一次：比较器会被调用 O(n log n) 次，逐次重算两点距离是纯浪费。
    const distances = new Map(recordsInScope.map(item => [item, distanceMeters(state.searchOrigin, item) ?? Infinity]));
    recordsInScope = recordsInScope.toSorted((first, second) => distances.get(first) - distances.get(second));
  }
  const records = street || directoryView || level === 'city' || state.onlySaved || Boolean(state.query.trim());
  const groupHeading = level === 'world' ? ui('省级分布', 'Provinces') : ui('城市分布', 'Cities');
  const recordHeading = showingPeople ? ui('人才列表', 'People') : showingFactories ? ui('厂家列表', 'Factories') : ui('需求列表', 'Open briefs');
  el('list-heading').textContent = state.onlySaved ? ui('我的收藏', 'Saved factories') : records ? recordHeading : groupHeading;
  const count = recordsInScope.length;
  el('map-area').textContent = localize(state.searchOrigin, 'name') || (state.searchBounds ? ui('当前地图范围', 'Current map area')
    : directoryView && scope ? directoryScopeLabel(scope, overseasLabel)
      : city ? localize(city, 'name') : province ? localize(province, 'name') : '');
  el('result-count').textContent = count + ui(showingPeople ? ' 人' : showingFactories ? ' 家' : ' 条', showingPeople
    ? (count === 1 ? ' person' : ' people') : showingFactories ? (count === 1 ? ' factory' : ' factories') : (count === 1 ? ' listing' : ' listings'));
  const company = data.factories.find(item => item.id === state.companyId);
  el('company-scope').hidden = !company;
  el('company-scope').innerHTML = company ? '<span>' + escape(localize(company, 'name')) + '</span><button type="button" id="clear-company" aria-label="'
    + ui('清除公司筛选', 'Clear company filter') + '">×</button>' : '';
  const visible = records ? recordsInScope : groups;
  const highest = groups[0]?.count || 1;
  el('results').innerHTML = visible.length
    ? visible.map(records ? (showingPeople ? personCard : showingFactories ? factoryCard : opportunityCard) : place => regionCard(place, level, highest)).join('')
    : '<p class="empty">' + (state.onlySaved ? ui('在厂家列表里点爱心收藏。', 'Use the heart button to save a factory.')
      : ui('这个区域暂时没有匹配结果。可缩小地图或切换行业。', 'No matches in this area. Try zooming out or another industry.')) + '</p>';

  const point = (item, kind, label) => ({
    id: item.id, lat: item.lat, lon: item.lon, label, count: item.count || 1, kind,
    active: item.id === state.selected
  });
  const points = (street || directoryView ? [] : groups).map(item => point(item, level === 'world' ? 'region' : 'city', localize(item, 'name')));
  const mappedRecords = street || city || directoryView ? recordsInScope
    : level === 'world' ? recordsInScope.filter(item => item.countryId) : [];
  if (mappedRecords.length) {
    points.push(...mappedRecords.map((item, index) => {
      const lat = item.lat ?? (city ? city.lat + 0.035 * index : null);
      const lon = item.lon ?? (city ? city.lon + 0.035 * index : null);
      return point({ ...item, lat, lon }, showingPeople ? 'person' : showingFactories ? 'factory' : 'project',
        localize(item, showingFactories || showingPeople ? 'name' : 'title'));
    }).filter(item => Number.isFinite(item.lat) && Number.isFinite(item.lon)));
  }
  if (street && state.searchOrigin) points.push(point({ ...state.searchOrigin, id: 'nearby-origin' }, 'origin', localize(state.searchOrigin, 'name')));
  if (!street && !directoryView) points.push(...members.map(item => point(item, 'member', localize(item, 'name'))));
  mapPoints = new Map(points.map(item => [item.id, item]));
  renderLegend(points);
  industryMap.update({ level: directoryPlace ? 'city' : level, center: directoryCenter || city || province || state.worldCenter, points });
  const fitScope = [state.view, scope, state.filter, state.companyId, showingFactories ? state.industry : ''].join('/');
  if (directoryView && street && fittedDirectoryScope !== fitScope) {
    fittedDirectoryScope = fitScope;
    streetMap.fitPoints(points);
  }

  el('map-breadcrumb').innerHTML = '<button data-region="world">' + ui('全球', 'World') + '</button>'
    + (province ? CHEVRON + '<button data-region="' + province.id + '">' + escape(localize(province, 'name')) + '</button>' : '')
    + (city ? CHEVRON + '<button data-region="' + city.id + '">' + escape(localize(city, 'name')) + '</button>' : '');
  const lastCrumb = el('map-breadcrumb').lastElementChild;
  lastCrumb.setAttribute('aria-current', 'location');
  const user = data.members.find(item => item.id === 'local-member');
  const usa = data.geography.countries.find(item => item.id === 'US');
  /* 切换按钮写的是「去哪个视图」，不是「现在在哪个」。原来只写「地球」「街区地图」，
     分不清是状态还是动作，也没人知道点下去会变成什么。 */
  const layerButton = '<button id="map-mode" type="button" title="'
    + escape(street ? ui('切换到地球视图', 'Switch to the globe') : ui('切换到平面地图', 'Switch to the flat map'))
    + '">' + (street ? ICON.globe + '<span>' + ui('地球视图', 'Globe view') + '</span>'
      : ICON.map + '<span>' + ui('平面地图', 'Flat map') + '</span>') + '</button>';
  el('location-controls').innerHTML = layerButton + (!street && level === 'world' ? '<button data-focus="asia">' + ui('中国产业带', 'China clusters')
    + '</button>' + (usa ? '<button data-focus="' + (user?.country || 'US') + '">' + ICON.target
      + '<span>' + (user ? ui('我的位置', 'My location') : ui('美国买家', 'US buyer')) + '</span></button>' : '') : '');
}

function directoryCity(cityId) {
  return data.geography.cities.find(city => city.id === cityId)
    || data.geography.overseasCities.find(city => city.id === cityId);
}

function directoryOptions(selected, overseasLabel = ui('海外人才', 'Overseas talent')) {
  const overseas = data.geography.overseasCities;
  const markets = [...new Map(overseas.map(city => [city.countryId, localize(city, 'country')]))];
  return options([['', ui('全部地区', 'All locations')], ['overseas', overseasLabel]], selected)
    + '<optgroup label="' + ui('海外市场', 'Overseas markets') + '">' + options(markets, selected) + '</optgroup>'
    + '<optgroup label="' + ui('海外城市', 'Overseas cities') + '">'
    + options(overseas.map(city => [city.id, [...new Set([localize(city, 'country'), localize(city, 'name')])].join(' · ')]), selected)
    + '</optgroup><optgroup label="' + ui('国内城市', 'Chinese cities') + '">'
    + options(data.geography.cities.map(city => [city.id, localize(city, 'name')]), selected) + '</optgroup>';
}

function directoryScopeLabel(scope, overseasLabel = ui('海外人才', 'Overseas talent')) {
  if (scope === 'overseas') return overseasLabel;
  return localize(directoryCity(scope), 'name')
    || localize(data.geography.overseasCities.find(city => city.countryId === scope), 'country')
    || ui('全部地区', 'All locations');
}

function collaborationCandidates() {
  const directory = collaboratorsInCity(data, state.collaboratorCity);
  const people = state.collaboratorCity ? directory.people : directory.people.toSorted((first, second) =>
    Number(Boolean(second.countryId)) - Number(Boolean(first.countryId)));
  const candidates = collaboration.text ? collaboration.lanes.flatMap(lane => lane.candidates) : [
    ...people.map(record => ({ kind: 'person', record })),
    ...directory.factories.map(record => ({ kind: 'factory', record }))
  ];
  return new Map(candidates.map(candidate => [candidate.record.id, candidate]));
}

function collaborationCard({ kind, record, reason }) {
  const city = directoryCity(record.cityId);
  const name = localize(record, 'name');
  const factory = kind === 'factory';
  const avatar = factory ? '<img src="' + escape(record.image) + '" alt="">'
    : '<span class="person-avatar" aria-hidden="true">' + escape(Array.from(name || '').slice(0, 2).join('')) + '</span>';
  return '<div class="collaborator-card' + (state.selected === record.id ? ' selected' : '') + '">'
    + '<button type="button" class="collaborator-open" data-candidate="' + escape(record.id) + '">' + avatar
    + '<span class="collaborator-copy"><strong>' + escape(name)
    + '</strong><span class="collaborator-role">' + escape(localize(record, factory ? 'product' : 'role'))
    + '</span><span class="collaborator-location">' + escape(collaboratorLocation(record, city, getLanguage()))
    + '</span>' + (record.languages ? '<span class="person-role">' + escape(localize(record, 'languages')) + '</span>' : '')
    + '<span class="collaborator-description">' + escape(reason?.[getLanguage()] || localize(record, factory ? 'summary' : 'bio'))
    + '</span></span></button>'
    + chatButton(factory ? { factory: record.id, name, topic: 'factory' } : { person: record.id, name, topic: 'person' })
    + '</div>';
}

function renderCollaboration() {
  const language = getLanguage();
  const directory = collaboratorsInCity(data, state.collaboratorCity);
  collaboration.lanes = collaboration.text
    ? buildMatches(collaboration.text, { ...directory, geography: data.geography, scope: state.collaboratorCity }) : [];
  el('collaborator-city-label').textContent = ui('市场或城市', 'Market or city');
  el('collaborator-city').innerHTML = directoryOptions(state.collaboratorCity);
  el('match-toggle').textContent = collaboration.text ? ui('编辑需求', 'Edit request') : ui('按需求匹配', 'Match by request');
  /* 第一次进「找合作者」把匹配表单展开：这是这一页唯一能按需求出结果的功能，
     折在一条 ▸ 后面等于没有。用户自己收起后不再强行打开。
     手机上不展开——那块表单有 300px 高，会把名单整个推出一屏。 */
  if (!matchDisclosureOpened) {
    matchDisclosureOpened = true;
    if (!collaboration.text && !window.matchMedia('(max-width: 730px)').matches) el('match-disclosure').open = true;
  }
  el('match-title').textContent = ui('你想做什么？', 'What would you like to do?');
  el('match-request').placeholder = ui('比如：想试试能不能用 AI 找出家具面料上的瑕疵。', 'Example: Could AI help spot defects in furniture fabric?');
  el('match-submit').textContent = ui('找合作线索', 'Find collaboration leads');
  el('match-examples').innerHTML = examples.map((option, index) =>
    '<button type="button" data-example="' + index + '">' + escape(option[language][0]) + '</button>').join('');

  const clear = '<button class="quiet" type="button" id="match-clear">' + ui('清除需求', 'Clear request') + '</button>';
  let results;
  if (!collaboration.text) {
    const cards = [...collaborationCandidates().values()];
    results = '<div class="match-result-head"><h2>' + ui('可浏览的合作者', 'Browse collaborators')
      + '</h2><span>' + cards.length + ui(' 个档案', ' profiles') + '</span></div>'
      + (cards.length ? cards.map(collaborationCard).join('')
        : '<p class="empty">' + ui('这个地区暂时没有公开档案。', 'No public profiles in this location yet.') + '</p>');
  } else if (!collaboration.lanes.length) {
    results = '<div class="match-result-head"><h2 tabindex="-1" id="match-leads">' + ui('暂无线索', 'No leads yet') + '</h2>' + clear + '</div>'
      + '<p class="empty">' + ui('可以换个城市，或补一句行业、产品或想找的人。', 'Try another city or add an industry, product, or type of help.') + '</p>';
  }
  if (collaboration.lanes.length) {
    results = '<div class="match-result-head"><h2 tabindex="-1" id="match-leads">' + ui('合作线索', 'Collaboration leads')
      + '</h2><button class="secondary" type="button" id="brief-open">'
      + ui('整理沟通提纲', 'Prepare a discussion brief') + '</button>' + clear + '</div>'
      + '<p class="submitted-request">' + escape(collaboration.text) + '</p>'
      + collaboration.lanes.map(lane => {
        const candidates = lane.candidates.map(collaborationCard).join('');
        return '<article class="match-lane"><h3>' + escape(lane.title[language]) + '</h3>'
          + (candidates || '<p class="match-gap">' + ui('暂无明确人选', 'No clear lead yet') + '</p>')
          + '<p class="match-question"><strong>' + ui('待确认', 'Ask about') + '</strong> ' + escape(lane.question[language]) + '</p></article>';
      }).join('');
  }
  el('match-results').innerHTML = results;
  renderCollaborationMap();
}

function renderCollaborationMap() {
  const candidates = collaborationCandidates();
  const points = (placement ? [] : [...candidates.values()])
    .filter(({ record }) => Number.isFinite(record.lat) && Number.isFinite(record.lon))
    .map(({ kind, record }) => ({
      id: record.id, kind, lat: record.lat, lon: record.lon,
      label: localize(record, 'name'), active: state.selected === record.id
    }));
  mapPoints = new Map(points.map(point => [point.id, point]));
  renderLegend(points);
  const street = state.mapMode === 'street';
  const city = directoryCity(placement?.cityId || state.collaboratorCity);
  const market = data.geography.overseasCities.find(place => place.countryId === state.collaboratorCity);
  industryMap.update({ level: city ? 'city' : market ? 'province' : 'world', center: city || market || asia, points });
  /* 这个视图没有导航层级，只有一个作用域，所以不能塞进可点的面包屑按钮里。
     但也别留成裸文字——同一个位置上，厂房视图是胶囊、这里是漂浮的灰字，
     读起来像没渲染完。给它一个安静的玻璃标签，明确「这是当前范围」。 */
  el('map-breadcrumb').innerHTML = '<span class="map-scope">'
    + escape(placement ? localize(city, 'name') : directoryScopeLabel(state.collaboratorCity)) + '</span>';
  el('location-controls').innerHTML = '<button id="map-mode" type="button" title="'
    + escape(street ? ui('切换到地球视图', 'Switch to the globe') : ui('切换到平面地图', 'Switch to the flat map'))
    + '">' + (street ? ICON.globe + '<span>' + ui('地球视图', 'Globe view') + '</span>'
      : ICON.map + '<span>' + ui('平面地图', 'Flat map') + '</span>') + '</button>';
  el('search-area').hidden = true;
}

function matchRequest(text) {
  collaboration = { text, lanes: [], counterpart: null };
  state.selected = '';
  if (state.mapMode !== 'street') showMapMode('street');
  render();
  el('match-disclosure').open = false;
  if (text) el('match-leads')?.focus({ preventScroll: true });
  streetMap.fitPoints([...mapPoints.values()]);
}

function openCollaborationCandidate(id) {
  const candidate = collaborationCandidates().get(id);
  if (!candidate) return;
  collaboration.counterpart = candidate;
  const { record, kind } = candidate;
  if (kind === 'factory') openFactory(record.id);
  else openPerson(record.id);
}

async function showBrief() {
  const dialog = el('brief');
  const { text, lanes, counterpart } = collaboration;
  const label = ui('合作沟通提纲', 'Collaboration brief');
  showDialog(dialog, label, '<h2>' + label + '</h2><p>'
    + ui('保留你的原话，把需要聊清的事列出来。', 'Keep your original request and list what still needs discussion.')
    + '</p><label class="draft">' + ui('可复制文本', 'Copyable text') + '<textarea id="brief-text" rows="10" readonly spellcheck="false"></textarea></label>'
    + '<button class="primary" type="button" id="brief-copy">' + ui('复制提纲', 'Copy brief') + '</button><p id="brief-status" role="status"></p>');
  const area = el('brief-text');
  const status = el('brief-status');
  const write = history => {
    area.value = buildSummary({ text, lanes, counterpart: counterpart?.record, history }, getLanguage());
  };
  write([]);
  el('brief-copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText(area.value);
      status.textContent = ui('已复制', 'Copied');
    } catch {
      area.focus();
      area.select();
      status.textContent = ui('已选中文本，可手动复制。', 'Text selected. Copy it using your keyboard.');
    }
  };
  if (counterpart?.kind === 'factory') {
    try {
      write(await api('conversations/' + counterpart.record.id));
    } catch {
      status.textContent = ui('暂时无法加载对话，仍可复制需求和待确认问题。', 'Conversation is unavailable. You can still copy the request and open questions.');
    }
  }
}

function selectRegion(id) {
  if (state.view === 'factories') state.factoryScope = '';
  state.selected = '';
  state.searchOrigin = null;
  state.searchBounds = null;
  state.mapMoved = false;
  if (id === 'world') {
    state.provinceId = state.cityId = '';
    state.worldCenter = asia;
  } else {
    const city = data.geography.cities.find(item => item.id === id);
    state.cityId = city?.id || '';
    state.provinceId = city?.provinceId || id;
  }
  render();
}

function showMapMode(mode, reset = false) {
  state.mapMode = mode;
  industryMap = mode === 'street' ? streetMap : globeMap;
  const street = mode === 'street';
  el('map-body').hidden = street;
  el('street-controls').hidden = !street;
  el('globe-controls').hidden = street;
  streetMap.setVisible(street);
  state.mapMoved = false;
  if (reset) selectRegion(street ? 'foshan' : 'world');
}

function focusPlace(place) {
  if (state.mapMode !== 'street') showMapMode('street');
  if (state.view === 'factories') state.factoryScope = '';
  state.selected = '';
  state.cityId = place.cityId || '';
  state.provinceId = place.provinceId || '';
  state.worldCenter = place;
  state.searchOrigin = place;
  state.searchBounds = null;
  state.mapMoved = false;
  const zoom = place.kind === 'province' ? 7 : place.kind === 'city' ? 11 : 14;
  render();
  streetMap.focus(place, zoom);
  state.searchBounds = streetMap.getViewport()?.bounds || null;
  render();
}

function focusRecord(record) {
  if (!Number.isFinite(record?.lat) || !Number.isFinite(record?.lon)) return;
  if (el('detail').open) el('detail').close();
  if (state.mapMode !== 'street') showMapMode('street');
  state.selected = record.id;
  if (state.view === 'factories' && record.countryId && !inDirectoryScope(record, state.factoryScope)) {
    state.factoryScope = record.cityId;
  }
  state.cityId = record.cityId || '';
  state.provinceId = record.provinceId || '';
  state.worldCenter = record;
  state.searchBounds = null;
  state.mapMoved = false;
  render();
  streetMap.focus(record, 15);
  el('results').querySelector('.selected')?.scrollIntoView({ block: 'nearest' });
}

function renderPlaceSearch() {
  const query = el('place-query').value.trim();
  const suggestions = el('place-results');
  suggestions.hidden = !query;
  placeMatches = findLocalPlaces(query, data.geography).slice(0, 5);
  suggestions.innerHTML = placeMatches.length ? placeMatches.map((place, index) => {
    const city = data.geography.cities.find(item => item.id === place.cityId);
    return '<button type="button" data-place="' + index + '"><span class="glyph" aria-hidden="true">' + ICON.pin + '</span><span><strong>'
      + escape(localize(place, 'name')) + '</strong>'
      + (city && place.kind === 'poi' ? '<small>' + escape(localize(city, 'name')) + '</small>' : '') + '</span></button>';
  }).join('') : '<p>' + ui('暂无这个地点。可以试试「佛山」「乐从」「华强北」或经纬度。',
    'No matching place. Try Foshan, Lecong, Huaqiangbei, or coordinates.') + '</p>';
}

function choosePlace(place) {
  el('place-query').value = localize(place, 'name');
  el('place-results').hidden = true;
  focusPlace(place);
}

function locateDevice() {
  if (!navigator.geolocation) {
    toast(ui('浏览器不支持定位，可以手动搜索地点。', 'Location is unavailable. Search for a place instead.'));
    return;
  }
  const button = el('device-location');
  button.disabled = true;
  navigator.geolocation.getCurrentPosition(({ coords }) => {
    button.disabled = false;
    const local = findLocalPlaces(coords.latitude + ',' + coords.longitude, data.geography)[0];
    if (local) focusPlace({ ...local, kind: 'coordinate', name: '我的位置', en: { name: 'My location' } });
  }, () => {
    button.disabled = false;
    toast(ui('没有取得位置，可以在左侧手动搜索。', 'Could not get your location. Search for a place instead.'));
  }, { enableHighAccuracy: false, timeout: 7500, maximumAge: 30000 });
}

function selectPoint(id) {
  if (state.view === 'collaboration') return openCollaborationCandidate(id);
  const kind = mapPoints.get(id)?.kind;
  if (kind === 'region' || kind === 'city') return selectRegion(id);
  if (kind === 'factory') return openFactory(id);
  if (kind === 'project') return openOpportunity(id);
  if (kind === 'person') return openPerson(id);
  const member = data.members.find(item => item.id === id);
  if (!member) return;
  const country = data.geography.countries.find(item => item.id === member.country);
  const dialog = el('detail');
  showDialog(dialog, ui('个人点位', 'Member location'), '<h2>' + escape(localize(member, 'name'))
    + '</h2><p>' + escape(localize(country, 'name')) + ' · ' + ui('模拟认证', 'Simulated verification') + '</p>'
    + '<p>' + escape(localize(member, 'role')) + '</p>' + (member.opportunityId
      ? '<button id="member-opportunity" class="primary">' + ui('查看采购需求', 'View sourcing request') + '</button>' : ''));
  dialog.querySelector('#member-opportunity')?.addEventListener('click', () => openOpportunity(member.opportunityId));
}

function changeView(view, onlySaved = false) {
  state.view = view;
  if (view === 'opportunities') state.outsourcingScope = '';
  state.filter = '';
  state.query = '';
  state.onlySaved = onlySaved;
  state.selected = '';
  state.companyId = '';
  state.searchOrigin = null;
  state.searchBounds = null;
  state.mapMoved = false;
  if (onlySaved) {
    state.factoryScope = '';
    state.provinceId = state.cityId = '';
    const first = data.factories.find(factory => data.favorites.includes(factory.id));
    if (first && !data.factories.some(factory => factory.industry === state.industry && data.favorites.includes(factory.id))) {
      state.industry = first.industry;
    }
  }
  el('query').value = '';
  // 视图切换用 View Transitions 做一次短交叉淡入；不支持时直接更新。
  const heading = el('page-heading');
  heading.setAttribute('tabindex', '-1');
  const routeFocus = () => heading.focus({ preventScroll: true });
  if (!document.startViewTransition) {
    render();
    routeFocus();
    return;
  }
  const transition = document.startViewTransition(() => render());
  transition.ready.catch(() => {});
  transition.finished.finally(routeFocus);
}

function pickLocation({ cityId, onPick }) {
  const editor = el('edit');
  const city = data.geography.cities.find(item => item.id === cityId);
  if (!city || placement) return;
  placement = { cityId, onPick, previous: { ...state } };
  editor.close();
  if (state.mapMode !== 'street') showMapMode('street');
  selectRegion(city.id);
  industryMap.setPlacement(true);
  for (const section of document.querySelectorAll('.topbar, .intro, .sidebar, .map-top')) section.inert = true;
  el('placement-title').textContent = ui('在地图上标点', 'Pin a location');
  el('placement-instructions').textContent = ui('点击所选城市附近的地图，或用缩放按钮调整视野。', 'Click near the selected city or use the zoom controls.');
  el('placement-cancel').textContent = ui('取消标点', 'Cancel placement');
  el('placement-panel').hidden = false;
  el('placement-cancel').focus({ preventScroll: true });
}

function finishPlacement(coordinates) {
  if (!placement) return;
  const current = placement;
  placement = null;
  industryMap.setPlacement(false);
  for (const section of document.querySelectorAll('.topbar, .intro, .sidebar, .map-top')) section.inert = false;
  el('placement-panel').hidden = true;
  Object.assign(state, current.previous);
  showMapMode(state.mapMode);
  render();
  if (coordinates) current.onPick(coordinates);
  el('edit').showModal();
}

function showDialog(dialog, label, content) {
  dialog.setAttribute('aria-label', label);
  // 原生 Invoker Commands 能声明式关闭弹窗；老浏览器回退到手写监听。
  const declarative = Boolean(dialog.id) && 'commandForElement' in HTMLButtonElement.prototype;
  const closeButton = '<button data-close class="close"'
    + (declarative ? ' commandfor="' + escape(dialog.id) + '" command="close"' : '')
    + ' aria-label="' + t('close') + '">×</button>';
  dialog.innerHTML = '<div class="dialog-header"><span>' + escape(label)
    + '</span>' + closeButton + '</div><div class="dialog-body">' + content + '</div>';
  if (!declarative) dialog.querySelector('[data-close]').onclick = () => dialog.close();
  dialog.scrollTop = 0;
  if (!dialog.open) dialog.showModal();
}

function showQuote(quote) {
  if (!quote) return '';
  return '<div class="quote">' + (quote.image ? '<img src="' + escape(quote.image) + '" alt="">' : '')
    + '<span>' + t('quote') + ' · ' + escape(localize(quote, 'label')) + '</span></div>';
}

function renderMessages(container, messages) {
  container.innerHTML = messages.length ? messages.map(message => {
    const isUser = message.role === 'user';
    const showEnglishFirst = !isUser && getLanguage() === 'en' && (message.en?.text || message.translation);
    const original = showEnglishFirst ? (message.en?.text || message.translation) : message.text;
    const translation = showEnglishFirst ? (message.en?.translation || message.text) : message.translation;
    return '<div class="message ' + (isUser ? 'user' : 'assistant') + '"><strong>'
      + t(isUser ? 'you' : 'assistant') + '</strong>' + showQuote(message.quote) + '<div>' + escape(original) + '</div>'
      + (translation && translation !== original ? '<p class="translation">' + escape(translation) + '</p>' : '') + '</div>';
  }).join('') : '<p>' + t('chatEmpty') + '</p>';
  container.scrollTop = container.scrollHeight;
}

async function saveFactory(id) {
  const saved = !data.favorites.includes(id);
  const result = await api('favorites/' + id, 'PUT', { saved });
  data.favorites = result.favorites;
  render();
  return saved;
}

function factoryDetails(factory) {
  const facts = [
    [t('minimumOrder'), t('units', { count: factory.moq })], [t('leadTime'), localize(factory, 'leadTime')],
    [t('customization'), t(factory.custom ? 'negotiable' : 'standardDesigns')],
    [t('factoryVisit'), t(factory.visits ? 'byAppointment' : 'contactToConfirm')], [t('contact'), factory.contact]
  ];
  const location = locationName(factory);
  if (location) facts.push([t('companyAddress'), location]);
  const hasProjects = data.opportunities.some(post => post.factoryId === factory.id);
  const product = localize(factory, 'product');
  const shops = factory.shops.map(shop => shop.url
    ? '<a href="' + escape(shop.url) + '" target="_blank" rel="noopener noreferrer">' + escape(localize(shop, 'name')) + ' ↗</a>'
    : '<span>' + escape(localize(shop, 'name')) + ' · ' + t('demo') + '</span>').join('');
  return '<div><h2>' + escape(localize(factory, 'name')) + '</h2><p>'
    + escape([localize(factory, 'label'), localize(factory, 'category')].filter(Boolean).join(' · ')) + '</p></div>'
    + (factory.simulated ? '<p>' + ui('模拟厂家档案', 'Sample factory profile') + '</p>' : '')
    + '<img class="main-image" src="' + escape(factory.image) + '" alt="' + escape(t('productPhoto', { product })) + '">'
    + '<div class="factory-intro"><strong class="product-name">' + escape(product) + '</strong><p>'
    + escape(localize(factory, 'summary')) + '</p></div>'
    + '<div class="action-row factory-actions"><button class="primary" id="factory-direct-chat">'
    + ui('发起单聊', 'Start direct chat') + '</button><button class="secondary" id="detail-save">'
    + (data.favorites.includes(factory.id) ? '♥ ' + t('saved') : '♡ ' + t('save')) + '</button>'
    + '<p class="form-error" id="detail-save-error" role="alert" hidden></p></div>'
    /* 这里原来并排两个「联系」：一个「联系厂家」把下面的内嵌表单展开，一个
       「发起单聊」跳消息中心。同一件事两条路，谁也没说清区别。现在只留一个
       主按钮（单聊），内嵌的双语洽谈降级成一个普通折叠区。 */
    + '<details class="factory-section" id="factory-chat"><summary>' + t('bilingualChat') + '</summary><div class="factory-section-body">'
    + '<div class="action-row"><button class="quote-trigger" data-quote="product">' + t('quotePhoto')
    + '</button><button class="quote-trigger" data-quote="summary">' + t('quoteOverview') + '</button></div>'
    + chatForm({ showHeading: false }) + '</div></details>'
    + '<details class="factory-section"><summary>' + ui('更多资料', 'More about this factory') + '</summary><div class="factory-section-body">'
    + '<dl class="facts">' + facts.map(([key, value]) => '<div><dt>' + key + '</dt><dd>' + escape(value) + '</dd></div>').join('') + '</dl>'
    + mapDetailActions(factory)
    + (shops ? '<div class="shop-row">' + shops + '</div>' : '')
    + '<div class="action-row">' + (hasProjects ? '<button class="secondary" id="company-projects">'
      + ui('查看这家公司的外包帖', 'View company briefs') + '</button>' : '')
    + '<button class="secondary" id="preview-media">' + t('previewVideo')
    + '</button></div><p class="form-error" id="media-error" role="alert" hidden></p></div></details>';
}

function chatForm({ showHeading = true } = {}) {
  return '<div class="chat"><div class="chat-head">' + (showHeading ? '<h3>' + t('bilingualChat') + '</h3>' : '')
    + '<span>' + t('chatDemo') + '</span></div>'
    + '<div class="messages" aria-live="polite"><p>' + t('chatLoading') + '</p></div>'
    + '<form class="draft"><div id="draft-quote" hidden></div><label>' + t('message')
    + '<textarea rows="2" name="text" maxlength="600" required placeholder="' + t('chatPlaceholder') + '"></textarea></label>'
    + '<p class="form-error" hidden></p><div class="action-row"><button class="primary" type="submit">' + t('send') + '</button>'
    + '<button class="secondary" type="button" id="sample-question">' + t('sampleQuestion') + '</button></div></form></div>';
}

/* 「随口一问」：一句短问题，不必先写完整需求。
   建议句按对象给：问厂家是产能/打样，问人是档期/作品，问外包帖是预算/时间。
   发出去以后就落进「消息」的私聊里，可以接着聊。 */
const quickQuestions = {
  factory: [
    ['现在还能接小批量吗？', 'Can you take a small batch right now?'],
    ['打样大概多久、怎么收费？', 'How long does a sample take, and what does it cost?'],
    ['这个月还有档期吗？', 'Do you have capacity this month?']
  ],
  person: [
    ['最近有空聊个项目吗？', 'Do you have time to talk about a project?'],
    ['想请教一下你熟悉的品类。', 'I’d like to ask about the categories you know best.'],
    ['方便发一份作品或简历吗？', 'Could you share a portfolio or résumé?']
  ],
  brief: [
    ['这个需求还在吗？', 'Is this brief still open?'],
    ['预算和交付时间大概是什么范围？', 'What budget and timeline do you have in mind?'],
    ['可以先聊聊需求细节吗？', 'Can we talk through the details first?']
  ]
};

/* 两段演示的共同入口：先说清「跟谁、几步、看什么」，再让用户选。
   以前是两个并排的同款按钮，谁也不知道差别在哪。 */
function openDemoPicker() {
  const dialog = el('demo-picker');
  const choices = [
    {
      key: 'buyer', tag: ui('采购 · 6 步', 'Sourcing · 6 steps'),
      title: ui('探访演示', 'Visit demo'),
      body: ui('跟着迪拜酒店的采购 Samira：把英文询盘粘进采购清单、筛出六家顺德厂商、生成六站路线，最后在群聊里确认到访。',
        'Follow Samira, a Dubai hotel buyer: paste an English inquiry, shortlist six Foshan suppliers, build a six-stop route, and confirm the visit in chat.')
    },
    {
      key: 'outsourcing', tag: ui('外包 · 3 步', 'Outsourcing · 3 steps'),
      title: ui('外包演示', 'Outsourcing demo'),
      body: ui('跟着马德里的菜谱顾问 Lucía：打开一条料理机本地化需求，投递简历和作品集，和厂家谈定西班牙试点项目。',
        'Follow Lucía, a Madrid recipe consultant: open a smart-cooker localization brief, send a portfolio, and agree a Spanish pilot with the factory.')
    }
  ];
  showDialog(dialog, ui('看一段演示', 'Watch a demo'), '<p>'
    + ui('两段都是站内真实操作的录放，不用注册，随时可以退出。',
      'Both replay real interactions in this site. No sign-up, exit any time.') + '</p>'
    + '<div class="demo-choices">' + choices.map(choice => '<button type="button" class="demo-choice" data-demo="'
      + choice.key + '"><span class="demo-choice-tag">' + escape(choice.tag) + '</span><strong>'
      + escape(choice.title) + '</strong><span>' + escape(choice.body) + '</span>'
      + '<span class="demo-choice-go">' + ui('开始 →', 'Start →') + '</span></button>').join('') + '</div>');
  dialog.querySelector('.demo-choices').onclick = event => {
    const button = event.target.closest('[data-demo]');
    if (!button) return;
    dialog.close();
    (button.dataset.demo === 'outsourcing' ? launchOutsourcingDemo : launchBuyerDemo)();
  };
}


function openQuickChat({ factory, person, name, topic = 'person' }) {
  const dialog = el('quick-chat');
  const prompts = quickQuestions[topic] || quickQuestions.person;
  const english = getLanguage() === 'en';
  const title = ui('问一句', 'Quick question');
  showDialog(dialog, title, '<h2>' + escape(name) + '</h2><p>'
    + ui('一句话就能发出去。之后在「消息」里继续聊。', 'Send one line now. Continue in Messages later.')
    + '</p><div class="quick-prompts">'
    + prompts.map((prompt, index) => '<button type="button" class="quick-prompt" data-prompt="' + index + '">'
      + escape(prompt[english ? 1 : 0]) + '</button>').join('') + '</div>'
    + '<form class="dialog-form quick-form"><label class="form-field"><span>'
    + ui('要问的话', 'Your question') + '</span><textarea name="text" rows="3" maxlength="400" required placeholder="'
    + escape(ui('比如：这个月还有档期吗？', 'e.g. Do you have capacity this month?')) + '"></textarea></label>'
    + '<p class="form-error" hidden role="alert"></p>'
    + '<div class="action-row"><button class="primary" type="submit">' + ui('发送', 'Send')
    + '</button><button class="secondary" type="button" data-quick-cancel>' + ui('取消', 'Cancel') + '</button></div></form>');
  const form = dialog.querySelector('.quick-form');
  const field = form.elements.text;
  dialog.querySelector('.quick-prompts').onclick = event => {
    const chip = event.target.closest('[data-prompt]');
    if (!chip) return;
    field.value = prompts[Number(chip.dataset.prompt)][english ? 1 : 0];
    for (const button of dialog.querySelectorAll('.quick-prompt')) button.classList.toggle('is-picked', button === chip);
    field.focus();
  };
  field.onkeydown = event => {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      form.requestSubmit();
    }
  };
  dialog.querySelector('[data-quick-cancel]').onclick = () => dialog.close();
  form.onsubmit = event => {
    event.preventDefault();
    const text = field.value.trim();
    if (!text) return;
    const target = factory ? { factoryId: factory } : { personId: person };
    dialog.close();
    messagesCenter.open({ target, name: data.profile.name, draft: text });
  };
  field.focus();
}

/* 列表里的私聊按钮统一走这里：卡片本身还是打开详情，
   只有这个按钮是「直接开聊」。 */
function chatFromButton(button) {
  if (!button) return false;
  const { chatFactory: factory, chatPerson: person, chatName: name, chatTopic: topic } = button.dataset;
  if (!factory && !person) return false;
  openQuickChat({ factory, person, name, topic });
  return true;
}

function openFactory(id) {
  const factory = data.factories.find(item => item.id === id);
  if (!factory) return;
  state.selected = id;
  render();
  const dialog = el('detail');
  showDialog(dialog, t('factoryProfile'), factoryDetails(factory));
  el('factory-direct-chat').onclick = () => messagesCenter.open({ target: { factoryId: id }, name: data.profile.name });
  bindMapDetailAction(dialog, factory);
  el('company-projects')?.addEventListener('click', () => {
    dialog.close();
    changeView('opportunities');
    state.companyId = id;
    selectRegion(factory.cityId);
  });
  bindChat(dialog, factory);
  /* 内嵌洽谈区现在只剩折叠标题，不再有单独的按钮去展开它。
     展开时把焦点放到输入框，省一次点击。 */
  el('factory-chat').addEventListener('toggle', event => {
    if (event.target.open) dialog.querySelector('.chat textarea')?.focus();
  });
  const saveButton = el('detail-save');
  saveButton.onclick = async () => {
    const error = el('detail-save-error');
    saveButton.disabled = true;
    error.hidden = true;
    try {
      saveButton.textContent = await saveFactory(id) ? '♥ ' + t('saved') : '♡ ' + t('save');
    } catch (failure) {
      error.textContent = failure.message;
      error.hidden = false;
    } finally {
      saveButton.disabled = false;
    }
  };
  const preview = el('preview-media');
  preview.onclick = async () => {
    const mediaError = el('media-error');
    preview.disabled = true;
    mediaError.hidden = true;
    try {
      const sample = await api('media/preview', 'POST', { factoryId: id });
      showDialog(el('media'), t('productVideo'), '<h2>' + t('videoTitle') + '</h2><p>' + t('videoNote') + '</p>'
        + '<video src="' + escape(sample.url) + '" autoplay controls muted playsinline></video>');
    } catch (failure) {
      mediaError.textContent = failure.message;
      mediaError.hidden = false;
    } finally {
      preview.disabled = false;
    }
  };
}

function bindChat(dialog, target) {
  const { id } = target;
  const chat = dialog.querySelector('.chat');
  const messages = chat.querySelector('.messages');
  const form = chat.querySelector('form');
  const text = form.elements.text;
  const error = form.querySelector('.form-error');
  const draftQuote = el('draft-quote');
  const notes = document.createElement('div');
  form.append(notes);
  useProcurementNotes(notes, text, { api, ui });
  let quoteId = '';
  let submitted = false;

  const loadHistory = () => api('conversations/' + id).then(items => {
    if (!submitted) renderMessages(messages, items);
  }).catch(failure => {
    if (!submitted) messages.textContent = failure.message;
  });
  const section = chat.closest('details');
  if (section && !section.open) {
    const loadWhenOpen = () => {
      if (!section.open) return;
      section.removeEventListener('toggle', loadWhenOpen);
      loadHistory();
    };
    section.addEventListener('toggle', loadWhenOpen);
  } else {
    loadHistory();
  }
  for (const trigger of dialog.querySelectorAll('[data-quote]')) {
    trigger.onclick = () => {
      quoteId = trigger.dataset.quote;
      const quote = quoteId === 'product'
        ? { label: localize(target, 'product'), image: target.image }
        : { label: target.profile ? localize(target.profile, 'bio') : localize(target, 'summary') };
      draftQuote.innerHTML = showQuote(quote);
      const clear = document.createElement('button');
      clear.type = 'button';
      clear.className = 'quote-trigger';
      clear.textContent = t('remove');
      clear.onclick = () => { quoteId = ''; draftQuote.hidden = true; };
      draftQuote.firstElementChild.append(clear);
      draftQuote.hidden = false;
      chat.scrollIntoView({ block: 'end', behavior: 'smooth' });
      text.focus({ preventScroll: true });
    };
  }
  el('sample-question').onclick = () => {
    if (target.profile) {
      text.value = 'Can we discuss your project requirements?';
    } else if (target.industry === 'electronics') {
      text.value = 'What is your minimum order and can you customize the enclosure?';
    } else {
      text.value = 'Can I choose a different leather and order 50 chairs for the first batch?';
    }
    text.focus();
  };
  form.onsubmit = async event => {
    event.preventDefault();
    const send = form.querySelector('[type="submit"]');
    if (send.disabled) return;
    send.disabled = true;
    error.hidden = true;
    try {
      const result = await api('conversations/' + id, 'POST', { text: text.value, quoteId });
      submitted = true;
      renderMessages(messages, result);
      text.value = '';
      quoteId = '';
      draftQuote.hidden = true;
    } catch (failure) {
      error.textContent = failure.message;
      error.hidden = false;
    } finally {
      send.disabled = false;
    }
  };
}

function openOpportunity(id) {
  const post = data.opportunities.find(item => item.id === id);
  if (!post) return;
  state.selected = id;
  render();
  const factory = data.factories.find(item => item.id === post.factoryId);
  const publisher = post.publisherId && data.people.find(person => person.id === post.publisherId);
  const dialog = el('detail');
  const profileMarkup = post.profile
    ? '<div class="summary-row"><p>' + escape(localize(post.profile, 'bio')) + '</p><button class="quote-trigger" data-quote="summary">'
      + t('quoteBio') + '</button></div>' + profileLinks(post.profile) + chatForm()
    : '';
  const destination = factory || post;
  const location = locationName(destination);
  const overview = localize(post, 'detail') || localize(post, 'overview');
  const deliverable = localize(post, 'deliverable');
  const owner = factory || publisher;
  const ownerFact = owner ? '<div><dt>' + (publisher ? ui('发布方', 'Publisher') : t('postedBy'))
    + '</dt><dd>' + escape(localize(owner, 'name')) + '</dd></div>' : '';
  const locationFact = location ? '<div><dt>' + (publisher ? ui('发布方所在地', 'Publisher location') : t('talentLocation'))
    + '</dt><dd>' + escape(location) + '</dd></div>' : '';
  const facts = ownerFact || locationFact ? '<dl class="facts">' + ownerFact + locationFact + '</dl>' : '';
  const cookingDemo = rehearsalPath.endsWith('/outsourcing') && post.id === 'cooking-localization';
  showDialog(dialog, owner ? ui('外包需求', 'Outsourcing brief') : t('opportunityDetails'), '<span class="tag">'
    + escape(outsourcingLabel(post.focus) || localize(post, 'type')) + '</span><h2>'
    + escape(localize(post, 'title')) + '</h2>' + facts
    + (publisher ? '<div class="action-row"><button type="button" class="secondary" data-show-map>' + t('showOnMap')
      + '</button><button type="button" class="secondary" id="opportunity-publisher">'
      + ui('查看发布方名片', 'View publisher profile') + '</button>'
      + '<button type="button" class="primary" id="opportunity-message">'
      + ui('问发布方一句', 'Ask the publisher') + '</button></div><p>' + ui('模拟需求', 'Sample brief') + '</p>'
      : mapDetailActions(post, destination)) + '<h3>' + t('projectOverview') + '</h3><p>'
    + escape(overview) + '</p>' + (deliverable ? '<h3>' + ui('希望交付', 'Desired deliverable') + '</h3><p>' + escape(deliverable) + '</p>' : '')
    + (cookingDemo ? cookingMarkets(ui) + '<button class="primary" type="button" data-cooking-apply>'
      + ui('以个人身份联系厂家', 'Contact the manufacturer') + '</button>'
      : factory ? '<button class="primary" id="opportunity-factory">' + t('viewAndContact')
      + '</button>' : profileMarkup));
  bindMapDetailAction(dialog, post);
  if (cookingDemo) dialog.querySelector('[data-cooking-apply]').onclick = () =>
    openCookingApplication({ dialog: el('messages-center'), api, ui, escape, showDialog });
  else if (factory) el('opportunity-factory').onclick = () => openFactory(factory.id);
  if (publisher) {
    el('opportunity-publisher').onclick = () => openPerson(publisher.id);
    el('opportunity-message').onclick = () =>
      openQuickChat({ person: publisher.id, name: localize(publisher, 'name'), topic: 'brief' });
  }
  if (post.profile) bindChat(dialog, post);
}

function locationName(record) {
  if (record.countryId) return localize(record, 'address') || localize(directoryCity(record.cityId), 'name') || '';
  const city = data.geography.cities.find(item => item.id === record.cityId);
  const country = data.geography.countries.find(item => item.id === record.country);
  const area = localize(city, 'name') || localize(country, 'name');
  const address = localize(record, 'address');
  if (address) return [area, address].filter(Boolean).join(' · ');
  return localize(record, 'label') || area || localize(record, 'district') || '';
}

function mapDetailActions(record, destination = record) {
  if (!Number.isFinite(destination.lat) || !Number.isFinite(destination.lon)) return '';
  const url = directionUrl(null, destination);
  const show = record.cityId ? '<button type="button" class="secondary" data-show-map>' + t('showOnMap') + '</button>' : '';
  const directions = url ? '<a class="secondary directions-link" href="' + escape(url) + '" target="_blank" rel="noopener noreferrer">'
    + t('googleDirections') + ' ↗</a>' : '';
  return '<div class="action-row">' + show + directions + '</div>' + (directions ? '<p>' + t('demoDirectionsNote') + '</p>' : '');
}

function bindMapDetailAction(dialog, record) {
  dialog.querySelector('[data-show-map]')?.addEventListener('click', () => focusRecord(record));
}

function profileLinks(profile) {
  const links = [];
  if (profile.portfolio) {
    links.push('<a href="' + escape(profile.portfolio) + '" target="_blank" rel="noopener noreferrer">'
      + t('resumeOrPortfolio') + ' ↗</a>');
  }
  if (profile.resumeUrl) {
    links.push('<a href="' + escape(profile.resumeUrl) + '" download>' + t('resumeDownload') + '</a>');
  }
  return links.length ? '<div class="shop-row">' + links.join('') + '</div>' : '';
}

function openPerson(id) {
  const person = data.people.find(item => item.id === id);
  if (!person) return;
  state.selected = id;
  render();
  const location = locationName(person);
  const dialog = el('detail');
  const facts = (location ? '<div><dt>' + t('talentLocation') + '</dt><dd>' + escape(location) + '</dd></div>' : '')
    + (person.languages ? '<div><dt>' + ui('沟通语言', 'Languages') + '</dt><dd>'
      + escape(localize(person, 'languages')) + '</dd></div>' : '');
  showDialog(dialog, t('talentCard'),
    '<h2>' + escape(localize(person, 'name')) + '</h2><p class="tag">' + escape(localize(person, 'role')) + '</p>'
    + (person.simulated ? '<p>' + ui('模拟人才档案', 'Sample talent profile') + '</p>' : '')
    + (facts ? '<dl class="facts">' + facts + '</dl>' : '')
    + '<div class="action-row"><button class="primary" type="button" data-quick-person>'
    + ui('问一句 / 私聊', 'Ask / Message') + '</button></div>'
    + mapDetailActions(person) + '<p>' + escape(localize(person, 'bio')) + '</p>' + profileLinks(person));
  bindMapDetailAction(dialog, person);
  dialog.querySelector('[data-quick-person]').onclick = () =>
    openQuickChat({ person: person.id, name: localize(person, 'name'), topic: 'person' });
}

function options(values, selected) {
  return values.map(value => {
    const [key, label] = Array.isArray(value) ? value : [value, translateValue(value)];
    return '<option value="' + escape(key) + '"' + (key === selected ? ' selected' : '') + '>' + escape(label) + '</option>';
  }).join('');
}

function field(label, control) {
  return '<label class="form-field"><span>' + t(label) + '</span>' + control + '</label>';
}

function districtField(selected) {
  return field('district', '<select name="district">' + options(Object.keys(data.districts), selected) + '</select>');
}

function locationFields(record, addressKey) {
  const provinces = new Map(data.geography.provinces.map(province => [province.id, province]));
  const cities = data.geography.cities.map(city =>
    [city.id, localize(provinces.get(city.provinceId), 'name') + ' · ' + localize(city, 'name')]);
  return '<div class="field-pair">' + field('city', '<select name="cityId">' + options(cities, record.cityId || 'foshan')
    + '</select>') + '<div id="editor-district">' + districtField(record.district) + '</div></div>'
    + field(addressKey, '<input name="address" maxlength="180" placeholder="' + t('addressExample')
      + '" value="' + escape(record.address) + '">')
    + '<div class="action-row"><button type="button" class="secondary" data-pick-location>'
    + t('selectMapPoint') + '</button><p class="location-status" aria-live="polite">' + t('locationApproximate') + '</p></div>';
}

function bindLocationFields(form, record) {
  let point;
  let currentPoint = Number.isFinite(record?.lat) && Number.isFinite(record?.lon)
    ? { lat: record.lat, lon: record.lon } : null;
  const status = form.querySelector('.location-status');
  const showPoint = () => {
    const displayedPoint = point || currentPoint;
    status.textContent = displayedPoint
      ? t(point ? 'selectedMapPoint' : 'existingMapPoint', {
        lat: displayedPoint.lat.toFixed(4), lon: displayedPoint.lon.toFixed(4)
      }) : t('locationApproximate');
  };
  const update = () => {
    const localDistrict = form.elements.cityId.value === 'foshan';
    el('editor-district').hidden = !localDistrict;
    form.elements.district.disabled = !localDistrict;
  };
  const resetPoint = () => {
    point = undefined;
    currentPoint = null;
    showPoint();
  };
  form.elements.cityId.addEventListener('change', () => {
    update();
    resetPoint();
  });
  form.elements.district.addEventListener('change', resetPoint);
  form.querySelector('[data-pick-location]').onclick = () => {
    pickLocation({
      cityId: form.elements.cityId.value,
      onPick: location => {
        point = location;
        showPoint();
      }
    });
  };
  update();
  showPoint();
  return () => point;
}

function resumeFields(profile) {
  const saved = profile.resumeName
    ? '<p>' + escape(t('resumeCurrent', { name: profile.resumeName })) + '</p><div class="checks"><label>'
      + '<input name="removeResume" type="checkbox"> ' + t('resumeRemove') + '</label></div>' : '';
  return field('resumeUpload', '<input name="resumeFile" type="file" accept=".pdf,application/pdf">')
    + '<p>' + t('resumeLimit') + '</p>' + saved + '<div class="checks"><label><input type="checkbox" name="published"'
    + (profile.published ? ' checked' : '') + '> ' + t('listingVisibility') + '</label></div>';
}

function readResume(file) {
  if (file.size > 2 * 1024 * 1024 || !/\.pdf$/i.test(file.name)) throw new Error(t('resumeInvalid'));
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve({ name: file.name, data: String(reader.result).split(',')[1] });
    reader.onerror = () => reject(new Error(t('resumeReadFailed')));
    reader.readAsDataURL(file);
  });
}

function openEditor(mode) {
  const editor = el('edit');
  const profile = data.profile;
  const profileMode = mode === 'profile';
  const factoryMode = mode === 'factory';
  const tabs = profileMode ? '' : '<div class="form-tabs"><button class="secondary" data-editor="post">' + t('postOpportunity')
    + '</button><button class="secondary" data-editor="factory">' + t('registerFactory')
    + '</button><button class="secondary" data-editor="profile">' + t('talentCard') + '</button></div>';
  let controls;
  if (profileMode) {
    controls = field('displayName', '<input name="name" required maxlength="44" value="' + escape(localize(profile, 'name')) + '">')
      + field('role', '<input name="role" required maxlength="60" value="' + escape(localize(profile, 'role')) + '">')
      + locationFields(profile, 'publicAddress')
      + field('personalBio', '<textarea name="bio" required rows="3" maxlength="500">' + escape(localize(profile, 'bio')) + '</textarea>')
      + field('portfolioLink', '<input name="portfolio" type="url" value="' + escape(profile.portfolio) + '">')
      + resumeFields(profile);
  } else if (factoryMode) {
    controls = field('factoryName', '<input name="name" required maxlength="44">')
      + locationFields({ cityId: state.cityId || 'foshan' }, 'companyAddress')
      + '<div class="field-pair">' + field('industry', '<select name="industry">'
      + options(data.industries.map(industry => [industry.id, localize(industry, 'name')]), state.industry) + '</select>')
      + field('category', '<select name="category">' + options(data.categoriesByIndustry[state.industry]) + '</select>') + '</div>'
      + field('primaryProduct', '<input name="product" required maxlength="60">')
      + field('overview', '<textarea name="summary" required rows="2" maxlength="400"></textarea>')
      + field('contact', '<input name="contact" required maxlength="100" placeholder="' + t('contactExample') + '">')
      + '<div class="field-pair">' + field('shopPlatform', '<select name="shopName">' + options(['淘宝', '抖音', '亚马逊']) + '</select>')
      + field('shopLink', '<input name="shopUrl" type="url">') + '</div>'
      + '<div class="checks"><label><input type="checkbox" name="custom"> ' + t('supportsCustomization')
      + '</label><label><input type="checkbox" name="visits"> ' + t('acceptsVisits') + '</label></div>';
  } else {
    const focuses = data.outsourcingFocuses;
    const focus = focuses.find(item => item.id === state.filter)?.id || 'upgrade';
    controls = '<div class="field-pair">' + field('demoFactory', '<select name="factoryId" required>'
      + options(data.factories.map(factory => [factory.id, localize(factory, 'name')]), state.companyId || state.selected) + '</select>')
      + field('outsourcingFocus', '<select name="focus">' + options(focuses.map(item => [item.id, localize(item, 'name')]), focus) + '</select>') + '</div>'
      + field('opportunityType', '<select name="type">' + options(data.opportunityTypes, '项目合作') + '</select>')
      + field('title', '<input name="title" required maxlength="70">')
      + field('outsourcingBrief', '<textarea name="detail" required rows="4" maxlength="600"></textarea>')
      + field('outsourcingDeliverable', '<input name="deliverable" maxlength="240">')
      + (data.factories.length ? '' : '<p>' + t('createCompanyFirst') + '</p>');
  }
  showDialog(editor, t(profileMode ? 'profile' : 'publish'), '<h2>' + t(profileMode ? 'editProfile' : factoryMode ? 'newFactory' : 'newOpportunity')
    + '</h2>' + tabs + '<form class="dialog-form">' + controls + '<p class="form-error" hidden></p>'
    + '<button class="primary" type="submit"' + (mode === 'post' && !data.factories.length ? ' disabled' : '') + '>'
    + t(profileMode ? 'saveProfile' : factoryMode ? 'publishDemo' : 'publishOutsourcing') + '</button></form>'
    + (profileMode ? verificationForm(profile) : ''));
  for (const button of editor.querySelectorAll('[data-editor]')) button.onclick = () => openEditor(button.dataset.editor);
  const form = editor.querySelector('.dialog-form');
  const getPoint = profileMode || factoryMode ? bindLocationFields(form, profileMode ? profile : null) : null;
  if (profileMode) bindVerification(editor);
  if (factoryMode) {
    form.elements.industry.onchange = () => {
      form.elements.category.innerHTML = options(data.categoriesByIndustry[form.elements.industry.value]);
    };
  }
  if (!profileMode && !factoryMode) {
    const updatePrompts = () => {
      const suffix = form.elements.focus.value === 'export' ? 'Export' : 'Upgrade';
      form.elements.title.placeholder = t('title' + suffix);
      form.elements.detail.placeholder = t('brief' + suffix);
      form.elements.deliverable.placeholder = t('deliverable' + suffix);
    };
    form.elements.focus.addEventListener('change', updatePrompts);
    updatePrompts();
  }
  form.onsubmit = async event => {
    event.preventDefault();
    const submit = form.querySelector('[type="submit"]');
    const error = form.querySelector('.form-error');
    submit.disabled = true;
    error.hidden = true;
    const values = Object.fromEntries(new FormData(form));
    Object.assign(values, getPoint?.());
    try {
      if (profileMode) {
        for (const name of ['name', 'role', 'bio']) {
          if (values[name] === localize(profile, name)) values[name] = profile[name];
        }
        const file = form.elements.resumeFile.files[0];
        delete values.resumeFile;
        delete values.removeResume;
        values.published = form.elements.published.checked;
        if (file) values.resume = await readResume(file);
        else if (form.elements.removeResume?.checked) values.resume = null;
        data.profile = await api('profile', 'PUT', values);
        await refreshData();
        if (data.profile.published) {
          changeView('people');
          selectRegion(data.profile.cityId);
        }
      } else if (factoryMode) {
        const factory = await api('factories', 'POST', {
          ...values, custom: form.elements.custom.checked, visits: form.elements.visits.checked
        });
        data.factories.unshift(factory);
        state.industry = factory.industry;
        state.factoryScope = '';
        state.provinceId = factory.provinceId;
        state.cityId = factory.cityId;
        changeView('factories');
      } else {
        if (!values.deliverable.trim()) delete values.deliverable;
        const post = await api('opportunities', 'POST', { ...values, ownerType: '厂家' });
        data.opportunities.unshift(post);
        changeView('opportunities');
        selectRegion(post.cityId);
      }
      editor.close();
      toast(t(profileMode ? 'profileSaved' : 'demoPublished'));
    } catch (failure) {
      error.textContent = failure.message;
      error.hidden = false;
    } finally {
      submit.disabled = false;
    }
  };
}

function verificationForm(profile) {
  const countries = data.geography.countries;
  const country = countries.find(item => item.id === profile.verification?.country);
  const choices = countries.map(item => [item.id, localize(item, 'name')]);
  return '<form id="verify-profile" class="chat"><h3>' + t('regionVerification') + '</h3>'
    + '<p>' + t('verificationNote') + '</p>'
    + (country ? '<div><span class="tag">' + escape(t('verifiedCountry', { country: localize(country, 'name') })) + '</span></div>' : '')
    + field('country', '<select name="country">' + options(choices, country?.id || 'US') + '</select>')
    + '<p class="form-error" role="alert" hidden></p>'
    + '<div class="action-row"><button class="secondary" type="submit">' + t('verify') + '</button></div></form>';
}

function bindVerification(editor) {
  const form = el('verify-profile');
  form.onsubmit = async event => {
    event.preventDefault();
    const submit = form.querySelector('[type="submit"]');
    const error = form.querySelector('.form-error');
    submit.disabled = true;
    error.hidden = true;
    try {
      const country = form.elements.country.value;
      await api('profile/verify', 'POST', { country });
      await refreshData({ verifiedCountry: country });
      editor.close();
      toast(t('verificationSaved'));
    } catch (failure) {
      error.textContent = failure.message || t('verificationFailed');
      error.hidden = false;
    } finally {
      submit.disabled = false;
    }
  };
}

async function init() {
  setLanguage(getLanguage());
  renderShell();
  globeMap = createIndustryMap({
    controls: { zoomIn: 'globe-zoom-in', zoomOut: 'globe-zoom-out', recenter: 'globe-recenter' },
    onSelect: id => { if (!placement) selectPoint(id); },
    onPlace: finishPlacement
  });
  streetMap = createStreetMap({
    onSelect: id => { if (!placement) selectPoint(id); },
    onPlace: finishPlacement,
    onViewport: viewport => {
      if (!placement && state.view !== 'collaboration' && state.mapMode === 'street' && viewport.source === 'user') {
        state.mapMoved = true;
        el('search-area').hidden = false;
      }
    }
  });
  showMapMode('street');
  try {
    await refreshData();
    streetMap.fitPoints([...mapPoints.values()]);
  } catch {
    el('results').innerHTML = '<p class="empty">' + ui('演示数据加载失败，请刷新页面。', 'The demo could not load. Refresh to try again.') + '</p>';
    return;
  }
  for (const button of document.querySelectorAll('[data-view]')) {
    button.onclick = () => {
      el('category-menu').open = false;
      el('account-menu').open = false;
      if (button.dataset.view !== 'collaboration') state.provinceId = state.cityId = '';
      changeView(button.dataset.view);
      if (state.view === 'collaboration' && state.mapMode === 'street') streetMap.fitPoints([...mapPoints.values()]);
    };
  }
  messagesCenter = createMessages({ dialog: el('messages-center'), api, ui, escape, localize, showDialog, rehearsalPath,
    /* 「＋ 新对话」要用到全站对象，消息模块自己拿不到 data，所以从外面递进去。 */
    directory: () => [
      ...data.people.map(person => ({
        kind: 'person', id: person.id, name: localize(person, 'name'),
        role: localize(person, 'role'), where: localize(person, 'address')
      })),
      ...data.factories.map(factory => ({
        kind: 'factory', id: factory.id, name: localize(factory, 'name'),
        role: localize(factory, 'product'), where: localize(factory, 'label')
      }))
    ] });
  el('messages-open').onclick = () => messagesCenter.open({ name: data.profile.name });
  // 演示页里这个按钮是「退出演示」，不是「再开一个演示」。
  el('buyer-demo-open').onclick = rehearsalPath ? () => location.assign('/') : openDemoPicker;
  const visitPlanner = createVisitPlanner({
    dialog: el('visits'), api, ui, escape, localize, getLanguage, showDialog,
    openGroup: target => messagesCenter.open({ target, name: data.profile.name })
  });
  el('procurements-open').onclick = () => {
    const desk = createProcurementDesk({
      dialog: el('procurements'), api, ui, escape, localize, showDialog, geography: data.geography,
      products: data.procurementProducts,
      onVisit: record => {
        const cities = data.geography.cities;
        const chosen = data.factories.filter(factory => record.selectedIds.includes(factory.id) && factory.visits);
        const eligible = cities.filter(city => chosen.some(factory => factory.cityId === city.id));
        if (!eligible.length) {
          toast(ui('请先选择至少一家支持国内到访的厂家。', 'Select at least one factory eligible for a domestic visit.'));
          return;
        }
        visitPlanner.open({ cities: eligible, cityId: eligible[0].id, procurement: record,
          topic: localize(data.procurementProducts.find(product => product.id === record.criteria.product), 'name') });
      },
      onChat: (record, factoryId) => {
        if (!record.selectedIds.includes(factoryId)) {
          toast(ui('请重新选择一家符合筛选条件的厂家。', 'Select a factory that matches the current filters.'));
          return;
        }
        messagesCenter.open({ target: { factoryId }, name: data.profile.name, procurement: record });
      }
    });
    desk.open();
  };
  const openInvite = () => {
    const invite = new URLSearchParams(location.hash.slice(1)).get('chat-invite');
    if (invite) messagesCenter.open({ invite });
  };
  window.addEventListener('hashchange', openInvite);
  openInvite();
  el('visit-open').onclick = () => {
    const cities = data.geography.cities;
    const selected = state.view === 'collaboration' ? state.collaboratorCity : state.cityId;
    visitPlanner.open({ cities, cityId: cities.some(city => city.id === selected) ? selected : 'foshan' });
  };
  el('talent-scope').onchange = event => {
    if (state.view === 'factories') state.factoryScope = event.target.value;
    else if (state.view === 'opportunities') state.outsourcingScope = event.target.value;
    else state.talentScope = event.target.value;
    state.provinceId = state.cityId = state.selected = '';
    state.searchOrigin = state.searchBounds = null;
    state.mapMoved = false;
    render();
  };
  el('match-form').onsubmit = event => {
    event.preventDefault();
    const input = el('match-request');
    const error = el('match-error');
    const text = input.value.trim();
    /* 空着点「找合作线索」原来只是把光标放回输入框，页面上一句话都没有。
       现在写清楚可以怎么开始，并给出示例入口。 */
    if (!text) {
      error.textContent = ui('写一句你想做的事，或者点下面任意一个示例。',
        'Describe what you want to do, or tap one of the examples below.');
      error.hidden = false;
      input.focus();
      return;
    }
    error.hidden = true;
    matchRequest(text);
  };
  el('collaborator-city').onchange = event => {
    state.collaboratorCity = event.target.value;
    state.selected = '';
    collaboration.counterpart = null;
    render();
    if (state.mapMode === 'street') streetMap.fitPoints([...mapPoints.values()]);
  };
  el('match-examples').onclick = event => {
    const button = event.target.closest('[data-example]');
    if (!button) return;
    const example = examples[Number(button.dataset.example)][getLanguage()][1];
    el('match-request').value = example;
    matchRequest(example);
  };
  el('match-results').onclick = event => {
    if (chatFromButton(event.target.closest('[data-chat-factory], [data-chat-person]'))) return;
    const candidate = event.target.closest('[data-candidate]');
    if (candidate) openCollaborationCandidate(candidate.dataset.candidate);
    if (event.target.closest('#brief-open')) showBrief();
    if (event.target.closest('#match-clear')) {
      el('match-request').value = '';
      matchRequest('');
      el('match-toggle').focus({ preventScroll: true });
    }
  };
  el('zoom-in').onclick = () => streetMap.zoomIn();
  el('zoom-out').onclick = () => streetMap.zoomOut();
  el('device-location').onclick = locateDevice;
  el('search-area').onclick = () => {
    const viewport = streetMap.getViewport();
    if (!viewport) return;
    state.searchBounds = viewport.bounds;
    state.searchOrigin = { ...viewport.center, name: '地图中心', en: { name: 'Map center' } };
    state.mapMoved = false;
    render();
  };
  el('place-query').oninput = renderPlaceSearch;
  el('place-query').onfocus = renderPlaceSearch;
  el('place-query').onkeydown = event => {
    if (event.key === 'Escape') el('place-results').hidden = true;
  };
  el('place-search').onsubmit = event => {
    event.preventDefault();
    renderPlaceSearch();
    if (placeMatches[0]) choosePlace(placeMatches[0]);
  };
  el('place-results').onclick = event => {
    const option = event.target.closest('[data-place]');
    if (option) choosePlace(placeMatches[Number(option.dataset.place)]);
  };
  document.addEventListener('pointerdown', event => {
    if (!event.target.closest('.geo-search')) el('place-results').hidden = true;
    for (const id of ['category-menu', 'account-menu']) {
      const disclosure = el(id);
      if (!disclosure.contains(event.target)) disclosure.open = false;
    }
  });
  el('placement-cancel').onclick = () => finishPlacement();
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !placement) {
      for (const id of ['category-menu', 'account-menu']) {
        const disclosure = el(id);
        if (!disclosure.open) continue;
        disclosure.open = false;
        disclosure.querySelector('summary').focus();
      }
    }
    if (placement && event.key === 'Escape') {
      event.preventDefault();
      finishPlacement();
    }
  });
  el('language-toggle').onclick = () => {
    setLanguage(getLanguage() === 'en' ? 'zh' : 'en');
    render();
  };
  el('favorites-toggle').onclick = () => {
    el('account-menu').open = false;
    changeView('factories', !state.onlySaved);
  };
  el('industry-picker').onclick = event => {
    const button = event.target.closest('[data-industry]');
    if (!button) return;
    state.industry = button.dataset.industry;
    state.filter = '';
    state.selected = '';
    if (state.mapMode === 'street' && state.cityId && !state.searchBounds && !data.factories.some(factory =>
      factory.cityId === state.cityId && factory.industry === state.industry)) {
      const preferred = state.industry === 'electronics' ? 'shenzhen' : 'foshan';
      selectRegion(preferred);
    }
    render();
    el('industry-picker').querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
  };
  el('map-breadcrumb').onclick = event => {
    const button = event.target.closest('[data-region]');
    if (button) selectRegion(button.dataset.region);
  };
  el('location-controls').onclick = event => {
    if (event.target.closest('#map-mode')) {
      const mode = state.mapMode === 'street' ? 'globe' : 'street';
      if (state.view === 'collaboration') {
        showMapMode(mode);
        render();
        if (mode === 'street') streetMap.fitPoints([...mapPoints.values()]);
      } else if (['people', 'opportunities'].includes(state.view) || state.factoryScope) {
        showMapMode(mode);
        render();
      } else {
        showMapMode(mode, true);
      }
      return;
    }
    const button = event.target.closest('[data-focus]');
    if (!button) return;
    state.worldCenter = button.dataset.focus === 'asia' ? asia
      : data.geography.countries.find(item => item.id === button.dataset.focus) || asia;
    render();
  };
  el('query').oninput = event => {
    state.query = event.target.value;
    render();
  };
  el('filters').onclick = event => {
    const filter = event.target.closest('[data-filter]');
    if (!filter) return;
    state.filter = filter.dataset.filter;
    el('category-menu').open = false;
    render();
    el('category-toggle').focus({ preventScroll: true });
  };
  el('outsourcing-filters').onclick = event => {
    const button = event.target.closest('[data-focus-filter]');
    if (!button) return;
    state.filter = button.dataset.focusFilter;
    render();
    el('outsourcing-filters').querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
  };
  const itemClick = async event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (chatFromButton(button)) return;
    if (button.dataset.region) selectRegion(button.dataset.region);
    if (button.dataset.factory) openFactory(button.dataset.factory);
    if (button.dataset.post) openOpportunity(button.dataset.post);
    if (button.dataset.person) openPerson(button.dataset.person);
    if (button.dataset.save) {
      button.disabled = true;
      try {
        const saved = await saveFactory(button.dataset.save);
        toast(saved ? ui('已加入收藏', 'Added to saved factories') : ui('已取消收藏', 'Removed from saved factories'));
        el('results').querySelector('[data-save="' + button.dataset.save + '"]')?.focus({ preventScroll: true });
      } catch (failure) {
        toast(failure.message);
      } finally {
        button.disabled = false;
      }
    }
  };
  el('results').onclick = itemClick;
  el('company-scope').onclick = event => {
    if (!event.target.closest('#clear-company')) return;
    state.companyId = '';
    render();
  };
  el('publish-open').onclick = () => openEditor(state.view === 'people' ? 'profile' : state.view === 'opportunities' ? 'post' : 'factory');
  el('profile-open').onclick = () => {
    el('account-menu').open = false;
    openEditor('profile');
  };
  el('reset').onclick = () => {
    el('account-menu').open = false;
    const editor = el('edit');
    showDialog(editor, ui('重置演示', 'Reset demo'), '<h2>' + ui('恢复示例状态？', 'Restore the sample state?') + '</h2><p>'
      + ui('会清除演示中新增的资料、对话和收藏。', 'This clears profiles, chats, and saved items added during the demo.') + '</p>'
      + '<button id="confirm-reset" class="primary">' + ui('恢复示例状态', 'Restore sample data') + '</button><p id="reset-error" class="form-error" hidden></p>');
    const confirm = el('confirm-reset');
    confirm.onclick = async () => {
      confirm.disabled = true;
      try {
        await api('reset', 'POST', { confirm: true });
        collaboration = { text: '', lanes: [], counterpart: null };
        state.collaboratorCity = '';
        state.talentScope = 'overseas';
        state.outsourcingScope = '';
        state.factoryScope = '';
        el('match-disclosure').open = false;
        el('match-request').value = '';
        await refreshData();
        editor.close();
        state.industry = 'furniture';
        showMapMode('street', true);
        changeView('collaboration');
        streetMap.fitPoints([...mapPoints.values()]);
        toast(ui('已恢复示例状态', 'Sample data restored'));
      } catch (failure) {
        el('reset-error').textContent = failure.message;
        el('reset-error').hidden = false;
      } finally {
        confirm.disabled = false;
      }
    };
  };
  el('media').addEventListener('close', () => {
    el('media').querySelector('video')?.pause();
    el('media').replaceChildren();
  });
  if (rehearsalPath && !location.hash) {
    startBuyerDemo({ ui, showDialog, outsourcing: rehearsalPath.endsWith('/outsourcing') });
  }
}

async function refreshData({ verifiedCountry } = {}) {
  data = await api('bootstrap');
  const country = data.geography.countries.find(item => item.id === verifiedCountry);
  if (country) {
    showMapMode('globe');
    state.provinceId = state.cityId = '';
    state.worldCenter = country;
    state.searchOrigin = state.searchBounds = null;
  }
  render();
}

init();
