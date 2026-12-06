import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { Server } from 'socket.io';
import { parseVisitDate, validVisitTime } from './visit-planner.js';
import { visitMessage } from './public/visit-message.js';

const cookieName = 'factory_chat';
const tokenPattern = /^[a-zA-Z0-9_-]{43}$/;
const idPattern = /^[a-z0-9-]{1,64}$/;
const sevenDays = 7 * 24 * 60 * 60 * 1000;
const visitStatuses = ['pending', 'confirmed', 'reschedule'];

export function initialChat() {
  return { ownerId: null, users: {}, sessions: {}, threads: {}, invitations: {} };
}

const token = () => randomBytes(32).toString('base64url');
const digest = value => createHash('sha256').update(value).digest('hex');
const userRoom = id => 'chat-user:' + id;

/* 托管链接走反向代理：Host 会被改写成内网地址，Origin 还是公网域名，比 host 一定比不过，
   POST 全被判「请求来源无效」。Sec-Fetch-Site 是浏览器自己写的、页面改不了，优先信它。 */
function sameOrigin(request) {
  const site = request.headers['sec-fetch-site'];
  if (site) return site !== 'cross-site';
  const origin = request.headers.origin;
  if (!origin) return true;
  try {
    const host = new URL(origin).host;
    return host === request.headers.host || host === request.headers['x-forwarded-host'];
  } catch {
    return false;
  }
}

