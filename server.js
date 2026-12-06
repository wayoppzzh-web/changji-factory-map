import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  categories, categoriesByIndustry, cities, cookingDemoBrief, cookingDemoFactory, countries, districts, factories, factoryLocation, geography,
  industries, initialProfile, opportunities, opportunityTypes, outsourcingFocuses, people, rehearsalFactories, seedMembers
} from './demo-data.js';
import { planVisits, reviseVisitStops } from './visit-planner.js';
import { createVisitMailer, visitRecipient } from './visit-delivery.js';
import { visitMessage } from './public/visit-message.js';
import { createChat, initialChat } from './chat.js';
import { parseInquiry, procurementNotes, procurementProducts, matchProcurement } from './procurement.js';
import { createOutsourcingRehearsal } from './outsourcing-demo.js';

const project = dirname(fileURLToPath(import.meta.url));
const publicDir = resolve(project, 'public');
const maximumResumeBytes = 2 * 1024 * 1024;
const maximumResumeBase64 = Math.ceil(maximumResumeBytes / 3) * 4;
const maximumConversationMessages = 200;
const outsourcingFocusIds = outsourcingFocuses.map(({ id }) => id);
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.mp4': 'video/mp4'
};

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function initialState() {
  return { favorites: [], conversations: {}, profile: initialProfile, posts: [], factories: [], visitPlans: {}, chat: initialChat(), procurements: {} };
}

function loadState(file) {
  let raw;
  try {
    raw = readFileSync(file, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return initialState();
    throw error;
  }
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('状态文件不是对象');
    return parsed;
  } catch (error) {
    const backup = file + '.broken-' + Date.now();
    try {
      renameSync(file, backup);
      console.warn('状态文件无法解析，已备份到 ' + backup + '，本次以初始演示数据启动：' + error.message);
    } catch {
      console.warn('状态文件无法解析，本次以初始演示数据启动：' + error.message);
    }
    return initialState();
  }
}

function saveState(file, state) {
  if (file === null) return;
  mkdirSync(dirname(file), { recursive: true });
  const temporary = file + '.tmp';
  writeFileSync(temporary, JSON.stringify(state, null, 2), { mode: 0o600 });
  renameSync(temporary, file);
}

function json(response, status, data) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(data));
}

async function body(request, limit = 16384) {
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers['content-type'] || '')) {
    throw new ApiError(415, '请使用 JSON');
  }
  const chunks = [];
  let length = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    length += chunk.length;
    if (length > limit) {
      request.resume();
      throw new ApiError(413, '输入太长');
    }
    chunks.push(chunk);
  }
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  } catch {
  }
  throw new ApiError(400, 'JSON 格式有误');
}

function required(value, max, name) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max) {
    throw new ApiError(400, name + '需填写，最多 ' + max + ' 字');
  }
  return value.trim();
}

function selection(value, options, name) {
  if (!options.includes(value)) throw new ApiError(400, '请选择有效的' + name);
  return value;
}

function safeLink(value) {
  if (!value) return '';
  try {
    const link = new URL(required(value, 500, '链接'));
    if (link.protocol === 'https:' && !link.username && !link.password) return link.href;
  } catch {
  }
  throw new ApiError(400, '请输入有效的 HTTPS 链接');
}

function findCity(cityId) {
  const city = cities.find(city => city.id === cityId);
  if (!city) throw new ApiError(400, '请选择有效的城市');
  return city;
}

function addressFrom(value) {
  if (value === '' || value === undefined) return '';
  return required(value, 180, '地址');
}

function coordinates(input, fallback) {
  const { lat, lon } = input;
  if (lat === undefined && lon === undefined) return { lat: fallback.lat, lon: fallback.lon };
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    throw new ApiError(400, '请提供有效的经纬度');
  }
  return { lat, lon };
}

function resumeFrom(value) {
  if (value === null) return undefined;
  if (typeof value?.data !== 'string') throw new ApiError(400, '请上传 PDF 简历');
  const name = required(value.name, 120, '简历文件名').toWellFormed();
  if (!/\.pdf$/i.test(name) || /[/\\\x00-\x1f\x7f]/.test(name)) {
    throw new ApiError(400, '请上传 PDF 简历');
  }
  if (value.data.length > maximumResumeBase64) throw new ApiError(413, '简历不能超过 2 MB');
  const bytes = Buffer.from(value.data, 'base64');
  if (bytes.length > maximumResumeBytes) throw new ApiError(413, '简历不能超过 2 MB');
  if (bytes.toString('base64') !== value.data || bytes.subarray(0, 5).toString('ascii') !== '%PDF-') {
    throw new ApiError(400, '请上传 PDF 简历');
  }
  return { name, data: value.data };
}

