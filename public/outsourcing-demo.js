export const cookingTerms = {
  consultant: 'Lucía Martín',
  manufacturer: '岭南智厨',
  market: '西班牙 · 马德里',
  sample: '由厂家寄送料理机样机',
  deliverables: ['土豆蛋饼操作流程', '西语屏幕文案', '附短视频的试做记录'],
  acceptance: '按记录复做，能看出土豆达到可拌蛋的状态，并能找到转入平底锅的提示。',
  fee: 800,
  currency: 'EUR',
  durationDays: 14
};

export const cookingMaterials = [
  { id: 'resume', name: 'Lucía Martín · Resume', description: ['马德里菜谱开发顾问。曾负责小家电试做记录和西语操作提示审校。',
    'Madrid-based recipe consultant with experience testing kitchen appliances and reviewing Spanish instructions.'] },
  { id: 'portfolio', name: 'Lucía Martín · Portfolio', description: ['项目节选：把土豆蛋饼的土豆软化、拌蛋和入锅定型拆成三个可测试步骤，并为各步骤撰写西语提示。',
    'Sample project: Break tortilla de patatas into three testable stages and write Spanish prompts for each.'] }
];

export function cookingMarkets(ui) {
  return '<section data-cooking-markets><h3>' + ui('两地试做分工', 'Market pilots') + '</h3>'
    + '<dl class="facts cooking-markets"><div><dt>' + ui('西班牙 · 马德里 · Lucía Martín', 'Madrid, Spain · Lucía Martín')
    + '</dt><dd>' + ui('土豆蛋饼。验证机器能否把土豆处理到适合拌蛋的程度，提示用户转入平底锅定型。',
      'Tortilla de patatas. Check when the potatoes are ready to mix with eggs, then prompt users to finish in a frying pan.')
    + '</dd></div><div><dt>' + ui('意大利 · 米兰 · Giulia Rossi', 'Milan, Italy · Giulia Rossi')
    + '</dt><dd>' + ui('蘑菇烩饭。验证分次加高汤和搅拌的时机，加入试吃提示，帮助用户判断米粒口感。',
      'Mushroom risotto. Test when to add stock and stir, then add a tasting prompt to check the rice texture.')
    + '</dd></div></dl></section>';
}