export function createChat(server, { read, save, isLocalDemoRequest, rehearsalPath, now, findFactory, findPerson, findVisit, body, json, required, ApiError }) {
  function session(request, data) {
    const cookie = (request.headers.cookie || '').split(';').map(value => value.trim())
      .find(value => value.startsWith(cookieName + '='))?.slice(cookieName.length + 1);
    return tokenPattern.test(cookie || '') ? data.users[data.sessions[digest(cookie)]] : undefined;
  }

  function chatUser(data, cookieUser, demoWorkspace, demoOrganizer) {
    if (demoWorkspace && (demoOrganizer || !cookieUser)) return data.users[data.ownerId];
    return cookieUser;
  }

  const io = new Server(server, {
    path: rehearsalPath + '/socket.io',
    allowRequest: (request, done) => done(null, sameOrigin(request))
  });
  server.once('close', () => io.engine.close());
  io.use((socket, next) => {
    const data = read();
    const user = chatUser(data, session(socket.request, data),
      isLocalDemoRequest(socket.request), socket.handshake.auth.demoOrganizer === true);
    if (!user) return next(new Error('Sign in to chat'));
    socket.data.userId = user.id;
    return next();
  });
  io.on('connection', socket => socket.join(userRoom(socket.data.userId)));

  function registerSession(data, user) {
    const key = token();
    data.sessions[digest(key)] = user.id;
    return key;
  }

  function setSessionCookie(response, key) {
    response.setHeader('Set-Cookie', cookieName + '=' + key + '; HttpOnly; SameSite=Strict; Path='
      + rehearsalPath + '/; Max-Age=' + (rehearsalPath ? '3600' : '31536000')
      + (response.socket.encrypted ? '; Secure' : ''));
  }

  /* 会话的「对面是谁」原来只有 factoryId 一个字段，于是只能跟厂家单聊。
     探访、采购、人才名片上的人都该能私聊，所以把它抽成一个 subject：
     { kind: 'factory' | 'person', id, name, en }。
     旧数据（已存盘的 thread）没有 subject，这里按 factoryId 现算，不用迁移。 */
  function subjectOf(thread) {
    if (thread.subject) return thread.subject;
    if (!thread.factoryId) return null;
    return {
      kind: 'factory', id: thread.factoryId, name: thread.factoryName,
      en: { name: thread.en?.factoryName }
    };
  }

  function summary(thread) {
    const latest = thread.messages.at(-1);
    return {
      id: thread.id, type: thread.type, subject: subjectOf(thread),
      factoryId: thread.factoryId, factoryName: thread.factoryName,
      en: thread.en, visit: thread.visit && { date: thread.visit.date, status: thread.visit.status },
      latest: latest?.text, updatedAt: thread.updatedAt
    };
  }

  function details(thread, data, user) {
    return {
      ...summary(thread), visit: thread.visit, role: thread.members[user.id], messages: thread.messages,
      members: Object.entries(thread.members).map(([id, role]) => ({ id, name: data.users[id].name, role }))
    };
  }

  function update(data, thread) {
    thread.updatedAt = now().toISOString();
    save(data);
    io.to(Object.keys(thread.members).map(userRoom)).emit('chat:changed', thread.id);
  }

  function hasOrganizerSession(request, data = read()) {
    return Boolean(data.ownerId && session(request, data)?.id === data.ownerId);
  }

  function canUseOrganizerTools(request) {
    const data = read();
    return !data.ownerId || hasOrganizerSession(request, data);
  }

  function checkOwner(data, user) {
    if (user.id !== data.ownerId) throw new ApiError(403, '请使用发起人身份');
  }

  async function handle(request, response, pathname, searchParams) {
    if (!sameOrigin(request)) throw new ApiError(403, '请求来源无效');
    const method = request.method;
    const input = method === 'POST' || method === 'PUT' ? await body(request) : {};
    const data = method === 'GET' ? read() : structuredClone(read());
    const cookieUser = session(request, data);
    const demoWorkspace = isLocalDemoRequest(request);
    const entry = searchParams.get('entry');
    const joining = pathname === '/api/chat/join' || (method === 'GET' && pathname === '/api/chat' && entry === 'invite');
    const user = joining ? cookieUser : chatUser(data, cookieUser, demoWorkspace, entry === 'organizer');
    if (method === 'GET' && pathname === '/api/chat') {
      const threads = user ? Object.values(data.threads).filter(thread => thread.members[user.id])
        .sort((first, second) => second.updatedAt.localeCompare(first.updatedAt)).map(summary) : [];
      return json(response, 200, {
        user: user || null, canInitialize: !data.ownerId, threads, demoWorkspace,
        canSwitchRole: Boolean(demoWorkspace && cookieUser && cookieUser.id !== data.ownerId)
      });
    }
    if (method === 'POST' && pathname === '/api/chat/owner') {
      if (data.ownerId) {
        if (demoWorkspace) return json(response, 200, data.users[data.ownerId]);
        throw new ApiError(409, '消息中心已开启，请使用原发起人浏览器');
      }
      const owner = { id: randomUUID(), name: required(input.name, 40, '发起人昵称') };
      data.users[owner.id] = owner;
      data.ownerId = owner.id;
      const key = registerSession(data, owner);
      save(data);
      setSessionCookie(response, key);
      return json(response, 201, owner);
    }
    if (method === 'POST' && pathname === '/api/chat/join') {
      const key = typeof input.token === 'string' && tokenPattern.test(input.token) && digest(input.token);
      const invite = key && data.invitations[key];
      if (!invite || Date.parse(invite.expiresAt) <= now().getTime()) throw new ApiError(404, '邀请已使用或失效');
      const thread = data.threads[invite.threadId];
      if (user && thread.members[user.id]) throw new ApiError(409, '此浏览器已加入该会话，请让受邀人使用自己的浏览器');
      /* 单聊只留一个对面。原来只查 'factory'，跟人才私聊（'contact'）会漏过去，
         结果一条单聊里挤进两个人。这里改成「除发起人外还有谁都算满」。 */
      if (thread.type === 'direct' && Object.values(thread.members).some(role => role !== 'owner')) {
        throw new ApiError(409, '这条私聊已有对方');
      }
      const member = user || { id: randomUUID(), name: required(input.name, 40, '显示名称') };
      data.users[member.id] = member;
      thread.members[member.id] = invite.role;
      delete data.invitations[key];
      const sessionKey = !user && registerSession(data, member);
      update(data, thread);
      if (sessionKey) setSessionCookie(response, sessionKey);
      return json(response, 200, { threadId: thread.id });
    }
    if (!user) throw new ApiError(401, '请开启消息中心或通过邀请加入');
    if (method === 'POST' && pathname === '/api/chat/threads') {
      checkOwner(data, user);
      const { factoryId, planId, personId } = input;
      const validId = value => typeof value === 'string' && idPattern.test(value);
      if (personId !== undefined) {
        if (!validId(personId) || planId !== undefined) throw new ApiError(400, '联系人编号无效');
        const existing = Object.values(data.threads).find(thread => {
          const subject = subjectOf(thread);
          return subject?.kind === 'person' && subject.id === personId;
        });
        if (existing) return json(response, 200, { threadId: existing.id });
        const person = findPerson(personId);
        if (!person) throw new ApiError(404, '未找到联系人');
        const thread = {
          id: randomUUID(), type: 'direct',
          subject: { kind: 'person', id: person.id, name: person.name, en: { name: person.en?.name } },
          members: { [user.id]: 'owner' }, messages: []
        };
        data.threads[thread.id] = thread;
        update(data, thread);
        return json(response, 201, { threadId: thread.id });
      }
      if (!validId(factoryId) || (planId !== undefined && !validId(planId))) {
        throw new ApiError(400, '厂商或行程编号无效');
      }
      const existing = Object.values(data.threads).find(thread => thread.factoryId === factoryId && thread.planId === planId);
      if (existing) return json(response, 200, { threadId: existing.id });
      const factory = findFactory(factoryId);
      const appointment = planId && findVisit(planId, factoryId);
      if (planId && !appointment) throw new ApiError(404, '该行程没有此厂商的预约');
      const visit = appointment ? {
        date: appointment.stop.date, time: appointment.stop.time, address: factory.address || '',
        requirement: appointment.plan.requirement, topic: appointment.plan.topic,
        status: 'pending', revision: 0
      } : null;
      const thread = {
        id: randomUUID(), type: visit ? 'group' : 'direct', factoryId, factoryName: factory.name,
        subject: { kind: 'factory', id: factoryId, name: factory.name, en: { name: factory.en?.name } },
        en: { factoryName: factory.en?.name }, planId, visit,
        members: { [user.id]: 'owner' }, messages: []
      };
      if (rehearsalPath && appointment) {
        const supplier = { id: randomUUID(), name: factory.name };
        data.users[supplier.id] = supplier;
        thread.members[supplier.id] = 'factory';
        thread.simulatedSupplierId = supplier.id;
        thread.messages.push({
          id: randomUUID(), from: user.id, text: visitMessage(appointment.stop, appointment.plan).text,
          at: appointment.plan.submittedAt
        });
      }
      data.threads[thread.id] = thread;
      update(data, thread);
      return json(response, 201, { threadId: thread.id });
    }

    const route = /^\/api\/chat\/threads\/([a-f0-9-]{36})(?:\/(messages|invite|visit))?$/.exec(pathname);
    const thread = route && data.threads[route[1]];
    if (!thread?.members[user.id]) throw new ApiError(404, '未找到会话');
    const action = route[2];
    if (method === 'GET' && !action) return json(response, 200, details(thread, data, user));
    if (method === 'POST' && action === 'messages') {
      const nonce = typeof input.nonce === 'string' && /^[a-f0-9-]{36}$/.test(input.nonce) ? input.nonce : null;
      if (!nonce) throw new ApiError(400, '消息编号无效');
      const prior = thread.messages.find(message => message.from === user.id && message.id === nonce);
      if (prior) return json(response, 200, prior);
      const message = { id: nonce, from: user.id, text: required(input.text, 2000, '消息'), at: now().toISOString() };
      thread.messages.push(message);
      if (thread.simulatedSupplierId && user.id === data.ownerId && thread.visit.status === 'pending') {
        const firstReply = !thread.messages.some(item => item.from === thread.simulatedSupplierId);
        const acceptsSlot = !firstReply && /^(?:That time works\b|Yes\b|Confirmed\b|时间可以|确认到访)/i.test(message.text);
        const slot = thread.visit.date + ' ' + thread.visit.time + ' (UTC+8)';
        const text = acceptsSlot
          ? 'Visit confirmed for ' + slot + '. Please check in at the showroom reception.'
          : 'Thanks, Samira. We have your visit plan and will prepare the requested samples. Is ' + slot + ' still suitable?';
        thread.messages.push({ id: randomUUID(), from: thread.simulatedSupplierId, text, at: message.at });
        if (acceptsSlot) thread.visit = { ...thread.visit, status: 'confirmed', revision: thread.visit.revision + 1 };
      }
      update(data, thread);
      return json(response, 201, message);
    }
    if (method === 'POST' && action === 'invite') {
      checkOwner(data, user);
      /* 邀请身份跟着会话对象走：厂家会话请「厂商联系人」，人才会话请「对方」。
         跨类型邀请会让成员名单读起来自相矛盾（人才被标成厂商联系人）。 */
      const kind = subjectOf(thread)?.kind || 'factory';
      const roles = kind === 'person' ? ['contact'] : thread.type === 'group' ? ['factory', 'teammate'] : ['factory'];
      if (!roles.includes(input.role)) throw new ApiError(400, '请选择有效的邀请身份');
      if (thread.type === 'direct' && Object.values(thread.members).some(role => role !== 'owner')) {
        throw new ApiError(409, '这条私聊已有对方');
      }
      const code = token();
      const expiresAt = new Date(now().getTime() + sevenDays).toISOString();
      data.invitations = Object.fromEntries(Object.entries(data.invitations)
        .filter(([, invitation]) => Date.parse(invitation.expiresAt) > now().getTime()));
      data.invitations[digest(code)] = { threadId: thread.id, role: input.role, expiresAt };
      save(data);
      return json(response, 201, { code, expiresAt });
    }
    if (method === 'PUT' && action === 'visit' && thread.visit) {
      if (!['owner', 'factory'].includes(thread.members[user.id])) throw new ApiError(403, '请由发起人或厂家调整预约');
      if (input.revision !== thread.visit.revision) throw new ApiError(409, '预约已更新，请重新核对');
      if (!visitStatuses.includes(input.status) || parseVisitDate(input.date) === null || !validVisitTime(input.time)) {
        throw new ApiError(400, '请填写有效的预约状态和时间');
      }
      const address = input.address === '' ? '' : required(input.address, 200, '到访地址');
      thread.visit = {
        ...thread.visit, address, date: input.date, time: input.time, status: input.status,
        revision: thread.visit.revision + 1
      };
      update(data, thread);
      return json(response, 200, thread.visit);
    }
    throw new ApiError(404, '未找到接口');
  }

  return { canUseOrganizerTools, hasOrganizerSession, handle, disconnect: () => io.disconnectSockets(true) };
}