function profileForClient(profile) {
  const { resume, ...fields } = profile;
  const city = findCity(fields.cityId ?? 'foshan');
  const location = factoryLocation(city.id, fields.district, '商用家具');
  return {
    ...fields, cityId: city.id, provinceId: city.provinceId,
    ...coordinates(fields, location),
    published: fields.published === true, address: fields.address || '',
    resumeName: resume?.name || '',
    resumeUrl: fields.published && resume ? '/api/profile/resume' : ''
  };
}

function publicPeople(profile) {
  if (profile.published !== true) return people;
  const {
    name, role, bio, portfolio, address, district, cityId, provinceId, lat, lon, en, resumeName, resumeUrl
  } = profileForClient(profile);
  return [...people, {
    id: 'local-member', name, role, bio, portfolio, address, district, cityId, provinceId, lat, lon, en, resumeName, resumeUrl
  }];
}

function serveResume(request, response, profile) {
  if (profile.published !== true || !profile.resume) throw new ApiError(404, '没有公开简历');
  const bytes = Buffer.from(profile.resume.data, 'base64');
  const fileName = encodeURIComponent(profile.resume.name).replace(/['()*]/g, char =>
    '%' + char.charCodeAt(0).toString(16)
  );
  response.writeHead(200, {
    'Content-Type': 'application/pdf',
    'Content-Length': bytes.length,
    'Content-Disposition': "attachment; filename=\"resume.pdf\"; filename*=UTF-8''" + fileName,
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store'
  });
  response.end(request.method === 'HEAD' ? undefined : bytes);
}

function findFactory(state, id) {
  const result = [...factories, ...state.factories].find(factory => factory.id === id);
  if (!result) throw new ApiError(404, '未找到厂家');
  return withFactoryLocation(result);
}

function withFactoryLocation(factory) {
  if (factory.cityId) return factory;
  const location = factoryLocation('foshan', factory.district, factory.category);
  return { ...factory, ...location, en: { ...location.en, ...factory.en } };
}

function withOpportunityLocation(post, listings) {
  if (post.countryId) {
    return { ...post, overview: post.detail, en: { ...post.en, overview: post.en?.detail } };
  }
  const factory = listings.find(factory => factory.id === post.factoryId);
  const { industry, cityId, provinceId, lat, lon, en } =
    factory || factoryLocation('foshan', post.district, '商用家具');
  return {
    ...post, overview: post.detail, industry, cityId, provinceId, lat, lon,
    ...(factory?.countryId ? { countryId: factory.countryId, address: factory.address } : {}),
    ...(post.ownerType === '厂家' ? { focus: post.focus || 'upgrade', deliverable: post.deliverable || '' } : {}),
    en: { district: en.district, ...(factory?.countryId ? { address: en.address } : {}), overview: post.en?.detail, ...post.en }
  };
}

function membersFor(profile) {
  const country = countries.find(country => country.id === profile.verification?.country);
  if (!country) return seedMembers;
  return [...seedMembers, {
    id: 'local-member', name: profile.name, role: profile.role, country: country.id,
    lat: country.lat, lon: country.lon, verified: true, simulated: true,
    en: { name: profile.en?.name, role: profile.en?.role }
  }];
}

function conversationTarget(state, id) {
  const opportunity = [...state.posts, ...opportunities].find(post => post.id === id && post.profile);
  return opportunity || findFactory(state, id);
}

function quoteFor(target, quoteId) {
  if (!quoteId) return null;
  if (quoteId === 'product' && target.product) {
    return { label: target.product, image: target.image, en: { label: target.en?.product } };
  }
  if (quoteId === 'summary') {
    const english = target.profile?.en?.bio || target.en?.summary;
    return { label: target.profile?.bio || target.summary, en: { label: english } };
  }
  throw new ApiError(400, '引用内容无效');
}

function makeExchange(target, input) {
  const original = required(input.text, 600, '消息');
  const quote = quoteFor(target, input.quoteId);
  if (target.profile) {
    const translation = original === 'Can we discuss your project requirements?' ? '样例译文：我们能聊聊你的项目需求吗？' : '';
    const chinese = '已收到这条模拟咨询。对方的公开需求：' + target.detail;
    const english = 'This simulated inquiry has been received. Published request: ' + (target.en?.detail || target.detail);
    return [
      { role: 'user', text: original, translation, quote },
      { role: 'assistant', text: chinese, translation: english, en: { text: english, translation: chinese } }
    ];
  }
  const factory = target;
  const question = /MOQ|minimum|fabric|leather|custom|order|chairs|起订|皮料|面料|定制|首单/i.test(original);
  const translations = new Map([
    ['Can I choose a different leather and order 50 chairs for the first batch?', '样例译文：能换皮料吗？首单可以订 50 把吗？'],
    ['能换皮料吗？首单可以订 50 把吗？', 'Sample translation: Can I choose a different leather and order 50 chairs for the first batch?'],
    ['What is your minimum order and can you customize the enclosure?', '样例译文：最低起订量是多少？可以定制外壳吗？'],
    ['最低起订量是多少？可以定制外壳吗？', 'Sample translation: What is your minimum order and can you customize the enclosure?']
  ]);
  const translation = translations.get(original) || '';
  const zh = question
    ? '这款产品起订 ' + factory.moq + ' 件，预计交期 ' + factory.leadTime + '。' + (factory.custom ? '可沟通定制。' : '目前按现有款式供货。')
    : '可以先了解主营产品「' + factory.product + '」。具体合作细节请由厂家确认。';
  const en = question
    ? 'Minimum order: ' + factory.moq + ' units. Typical lead time: ' + (factory.en?.leadTime || factory.leadTime.replace(' 天', ' days')) + '.' + (factory.custom ? ' Custom options can be discussed.' : ' Standard designs only.')
    : 'The factory can confirm specific requests. Please ask about pricing, samples, or visits.';
  return [
    { role: 'user', text: original, translation, quote },
    { role: 'assistant', text: zh, translation: en, en: { text: en, translation: zh } }
  ];
}

function serveStatic(request, response, pathname) {
  const relative = pathname === '/' ? 'index.html' : pathname.slice(1);
  const path = resolve(publicDir, relative);
  const type = mime[extname(path)];
  if (!type || !path.startsWith(publicDir + sep)) throw new ApiError(404, '未找到页面');
  let info;
  try {
    info = statSync(path);
    if (info.isDirectory()) throw Object.assign(new Error('目录'), { code: 'EISDIR' });
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'EISDIR') throw new ApiError(404, '未找到页面');
    throw error;
  }
  const etag = 'W/"' + info.size.toString(16) + '-' + Math.floor(info.mtimeMs).toString(16) + '"';
  const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.range || '');
  if (!range && request.headers['if-none-match'] === etag) {
    response.writeHead(304, { ETag: etag, 'Cache-Control': 'no-cache' });
    return response.end();
  }
  let data;
  try {
    data = readFileSync(path);
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'EISDIR') throw new ApiError(404, '未找到页面');
    throw error;
  }
  const headers = {
    'Content-Type': type, 'X-Content-Type-Options': 'nosniff', ETag: etag, 'Cache-Control': 'no-cache'
  };
  if (extname(path) === '.mp4' && range) {
    const start = Number(range[1]);
    const end = Math.min(range[2] ? Number(range[2]) : data.length - 1, data.length - 1);
    if (end < start || start >= data.length) {
      response.writeHead(416, { 'Content-Range': 'bytes */' + data.length });
      return response.end();
    }
    headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + data.length;
    headers['Accept-Ranges'] = 'bytes';
    headers['Content-Length'] = end - start + 1;
    response.writeHead(206, headers);
    return response.end(data.subarray(start, end + 1));
  }
  headers['Content-Length'] = data.length;
  response.writeHead(200, headers);
  return response.end(request.method === 'HEAD' ? undefined : data);
}