export function openCookingApplication({ dialog, api, ui, escape, showDialog }) {
  const title = ui('项目聊天 · 岭南智厨', 'Project chat · Lingnan Smart Kitchen');
  showDialog(dialog, title, '<div data-cooking-application><p role="status">' + ui('正在加载…', 'Loading…') + '</p></div>');
  const panel = dialog.querySelector('[data-cooking-application]');
  const facts = entries => '<dl class="facts">' + entries.map(([label, value]) => '<div><dt>'
    + escape(label) + '</dt><dd>' + escape(value) + '</dd></div>').join('') + '</dl>';
  const render = ({ phase, order, terms, messages }) => {
    const offered = phase !== 'open';
    const deliverables = ui(terms.deliverables.join('、'), 'Tortilla recipe, Spanish on-screen prompts, and test record with short clips');
    const acceptance = ui(terms.acceptance, 'Reproduce the test and verify the mixing cue and the transfer-to-pan prompt.');
    panel.innerHTML = '<div class="cooking-chat-heading"><h2>' + escape(title) + '</h2><p>'
      + ui('当前身份：Lucía Martín · 马德里菜谱顾问', 'You: Lucía Martín · Madrid recipe consultant') + '</p></div>'
      + '<div class="cooking-chat-log" role="log" aria-label="' + ui('项目聊天记录', 'Project conversation') + '">'
      + '<section class="cooking-materials messages-bubble is-mine"><div>Lucía Martín</div><h3>'
      + (offered ? ui('已投递简历与作品集', 'Résumé and portfolio sent') : ui('待发送的简历与作品集', 'Résumé and portfolio ready to send')) + '</h3>'
      + cookingMaterials.map(material => '<details data-cooking-' + material.id + '><summary>'
        + escape(material.name) + '</summary><p>' + ui(...material.description) + '</p></details>').join('') + '</section>'
      + (offered ? '<section class="cooking-reply messages-bubble" data-cooking-reply><div>' + ui('岭南智厨 · 模拟回复', 'Lingnan Smart Kitchen · Simulated reply')
        + '</div><p>' + ui('已收到你的简历和作品集。西班牙试点由你负责，样机由我们寄送，报酬为 800 欧元。请确认收到样机后两周内能否交付。',
          'We received your résumé and portfolio. You’ll lead the Spain pilot. We’ll ship the unit and pay €800. Can you deliver within two weeks of receipt?')
        + '</p></section>' : '')
      + messages.map(message => {
        const mine = message.author === 'consultant';
        return '<article class="messages-bubble' + (mine ? ' is-mine' : '') + '"><div>'
          + (mine ? 'Lucía Martín' : ui('岭南智厨 · 模拟回复', 'Lingnan Smart Kitchen · Simulated reply'))
          + '</div><p>' + escape(mine ? message.text : ui(...message.text)) + '</p></article>';
      }).join('')
      + (order ? '<section class="cooking-order" data-cooking-order><p class="tag">' + ui('已确认 · 模拟项目单', 'Confirmed · Sample project order')
        + '</p><h3>' + escape(order.id) + '</h3>' + facts([
          [ui('合作双方', 'Parties'), 'Lucía Martín × ' + ui('岭南智厨', 'Lingnan Smart Kitchen')],
          [ui('项目范围', 'Scope'), ui('西班牙试点 · 土豆蛋饼', 'Spain pilot · Tortilla de patatas')],
          [ui('样机安排', 'Sample unit'), ui(terms.sample, 'Manufacturer ships the sample unit')],
          [ui('项目报酬', 'Project fee'), '€' + terms.fee],
          [ui('交付周期', 'Delivery window'), ui('样机签收后 14 天', '14 days after sample delivery')],
          [ui('交付物', 'Deliverables'), deliverables],
          [ui('验收标准', 'Acceptance'), acceptance]
        ]) + '</section>' : '') + '</div>'
      + (order ? '' : '<button type="button" class="primary" data-cooking-action="' + (offered ? 'accept' : 'apply') + '">'
        + (offered ? ui('接受提议并确认项目单', 'Accept and confirm project') : ui('发送简历与作品集', 'Send résumé and portfolio')) + '</button>')
      + (offered ? '<form class="cooking-compose"><label class="form-field"><span>' + ui('消息', 'Message')
        + '</span><textarea name="text" maxlength="600" rows="2" required></textarea></label><button class="secondary" type="submit">'
        + ui('发送消息', 'Send message') + '</button></form>' : '')
      + '<p class="form-error" role="alert" hidden></p>';
    const log = panel.querySelector('[role=log]');
    log.scrollTop = log.scrollHeight;
    const action = panel.querySelector('[data-cooking-action]');
    const compose = panel.querySelector('.cooking-compose');
    let busy = false;
    async function send(input) {
      if (busy) return;
      busy = true;
      const buttons = panel.querySelectorAll('button');
      buttons.forEach(button => { button.disabled = true; });
      try {
        const result = await api('outsourcing-demo', 'POST', input);
        if (panel.isConnected) render(result);
      } catch (failure) {
        const error = panel.querySelector('.form-error');
        error.textContent = failure.message;
        error.hidden = false;
        buttons.forEach(button => { button.disabled = false; });
      } finally {
        busy = false;
      }
    }
    if (action) action.onclick = () => send({ action: action.dataset.cookingAction });
    if (compose) {
      let draft;
      compose.onsubmit = event => {
        event.preventDefault();
        const text = compose.elements.text.value.trim();
        if (!text) return compose.elements.text.focus();
        if (draft?.text !== text) draft = { action: 'message', text, nonce: crypto.randomUUID() };
        send(draft);
      };
    }
  };
  api('outsourcing-demo').then(render).catch(failure => { panel.querySelector('[role=status]').textContent = failure.message; });
}
