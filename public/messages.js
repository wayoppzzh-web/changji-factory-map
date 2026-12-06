import { io } from '/socket.io/socket.io.esm.min.js';
import { useProcurementNotes } from './procurements.js';

export function createMessages({ dialog, api, ui, escape, localize, showDialog, rehearsalPath = '', directory = () => [] }) {
  let socket;
  let active;
  let selected = '';
  let demoOrganizer = false;
  const chatApi = (path, ...options) => api(path + (demoOrganizer ? '?entry=organizer' : ''), ...options);
  const roleLabel = role => ({
    owner: ui('发起人', 'Organizer'), factory: ui('厂商联系人', 'Supplier'),
    contact: ui('对方', 'Counterpart'), teammate: ui('同事', 'Teammate')
  })[role];
  const statusLabel = status => ({
    pending: ui('待确认', 'Awaiting confirmation'), confirmed: ui('已确认', 'Confirmed'),
    reschedule: ui('待改期', 'Reschedule requested')
  })[status];
  /* 会话标题跟着会话对象走，不再假设对面一定是厂家。
     旧数据没有 subject，用 factoryName 兜底。 */
  const conversationTitle = thread => (localize(thread.subject || {}, 'name')
    || localize(thread, 'factoryName') || ui('私聊', 'Direct chat'))
    + (thread.type === 'group' ? ui(' · 探访群', ' · Visit group') : '');
  const clock = date => new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Shanghai'
  }).format(new Date(date));
  const errorMarkup = '<p class="form-error messages-error" role="alert" hidden></p>';
  const query = selector => dialog.querySelector(selector);
  const label = (title, input) => '<label class="form-field"><span>' + title + '</span>' + input + '</label>';

  function report(element, failure) {
    element.hidden = false;
    element.textContent = failure.message;
  }

  function setUpSocket(onChange) {
    socket?.disconnect();
    socket = io({ autoConnect: false, path: rehearsalPath + '/socket.io', auth: { demoOrganizer } });
    const badge = query('.messages-connection');
    socket.on('connect', () => {
      badge.textContent = ui('已连接', 'Connected');
      onChange();
    });
    socket.on('disconnect', () => { badge.textContent = ui('连接已断开', 'Disconnected'); });
    socket.on('connect_error', () => { badge.textContent = ui('连接中断', 'Connection unavailable'); });
    socket.on('chat:changed', onChange);
    socket.connect();
  }

  dialog.addEventListener('close', () => {
    active = null;
    socket?.disconnect();
  });

  /* draft 是「随口一问」带进来的那句话：建好会话就立刻发出去，
     用户不用在消息中心里再粘贴一次。 */
  async function open({ target, invite, name = '', procurement, draft = '' } = {}) {
    const title = ui('消息', 'Messages');
    showDialog(dialog, title, '<div class="messages-loading" role="status">'
      + ui('正在打开消息…', 'Opening messages…') + '</div>');
    const view = Symbol();
    active = view;
    socket?.disconnect();
    try {
      if (invite) demoOrganizer = false;
      let account = await (invite ? api('chat?entry=invite') : chatApi('chat'));
      if (view !== active) return;
      if (!invite && account.demoWorkspace) {
        if (account.canInitialize) {
          await api('chat/owner', 'POST', { name: name.trim().slice(0, 40) || ui('演示发起人', 'Demo organizer') });
          account = await chatApi('chat');
        } else if (target && account.canSwitchRole && !demoOrganizer) {
          demoOrganizer = true;
          account = await chatApi('chat');
        }
        if (view !== active) return;
      }
      if (invite || !account.user) return showEntry(account);
      await showInbox(account);
    } catch (failure) {
      if (view === active) report(query('.messages-loading'), failure);
    }

    function showEntry(account) {
      const available = Boolean(invite || account.canInitialize);
      query('.messages-loading').innerHTML = '<h2>'
        + (invite ? ui('加入邀请会话', 'Join invited chat') : ui('开启消息中心', 'Set up messages')) + '</h2>'
        + (available ? '<form class="dialog-form">'
          + (!account.user ? label(ui('显示名称', 'Display name'), '<input name="name" maxlength="40" required value="'
            + escape(name) + '">') : '<p>' + escape(account.user.name) + '</p>')
          + errorMarkup + '<button class="primary" type="submit">'
          + (invite ? ui('加入会话', 'Join chat') : ui('开启消息', 'Enable messages')) + '</button></form>'
          : '<p>' + ui('请在原发起人浏览器打开消息，或通过收到的邀请链接加入。',
            'Open messages in the organizer’s browser, or join using an invitation link.') + '</p>');
      const form = query('.messages-loading form');
      if (!form) return;
      form.onsubmit = async event => {
        event.preventDefault();
        const button = form.querySelector('button');
        const error = form.querySelector('.messages-error');
        error.hidden = true;
        button.disabled = true;
        try {
          const input = { name: form.elements.name?.value };
          if (invite) {
            const joined = await api('chat/join', 'POST', { ...input, token: invite });
            history.replaceState(history.state, '', location.pathname + location.search);
            selected = joined.threadId;
          } else {
            await api('chat/owner', 'POST', input);
          }
          if (view === active) await showInbox(await chatApi('chat'));
        } catch (failure) {
          if (view === active) report(error, failure);
        } finally {
          button.disabled = false;
        }
      };
      form.querySelector('input')?.focus();
    }

    async function showInbox(account) {
      if (target) selected = (await chatApi('chat/threads', 'POST', target)).threadId;
      if (view !== active) return;
      let pendingDraft = draft;
      query('.dialog-body').innerHTML = '<div class="messages-layout">'
        + '<aside class="messages-sidebar"><div class="messages-sidebar-header"><h2>' + ui('会话', 'Chats')
        + '</h2><button type="button" class="secondary messages-new">' + ui('＋ 新对话', '+ New chat') + '</button>'
        + '<span class="messages-connection" role="status">' + ui('正在连接', 'Connecting') + '</span></div>'
        + '<div class="messages-self"><p>' + escape(account.user.name) + '</p>'
        + (account.canSwitchRole ? '<button type="button" class="secondary messages-role-toggle">'
          + (demoOrganizer ? ui('切回受邀身份', 'Switch to invited role') : ui('切换为发起人', 'Switch to organizer'))
          + '</button>' : '') + '</div><div class="messages-list"></div></aside>'
        + '<section class="messages-panel" aria-label="' + ui('会话内容', 'Conversation') + '">'
        + '<div class="messages-thread-header"></div><div class="messages-pin"></div><div class="messages-tools"></div>'
        + '<div class="messages-timeline" role="log" aria-label="' + ui('聊天记录', 'Chat history') + '"></div>'
        + '<form class="messages-compose" hidden>' + label(ui('消息', 'Message'),
          '<textarea name="text" rows="2" maxlength="2000" required placeholder="'
          + ui('输入消息…', 'Write a message…') + '"></textarea>')
        + '<button class="primary" type="submit">' + ui('发送', 'Send') + '</button><div class="messages-procurement-notes"></div>' + errorMarkup + '</form>'
        + '<div class="messages-picker" hidden></div>'
        + '</section></div>';
      const layout = query('.messages-layout');
      const list = query('.messages-list');
      const header = query('.messages-thread-header');
      const timeline = query('.messages-timeline');
      const pin = query('.messages-pin');
      const tools = query('.messages-tools');
      const compose = query('.messages-compose');
      const picker = query('.messages-picker');
      const newChat = query('.messages-new');
      const roleToggle = query('.messages-role-toggle');
      if (roleToggle) roleToggle.onclick = () => {
        demoOrganizer = !demoOrganizer;
        open({ name });
      };
      let version = 0;
      let displayed = '';
      let pinRevision;
      let messageNonce;

      function renderThread(thread) {
        const switched = displayed !== thread.id;
        if (switched) {
          layout.classList.add('has-thread');
          displayed = thread.id;
          messageNonce = null;
          compose.reset();
          compose.querySelector('.messages-error').hidden = true;
          compose.hidden = false;
          const notes = compose.querySelector('.messages-procurement-notes');
          notes.replaceChildren();
          /* 采购便签只属于「厂家会话」。跟人私聊时 thread.factoryId 和 target.factoryId
             都是 undefined，原来会误判为同一条，把采购清单挂到人才会话里。 */
          const factoryThread = thread.subject?.kind === 'factory' || Boolean(thread.factoryId);
          if (thread.role === 'owner' && factoryThread) useProcurementNotes(notes, compose.elements.text, { api, ui,
            record: target?.factoryId && thread.factoryId === target.factoryId ? procurement : undefined });
          header.innerHTML = '<button type="button" class="secondary messages-back">'
            + ui('返回会话', 'Chats') + '</button><div><h2>' + escape(conversationTitle(thread))
            + '</h2><p class="messages-members"></p></div>';
          header.querySelector('.messages-back').onclick = () => layout.classList.remove('has-thread');
          if (rehearsalPath) tools.replaceChildren();
          else renderInvitation(tools, thread);
        }
        header.querySelector('.messages-members').textContent = thread.members
          .map(member => member.name + ' · ' + roleLabel(member.role)).join(' / ');
        if (switched || pinRevision !== thread.visit?.revision) {
          renderVisit(pin, thread, sync);
          pinRevision = thread.visit?.revision;
        }
        const memberNames = new Map(thread.members.map(member => [member.id, member.name]));
        const atBottom = timeline.scrollHeight - timeline.scrollTop - timeline.clientHeight < 55;
        timeline.innerHTML = thread.messages.length ? thread.messages.map(message =>
          '<article class="messages-bubble' + (message.from === account.user.id ? ' is-mine' : '') + '">'
          + '<div>' + escape(memberNames.get(message.from))
          + (rehearsalPath && message.from !== account.user.id ? ui(' · 模拟回复', ' · Simulated reply') : '')
          + ' <time datetime="' + escape(message.at) + '">'
          + clock(message.at) + '</time></div><p>' + escape(message.text) + '</p></article>').join('')
          : '<p class="messages-empty">' + ui('发条消息开始沟通。', 'Send a message to start the conversation.') + '</p>';
        if (switched || atBottom) timeline.scrollTop = timeline.scrollHeight;
      }

      async function sync() {
        const requestVersion = ++version;
        try {
          const current = await chatApi('chat');
          if (view !== active || requestVersion !== version) return;
          list.innerHTML = current.threads.length ? current.threads.map(thread => '<button type="button" data-thread="'
            + escape(thread.id) + '" aria-pressed="' + (selected === thread.id) + '"><strong>'
            + escape(conversationTitle(thread)) + '</strong><span>'
            + escape(thread.latest || (thread.visit
              ? thread.visit.date + ' · ' + statusLabel(thread.visit.status) : ui('私聊', 'Direct chat')))
            + '</span></button>').join('') : '<p class="messages-empty">'
            + ui('还没有会话。点上面的「＋ 新对话」，或从任意名片的对话气泡开始。',
              'No chats yet. Tap “+ New chat” above, or use the speech bubble on any card.') + '</p>';
          if (selected && current.threads.some(thread => thread.id === selected)) {
            const thread = await chatApi('chat/threads/' + selected);
            if (view === active && requestVersion === version) renderThread(thread);
          } else {
            header.innerHTML = '';
            pin.innerHTML = tools.innerHTML = '';
            timeline.innerHTML = '<p class="messages-empty">'
              + ui('选一个会话，或点左上角「＋ 新对话」找人聊。',
                'Pick a chat, or tap “+ New chat” at the top left to start one.') + '</p>';
            compose.hidden = true;
          }
        } catch (failure) {
          if (view === active && requestVersion === version) report(list, failure);
        }
      }

      list.onclick = event => {
        const button = event.target.closest('[data-thread]');
        if (!button) return;
        closePicker();
        selected = button.dataset.thread;
        layout.classList.add('has-thread');
        if (displayed !== selected) compose.hidden = true;
        sync();
      };

      /* 「＋ 新对话」：原来这个面板只能看已有会话，右栏一句「选择一个会话。」，
         想主动找人在面板里没有任何入口——只能退出去找名片上的小气泡。 */
      function closePicker() {
        if (picker.hidden) return;
        picker.hidden = true;
        layout.classList.remove('has-picker');
      }

      function showPicker() {
        const subjects = directory();
        picker.hidden = false;
        layout.classList.add('has-picker');
        picker.innerHTML = '<div class="messages-picker-head"><div><h2>'
          + ui('开始新对话', 'Start a new chat') + '</h2><p class="messages-hint">'
          + ui('选一个人或一家厂家，直接开聊；也可以从任意名片上的对话气泡进入。',
            'Pick a person or a factory and start chatting. The speech bubble on any card does the same.')
          + '</p></div><button type="button" class="secondary messages-picker-close">'
          + ui('取消', 'Cancel') + '</button></div>'
          + '<label class="messages-picker-search"><input type="search" placeholder="'
          + ui('搜名字、城市或产品', 'Search name, city, or product') + '"></label>'
          + '<div class="messages-picker-list"></div>';
        const search = picker.querySelector('.messages-picker-search input');
        const rows = picker.querySelector('.messages-picker-list');
        const paint = () => {
          const needle = search.value.trim().toLowerCase();
          const hits = subjects.filter(item => !needle
            || [item.name, item.role, item.where].join(' ').toLowerCase().includes(needle));
          rows.innerHTML = hits.length ? hits.map(item => '<button type="button" data-pick-kind="'
            + escape(item.kind) + '" data-pick-id="' + escape(item.id) + '"><span class="messages-picker-avatar" aria-hidden="true">'
            + escape(Array.from(item.name || '').slice(0, 2).join('')) + '</span><span><strong>' + escape(item.name)
            + '</strong><small>' + escape([item.role, item.where].filter(Boolean).join(' · '))
            + '</small></span></button>').join('')
            : '<p class="messages-empty">' + ui('没有匹配的人或厂家。', 'No matching person or factory.') + '</p>';
        };
        picker.querySelector('.messages-picker-close').onclick = closePicker;
        search.oninput = paint;
        rows.onclick = async event => {
          const button = event.target.closest('[data-pick-id]');
          if (!button) return;
          button.disabled = true;
          try {
            const target = button.dataset.pickKind === 'person'
              ? { personId: button.dataset.pickId } : { factoryId: button.dataset.pickId };
            const thread = await chatApi('chat/threads', 'POST', target);
            if (view !== active) return;
            selected = thread.threadId;
            closePicker();
            layout.classList.add('has-thread');
            compose.hidden = false;
            await sync();
            compose.elements.text.focus();
          } catch (failure) {
            button.disabled = false;
            if (view === active) report(rows, failure);
          }
        };
        paint();
        search.focus();
      }
      newChat.onclick = showPicker;
      compose.onsubmit = async event => {
        event.preventDefault();
        const field = compose.elements.text;
        const button = compose.querySelector('button');
        const error = compose.querySelector('.messages-error');
        const threadId = selected;
        const text = field.value.trim();
        if (!text || button.disabled || displayed !== selected) return;
        if (messageNonce?.text !== text) messageNonce = { text, nonce: crypto.randomUUID() };
        button.disabled = true;
        error.hidden = true;
        try {
          await chatApi('chat/threads/' + threadId + '/messages', 'POST', messageNonce);
          if (view !== active || threadId !== selected) return;
          if (field.value.trim() === text) field.value = '';
          messageNonce = null;
          await sync();
        } catch (failure) {
          if (view === active && threadId === selected) report(error, failure);
        } finally {
          button.disabled = false;
        }
      };
      await sync();
      if (view === active && pendingDraft && selected) {
        const text = pendingDraft;
        pendingDraft = '';
        try {
          await chatApi('chat/threads/' + selected + '/messages', 'POST', { text, nonce: crypto.randomUUID() });
          if (view === active) await sync();
        } catch (failure) {
          /* 发送失败就把原话放回输入框，别让用户重打一遍。 */
          if (view === active) {
            compose.hidden = false;
            compose.elements.text.value = text;
            report(compose.querySelector('.messages-error'), failure);
          }
        }
      }
      if (view === active) setUpSocket(sync);
    }
  }

  function renderInvitation(panel, thread) {
    /* 人才私聊邀请的是「对方」，厂家会话邀请的是「厂商联系人」。
       身份由会话对象决定，不再由表单默认值决定。 */
    const inviteRole = thread.subject?.kind === 'person' ? 'contact' : 'factory';
    /* 会话里只有自己时，邀请就是下一步——默认展开，并说明为什么。
       否则刚发出去的「随口一问」看起来像在自言自语。 */
    const alone = thread.members.length <= 1;
    panel.innerHTML = thread.role === 'owner' ? '<details class="messages-invitation"' + (alone ? ' open' : '') + '><summary>'
      + (thread.type === 'group' ? ui('邀请成员', 'Invite someone') : ui('邀请对方加入', 'Invite the other side'))
      + '</summary>' + (alone ? '<p class="messages-hint">'
        + ui('对方还没加入。生成一条链接发给他，就能在这里继续聊。',
          'The other side has not joined yet. Send them an invite link to continue here.') + '</p>' : '')
      + '<form class="dialog-form">'
      + (thread.type === 'group' ? label(ui('受邀身份', 'Invite as'), '<select name="role"><option value="factory">'
        + roleLabel('factory') + '</option><option value="teammate">' + roleLabel('teammate') + '</option></select>') : '')
      + '<button class="secondary" type="submit">' + ui('生成邀请链接', 'Create invite link') + '</button>'
      + '<div class="messages-invite-link" hidden>'
      + label(ui('一次性邀请链接（7 天有效）', 'One-use invite link (valid for 7 days)'), '<input name="link" readonly>')
      + '<button class="secondary" type="button">' + ui('复制链接', 'Copy link') + '</button></div>'
      + errorMarkup + '</form></details>' : '';
    const form = panel.querySelector('form');
    if (!form) return;
    const result = form.querySelector('.messages-invite-link');
    const field = form.elements.link;
    const copy = result.querySelector('button');
    const error = form.querySelector('.messages-error');
    copy.onclick = async () => {
      try {
        await navigator.clipboard.writeText(field.value);
        copy.textContent = ui('已复制', 'Copied');
      } catch {
        field.select();
      }
    };
    form.onsubmit = async event => {
      event.preventDefault();
      const button = form.querySelector('button[type=submit]');
      button.disabled = true;
      error.hidden = true;
      try {
        const invite = await chatApi('chat/threads/' + thread.id + '/invite', 'POST', {
          role: form.elements.role?.value || inviteRole
        });
        const url = new URL('/', location.origin);
        url.hash = 'chat-invite=' + invite.code;
        field.value = url.href;
        copy.textContent = ui('复制链接', 'Copy link');
        result.hidden = false;
      } catch (failure) {
        report(error, failure);
      } finally {
        button.disabled = false;
      }
    };
  }

  function renderVisit(panel, thread, refresh) {
    const visit = thread.visit;
    panel.innerHTML = '';
    if (!visit) return;
    const options = ['pending', 'confirmed', 'reschedule'].map(status => '<option value="' + status + '"'
      + (status === visit.status ? ' selected' : '') + '>' + statusLabel(status) + '</option>').join('');
    panel.innerHTML = '<div class="messages-visit"><div class="messages-visit-header"><h3>'
      + ui('置顶预约', 'Pinned visit') + '</h3><span>' + statusLabel(visit.status) + '</span></div><p><strong>'
      + escape(visit.date + ' ' + visit.time) + '</strong> · ' + ui('北京时间', 'China Standard Time')
      + ' · ' + escape(visit.address || ui('地址待确认', 'Address to confirm')) + '</p><p>'
      + escape([visit.topic, visit.requirement].filter(Boolean).join(' · ')) + '</p>'
      + (['owner', 'factory'].includes(thread.role) ? '<details><summary>' + ui('确认或改期', 'Confirm or reschedule')
        + '</summary><form class="dialog-form"><div class="messages-visit-fields">'
        + label(ui('日期', 'Date'), '<input name="date" type="date" required value="' + escape(visit.date) + '">')
        + label(ui('时间', 'Time'), '<input name="time" type="time" required value="' + escape(visit.time) + '">')
        + label(ui('状态', 'Status'), '<select name="status">' + options + '</select>') + '</div>'
        + label(ui('到访地址', 'Visit address'), '<input name="address" maxlength="200" value="' + escape(visit.address) + '">')
        + '<button class="secondary" type="submit">' + ui('更新置顶预约', 'Update pinned visit') + '</button>'
        + errorMarkup + '</form></details>' : '') + '</div>';
    const form = panel.querySelector('form');
    if (!form) return;
    form.onsubmit = async event => {
      event.preventDefault();
      const button = form.querySelector('button');
      button.disabled = true;
      try {
        await chatApi('chat/threads/' + thread.id + '/visit', 'PUT', {
          ...Object.fromEntries(new FormData(form)), revision: visit.revision
        });
        await refresh();
      } catch (failure) {
        report(form.querySelector('.messages-error'), failure);
      } finally {
        button.disabled = false;
      }
    };
  }

  return { open };
}