const rehearsalRoute = /^(\/rehearsal\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}(?:\/outsourcing)?)(?=\/)/;

function rehearsalRouter(app, isLocalDemoRequest, now, publicDemo) {
  const runs = new Map();
  const expired = (run, time) => time - run.touchedAt >= 60 * 60 * 1000;
  function clearRun(path) {
    runs.get(path).app.emit('close');
    runs.delete(path);
  }
  function findRun(path, create = false) {
    const time = now().getTime();
    let run = runs.get(path);
    if (run && expired(run, time)) {
      clearRun(path);
      run = undefined;
    }
    if (!run && create) {
      for (const [key, existing] of runs) if (expired(existing, time)) clearRun(key);
      if (runs.size >= 16) {
        const oldest = [...runs.entries()].reduce((first, second) => first[1].touchedAt <= second[1].touchedAt ? first : second);
        clearRun(oldest[0]);
      }
      run = { app: createApp({ stateFile: null, now, localDemoWorkspace: true, publicDemo, visitMailer: null, rehearsalPath: path }) };
      runs.set(path, run);
    }
    if (run) run.touchedAt = time;
    return run?.app;
  }
  const router = createServer((request, response) => {
    const pathname = request.url.split('?', 1)[0];
    const path = rehearsalRoute.exec(pathname)?.[1];
    if (!path) return app.emit('request', request, response);
    if (!isLocalDemoRequest(request)) return json(response, 403, { error: '演示仅支持本机访问' });
    const run = findRun(path, request.method === 'GET' && pathname === path + '/');
    if (!run) return json(response, 404, { error: '演示已结束，请重新开始' });
    return run.emit('request', request, response);
  });
  router.on('upgrade', (request, socket, head) => {
    const path = rehearsalRoute.exec(request.url)?.[1];
    if (!path) return app.emit('upgrade', request, socket, head);
    const run = isLocalDemoRequest(request) && findRun(path);
    if (run && request.url.startsWith(path + '/socket.io/')) return run.emit('upgrade', request, socket, head);
    socket.destroy();
  });
  router.once('close', () => {
    for (const path of runs.keys()) clearRun(path);
    app.emit('close');
  });
  return router;
}

export function createApp({
  stateFile = resolve(project, '.local', 'state.json'), now = () => new Date(),
  localDemoWorkspace = false,
  /* 托管到公网给评委直接点开时用。演示工作区原来只认 127.0.0.1，
     反代之后 remoteAddress 是内网地址，消息中心、采购清单、看演示全被判成「非本机」，
     链接打开就是一句「演示仅支持本机访问」。publicDemo 打开后只保留同源校验。 */
  publicDemo = false,
  rehearsalPath = '',
  visitMailer = createVisitMailer({
    apiKey: process.env.RESEND_API_KEY, from: process.env.VISIT_EMAIL_FROM, replyTo: process.env.VISIT_EMAIL_REPLY_TO
  })
} = {}) {
  const state = { ...initialState(), ...(stateFile === null ? {} : loadState(stateFile)) };
  const outsourcingRehearsal = rehearsalPath.endsWith('/outsourcing') ? createOutsourcingRehearsal(now) : null;
  if (rehearsalPath) {
    const owner = { id: randomUUID(), name: outsourcingRehearsal ? 'Lucía Martín' : 'Samira Khan' };
    state.chat.ownerId = owner.id;
    state.chat.users[owner.id] = owner;
    state.profile = { ...state.profile, name: owner.name };
    state.factories = outsourcingRehearsal ? [cookingDemoFactory] : [...rehearsalFactories];
    if (outsourcingRehearsal) state.posts.push(cookingDemoBrief);
  }
  state.visitPlans ??= {};
  const save = () => saveState(stateFile, state);
  const allFactories = () => [...factories, ...state.factories.map(withFactoryLocation)];
  const drafts = new Map();
  const sending = new Map();

  /* 反代后面 socket.encrypted 永远是 false，origin 却是 https，Host 还可能被改写成内网地址，
     比 host 一定比不过。Sec-Fetch-Site 由浏览器自己写、页面脚本改不了，反代也不动它，
     拿它判同源最稳；没有这个头（curl、测试、老浏览器）时退回原来的 host 比对。 */
  const originHost = origin => { try { return new URL(origin).host; } catch { return ''; } };
  const crossSite = request => {
    const site = request.headers['sec-fetch-site'];
    if (site) return site === 'cross-site';
    const origin = request.headers.origin;
    return Boolean(origin && originHost(origin) !== request.headers.host
      && originHost(origin) !== request.headers['x-forwarded-host']);
  };
  const isLocalDemoRequest = request => localDemoWorkspace && (publicDemo
    ? !crossSite(request)
    : (request.socket.remoteAddress === '127.0.0.1'
      && /^(?:127\.0\.0\.1|localhost)(?::\d+)?$/i.test(request.headers.host || '')
      && !crossSite(request)));

  function saveVisitPlan(plan, conversations = state.conversations) {
    const visitPlans = { ...state.visitPlans, [plan.id]: plan };
    saveState(stateFile, { ...state, visitPlans, conversations });
    Object.assign(state, { visitPlans, conversations });
  }

  function reflectVisitStatus(plan) {
    const canRetry = Boolean(visitMailer && !sending.has(plan.id)
      && now().getTime() - Date.parse(plan.submittedAt) < 23 * 60 * 60 * 1000
      && ['pending', 'unknown', 'failed'].includes(plan.emailStatus));
    const stops = plan.stops.map(stop => ({
      ...stop,
      status: !plan.submittedAt ? null : stop.channel === 'email'
        ? (plan.emailStatus === 'pending' && !sending.has(plan.id) ? 'unknown' : plan.emailStatus)
        : stop.channel === 'demo' ? 'simulated' : 'unavailable'
    }));
    return { ...plan, canRetry, stops };
  }

  async function submitVisitPlan(id, input, canSendEmail) {
    const saved = state.visitPlans[id];
    if (!canSendEmail) {
      const plan = saved || drafts.get(id);
      const stops = saved || !Array.isArray(input.stops) ? plan?.stops
        : plan?.stops.filter(stop => input.stops.some(choice => choice?.factoryId === stop.factoryId));
      if (stops?.some(stop => stop.channel === 'email')) throw new ApiError(403, '真实邮件预约需由发起人发送');
    }
    if (sending.has(id)) return sending.get(id);
    let plan = saved;
    if (plan) {
      if (!input.retry || !reflectVisitStatus(plan).canRetry) return plan;
    } else {
      const draft = drafts.get(id);
      if (!draft) throw new ApiError(404, '行程已失效，请重新生成');
      const stops = reviseVisitStops(draft, input.stops, now());
      if (!stops) throw new ApiError(400, '请检查预约时间是否重复、已过期或超出日期范围');
      if (!stops.some(stop => stop.channel !== 'unavailable')) throw new ApiError(400, '所选厂家暂无可用预约渠道');
      plan = { ...draft, stops, submittedAt: now().toISOString() };
      if (stops.some(stop => stop.channel === 'email')) plan.emailStatus = 'pending';
      const conversations = { ...state.conversations };
      for (const stop of stops.filter(stop => stop.channel === 'demo')) {
        const { text } = visitMessage(stop, plan);
        const history = conversations[stop.factoryId] || [];
        conversations[stop.factoryId] = [...history, { role: 'user', text, kind: 'visit', batchId: id }];
      }
      saveVisitPlan(plan, conversations);
      drafts.delete(id);
    }
    if (!plan.emailStatus) return plan;
    const job = Promise.resolve().then(async () => {
      const emailStatus = await visitMailer(plan);
      const result = { ...plan, emailStatus };
      saveVisitPlan(result);
      return result;
    });
    sending.set(id, job);
    try {
      return await job;
    } finally {
      sending.delete(id);
    }
  }

  const server = createServer(async (request, response) => {
    try {
      const url = new URL(request.url, 'http://127.0.0.1');
      const pathname = url.pathname.slice(rehearsalPath.length);
      const { searchParams } = url;
      const method = request.method;

      if (outsourcingRehearsal && pathname === '/api/outsourcing-demo') {
        if (method === 'GET') return json(response, 200, outsourcingRehearsal.read());
        if (method === 'POST') {
          const { action, text, nonce } = await body(request);
          const message = action === 'message' ? required(text, 600, '消息') : undefined;
          if (action === 'message' && (typeof nonce !== 'string' || !/^[a-f0-9-]{36}$/.test(nonce))) {
            throw new ApiError(400, '消息编号无效');
          }
          const result = outsourcingRehearsal.advance({ action, message, nonce });
          if (!result) throw new ApiError(409, '请先完成前一步');
          return json(response, 200, result);
        }
      }

      if (pathname === '/api/chat' || pathname.startsWith('/api/chat/')) return await chat.handle(request, response, pathname, searchParams);
      const demoRequest = isLocalDemoRequest(request);
      if (!demoRequest && /^\/api\/(procurements|visit-plans|conversations|reset)(?:\/|$)/.test(pathname) && !chat.canUseOrganizerTools(request)) {
        throw new ApiError(403, '请使用发起人身份查看或管理工作区');
      }

      if (pathname === '/api/procurements' && method === 'GET') {
        return json(response, 200, Object.values(state.procurements).sort((first, second) => second.updatedAt.localeCompare(first.updatedAt)));
      }
      const procurementAction = /^\/api\/procurements\/(parse|preview|save)$/.exec(pathname);
      if (procurementAction && method === 'POST') {
        const action = procurementAction[1];
        const input = await body(request);
        const source = required(input.source, 4000, '询盘原文');
        if (action === 'parse') {
          const criteria = parseInquiry(source);
          return json(response, 200, { criteria, notes: procurementNotes(criteria, source) });
        }
        const fields = input.criteria || {};
        const optional = (value, max, label) => value === '' || value === undefined ? '' : required(value, max, label);
        const criteria = {
          product: selection(fields.product ?? '', ['', ...procurementProducts.map(product => product.id)], '品类'),
          quantity: fields.quantity ?? null,
          material: optional(fields.material, 60, '材料'),
          deliveryCountry: optional(fields.deliveryCountry, 60, '交付地'),
          deliveryDate: optional(fields.deliveryDate, 60, '交付时间'),
          supplierCity: selection(fields.supplierCity ?? '', ['', ...cities.map(city => city.id), ...geography.overseasCities.map(city => city.id)], '找厂范围'),
          strictMOQ: fields.strictMOQ !== false
        };
        if (criteria.quantity !== null && (!Number.isSafeInteger(criteria.quantity) || criteria.quantity < 1 || criteria.quantity > 1000000)) {
          throw new ApiError(400, '采购数量需为 1 到 1,000,000 的整数');
        }
        const selectedIds = input.selectedIds ?? [];
        if (!Array.isArray(selectedIds) || selectedIds.length > 100 || !selectedIds.every(id => typeof id === 'string')) {
          throw new ApiError(400, '候选厂商无效');
        }
        const includeIntermediaries = input.includeIntermediaries === true;
        const choices = matchProcurement(criteria, allFactories(), people, selectedIds, includeIntermediaries);
        if (action === 'preview') return json(response, 200, { ...choices, notes: procurementNotes(criteria, source) });
        if (!Array.isArray(input.notes) || input.notes.length > 8) throw new ApiError(400, '最多保存 8 条便签');
        const notes = input.notes.map(note => required(note, 300, '便签'));
        const id = input.id === undefined ? randomUUID() : selection(input.id, Object.keys(state.procurements), '采购清单');
        const allowed = new Set(choices.candidates.filter(item => !criteria.strictMOQ || item.moqStatus !== 'above')
          .map(item => item.factory.id));
        const record = {
          id, source, criteria, notes, includeIntermediaries, updatedAt: now().toISOString(),
          selectedIds: [...new Set(selectedIds)].filter(factoryId => allowed.has(factoryId))
        };
        const procurements = { ...state.procurements, [id]: record };
        saveState(stateFile, { ...state, procurements });
        state.procurements = procurements;
        return json(response, 200, record);
      }

      if (method === 'GET' && pathname === '/api/bootstrap') {
        const listings = allFactories();
        return json(response, 200, {
          factories: listings,
          opportunities: [...state.posts, ...opportunities].map(post => withOpportunityLocation(post, listings)),
          categories, categoriesByIndustry, opportunityTypes, outsourcingFocuses, districts, industries, geography,
          favorites: state.favorites, profile: profileForClient(state.profile), demoWorkspace: demoRequest,
          procurementProducts: procurementProducts.map(({ id, zh, en }) => ({ id, name: zh, en: { name: en } })),
          members: membersFor(state.profile), people: publicPeople(state.profile)
        });
      }

      if (method === 'GET' && pathname === '/api/factories') {
        const query = (searchParams.get('q') || '').trim().toLowerCase().split(/\s+/);
        const category = searchParams.get('category');
        const industry = searchParams.get('industry');
        const provinceId = searchParams.get('provinceId');
        const countryId = searchParams.get('countryId');
        const cityId = searchParams.get('cityId');
        const list = allFactories().filter(factory => {
          const searchable = [factory.name, factory.product, factory.summary, factory.district, factory.category, factory.label,
            ...Object.values(factory.en || {})].filter(Boolean).join(' ').toLowerCase();
          return (!category || category === factory.category) &&
            (!industry || industry === factory.industry) &&
            (!provinceId || provinceId === factory.provinceId) &&
            (!countryId || countryId === factory.countryId) &&
            (!cityId || cityId === factory.cityId) &&
            query.every(word => searchable.includes(word));
        });
        return json(response, 200, list);
      }

      if (method === 'GET' && pathname === '/api/visit-plans') {
        const plans = Object.values(state.visitPlans).reverse().map(reflectVisitStatus);
        return json(response, 200, plans);
      }

      if (method === 'POST' && pathname === '/api/visit-plans') {
        const input = await body(request);
        const city = findCity(input.cityId);
        const topic = required(input.topic, 100, '产品关键词');
        const requirement = input.requirement === undefined
          || (typeof input.requirement === 'string' && !input.requirement.trim())
          ? '' : required(input.requirement, 400, '探访要求');
        const language = selection(input.language ?? 'zh', ['zh', 'en'], '预约语言');
        const listings = allFactories();
        const procurement = input.procurementId
          ? state.procurements[selection(input.procurementId, Object.keys(state.procurements), '采购清单')] : null;
        const result = planVisits({ ...input, city, topic, requirement, shortlisted: Boolean(procurement) },
          procurement ? listings.filter(factory => procurement.selectedIds.includes(factory.id)) : listings, now());
        if (result.error) {
          throw new ApiError(400, result.error === 'dateRange'
            ? '请选择从今天起、最多 60 天的有效日期范围' : '探访厂家数量需为 1 至 12 家');
        }
        const plan = {
          ...result, id: randomUUID(), sender: state.profile.name, language,
          ...(rehearsalPath && { name: '方案1' }),
          ...(procurement && { purchase: {
            quantity: procurement.criteria.quantity,
            material: procurement.criteria.material,
            deliveryDate: procurement.criteria.deliveryDate
          } }),
          stops: result.stops.map(stop => ({
            ...stop, ...visitRecipient(listings.find(factory => factory.id === stop.factoryId), Boolean(visitMailer))
          }))
        };
        if (plan.stops.length) {
          if (drafts.size >= 50) drafts.delete(drafts.keys().next().value);
          drafts.set(plan.id, plan);
        }
        return json(response, 201, reflectVisitStatus(plan));
      }

      const visitSend = /^\/api\/visit-plans\/([a-f0-9-]{36})\/send$/.exec(pathname);
      if (method === 'POST' && visitSend) {
        const input = await body(request);
        const canSendEmail = demoRequest ? chat.hasOrganizerSession(request) : chat.canUseOrganizerTools(request);
        const plan = await submitVisitPlan(visitSend[1], input, canSendEmail);
        return json(response, 200, reflectVisitStatus(plan));
      }

      if (method === 'POST' && pathname === '/api/factories') {
        const input = await body(request);
        const city = findCity(input.cityId ?? 'foshan');
        const district = city.id === 'foshan'
          ? selection(input.district, Object.keys(districts), '地区')
          : city.name;
        const category = selection(input.category, categories, '行业');
        const location = factoryLocation(city.id, district, category);
        if (input.industry && input.industry !== location.industry) {
          throw new ApiError(400, '所选分类与行业不一致');
        }
        const shopUrl = safeLink(input.shopUrl);
        const factory = {
          id: randomUUID(), name: required(input.name, 44, '厂家名称'), district,
          category,
          product: required(input.product, 60, '主营产品'), summary: required(input.summary, 400, '简介'),
          contact: required(input.contact, 100, '联系方式'), ...location,
          address: addressFrom(input.address), ...coordinates(input, location),
          image: location.industry === 'electronics' ? '/images/hardware.jpg' : '/images/showroom.jpg',
          custom: input.custom === true, visits: input.visits === true,
          moq: Number.isInteger(input.moq) && input.moq > 0 ? input.moq : 30, leadTime: '待联系确认',
          en: { ...location.en, leadTime: 'Confirm with supplier' },
          shops: shopUrl ? [{ name: selection(input.shopName, ['淘宝', '抖音', '亚马逊'], '平台'), url: shopUrl }] : []
        };
        state.factories.push(factory);
        save();
        return json(response, 201, factory);
      }

      if (method === 'POST' && pathname === '/api/opportunities') {
        const input = await body(request);
        const ownerType = selection(input.ownerType, ['厂家', '个人'], '身份');
        const factory = ownerType === '厂家' ? findFactory(state, input.factoryId) : null;
        const { role, bio, portfolio, en } = state.profile;
        const outsourcing = {};
        if (factory) {
          outsourcing.focus = selection(input.focus ?? 'upgrade', outsourcingFocusIds, '外包方向');
          const deliverable = input.deliverable ?? '';
          outsourcing.deliverable = typeof deliverable === 'string' && !deliverable.trim()
            ? '' : required(deliverable, 240, '交付物');
        }
        const post = {
          id: randomUUID(), type: selection(input.type, opportunityTypes, '类型'),
          title: required(input.title, 70, '标题'), detail: required(input.overview ?? input.detail, 600, '项目概览'),
          district: factory?.district || selection(input.district, Object.keys(districts), '地区'),
          ownerType, owner: factory?.name || state.profile.name, factoryId: factory?.id || null,
          profile: factory ? null : { role, bio, portfolio, en: { role: en?.role, bio: en?.bio } },
          ...outsourcing
        };
        state.posts.unshift(post);
        save();
        return json(response, 201, withOpportunityLocation(post, allFactories()));
      }

      if (method === 'PUT' && pathname === '/api/profile') {
        const input = await body(request, maximumResumeBase64 + 16384);
        const previous = state.profile;
        const city = findCity(input.cityId ?? previous.cityId ?? 'foshan');
        const district = city.id === 'foshan'
          ? selection(input.district ?? previous.district, Object.keys(districts), '地区')
          : city.name;
        const location = factoryLocation(city.id, district, '商用家具');
        const sameLocation = city.id === (previous.cityId ?? 'foshan') && district === previous.district;
        const profile = {
          name: required(input.name, 44, '昵称'), role: required(input.role, 60, '身份'),
          district, cityId: city.id, provinceId: city.provinceId,
          ...coordinates(input, sameLocation ? { lat: previous.lat ?? location.lat, lon: previous.lon ?? location.lon } : location),
          bio: required(input.bio, 500, '简介'), portfolio: safeLink(input.portfolio),
          address: addressFrom(input.address ?? previous.address),
          published: input.published ?? previous.published ?? false,
          resume: input.resume !== undefined ? resumeFrom(input.resume) : previous.resume
        };
        if (typeof profile.published !== 'boolean') throw new ApiError(400, '公开状态无效');
        const unchangedEnglish = Object.fromEntries(Object.entries(previous.en || {}).filter(([key]) => previous[key] === profile[key]));
        const en = { ...unchangedEnglish, district: location.en.district };
        state.profile = { ...previous, ...profile, en };
        save();
        return json(response, 200, profileForClient(state.profile));
      }

      if ((method === 'GET' || method === 'HEAD') && pathname === '/api/profile/resume') {
        return serveResume(request, response, state.profile);
      }

      if (method === 'POST' && pathname === '/api/profile/verify') {
        const input = await body(request);
        const country = selection(input.country, countries.map(country => country.id), '国家或地区');
        state.profile = { ...state.profile, verification: { country, verified: true, simulated: true } };
        save();
        return json(response, 200, { profile: profileForClient(state.profile), members: membersFor(state.profile) });
      }

      const resource = /^\/api\/(favorites|conversations)\/([a-z0-9-]+)$/.exec(pathname);
      if (resource) {
        const [, collection, id] = resource;
        if (collection === 'favorites' && method === 'PUT') {
          findFactory(state, id);
          const input = await body(request);
          if (typeof input.saved !== 'boolean') throw new ApiError(400, 'saved 需为布尔值');
          state.favorites = state.favorites.filter(saved => saved !== id);
          if (input.saved) state.favorites.push(id);
          save();
          return json(response, 200, { favorites: state.favorites });
        }
        if (collection === 'conversations' && method === 'GET') {
          conversationTarget(state, id);
          return json(response, 200, state.conversations[id] || []);
        }
        if (collection === 'conversations' && method === 'POST') {
          const exchange = makeExchange(conversationTarget(state, id), await body(request));
          const history = [...(state.conversations[id] || []), ...exchange];
          state.conversations[id] = history.slice(-maximumConversationMessages);
          save();
          return json(response, 201, state.conversations[id]);
        }
      }

      if (method === 'POST' && pathname === '/api/media/preview') {
        const input = await body(request);
        findFactory(state, input.factoryId);
        return json(response, 200, { simulated: true, url: '/images/promo.mp4' });
      }

      if (method === 'POST' && pathname === '/api/reset') {
        const input = await body(request);
        if (input.confirm !== true) throw new ApiError(400, '请确认重置演示数据');
        if (sending.size) throw new ApiError(409, '请等待预约发送完成再重置');
        drafts.clear();
        Object.assign(state, initialState());
        save();
        chat.disconnect();
        return json(response, 200, { reset: true });
      }

      if (!pathname.startsWith('/api/') && (method === 'GET' || method === 'HEAD')) {
        return serveStatic(request, response, pathname);
      }
      throw new ApiError(404, '未找到接口');
    } catch (error) {
      if (!(error instanceof ApiError)) console.error(error);
      json(response, error.status || 500, { error: error.status ? error.message : '本地服务暂时无法处理请求' });
    }
  });
  const chat = createChat(server, {
    read: () => state.chat,
    isLocalDemoRequest, rehearsalPath,
    save: data => {
      saveState(stateFile, { ...state, chat: data });
      state.chat = data;
    },
    now, findFactory: id => findFactory(state, id),
    // 人才名片也能私聊：和厂家一样按 id 找，找不到由 chat.js 统一报 404。
    findPerson: id => publicPeople(state.profile).find(person => person.id === id) || null,
    findVisit: (planId, factoryId) => {
      const plan = state.visitPlans[planId];
      const stop = plan?.submittedAt && plan.stops.find(item => item.factoryId === factoryId);
      return stop ? { plan, stop } : null;
    },
    body, json, required, ApiError
  });
  return localDemoWorkspace && !rehearsalPath ? rehearsalRouter(server, isLocalDemoRequest, now, publicDemo) : server;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const port = Number(process.env.PORT || 4176);
  /* 默认绑 0.0.0.0：托管沙箱只注入 PORT，不会给 HOST，绑 127.0.0.1 会让反向代理连不上。
     本机想只给自己访问时用 HOST=127.0.0.1 npm start。 */
  const host = process.env.HOST || '0.0.0.0';
  const shown = host === '0.0.0.0' ? '127.0.0.1' : host;
  /* 默认就是「谁打开都能玩」的演示工作区：本机、局域网、托管链接都一样。
     要一个只有自己能改的私人工作区，启动时设 FACTORY_PRIVATE_WORKSPACE=1。 */
  const demo = process.env.FACTORY_PRIVATE_WORKSPACE !== '1';
  createApp({ localDemoWorkspace: demo, publicDemo: demo })
    .listen(port, host, () => console.log('厂集 · http://' + shown + ':' + port));
}
