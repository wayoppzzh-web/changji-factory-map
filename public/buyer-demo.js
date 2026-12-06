export const demoPlaybackRate = 0.8;

export function launchBuyerDemo() {
  location.assign('/rehearsal/' + crypto.randomUUID() + '/');
}

export function launchOutsourcingDemo() {
  location.assign('/rehearsal/' + crypto.randomUUID() + '/outsourcing/');
}

export function playDemoSteps(steps, { previous, next }, { onStep, onWait, onReview, onError }) {
  let completed = -1;
  let current = -1;
  let running = false;
  const stepInfo = index => ({ label: steps[index].label, number: index + 1, total: steps.length });
  function review(index) {
    current = index;
    previous.disabled = current === 0;
    next.disabled = current === steps.length - 1;
    onReview(stepInfo(current), current < completed);
  }
  async function advance() {
    running = true;
    previous.disabled = next.disabled = true;
    try {
      const index = completed + 1;
      const info = stepInfo(index);
      onStep(info);
      await steps[index].run();
      completed = index;
      onWait(info);
      review(index);
    } catch (failure) {
      previous.disabled = next.disabled = true;
      onError(failure);
    } finally {
      running = false;
    }
  }
  previous.addEventListener('click', () => {
    if (!running && !previous.disabled) review(current - 1);
  });
  next.addEventListener('click', () => {
    if (running || next.disabled) return;
    if (current < completed) review(current + 1);
    else advance();
  });
  return advance();
}

export async function startBuyerDemo({ ui, showDialog, outsourcing = false }) {
  const hud = document.createElement('div');
  hud.className = 'rehearsal-hud';
  hud.setAttribute('popover', 'manual');
  hud.innerHTML = '<span class="rehearsal-pointer" aria-hidden="true" hidden></span>'
    + '<div class="rehearsal-controls"><div class="rehearsal-step" role="status"><p data-progress></p><p data-label></p></div>'
    + '<button type="button" class="secondary" data-previous></button>'
    + '<button type="button" class="primary" data-next></button>'
    + '<button type="button" class="secondary" data-pause></button>'
    + '<button type="button" class="secondary" data-replay></button>'
    + '<a class="secondary" href="/"></a></div>';
  const pointer = hud.querySelector('.rehearsal-pointer');
  const progress = hud.querySelector('[data-progress]');
  const status = hud.querySelector('[data-label]');
  const nextButton = hud.querySelector('[data-next]');
  const previousButton = hud.querySelector('[data-previous]');
  const pauseButton = hud.querySelector('[data-pause]');
  const replay = hud.querySelector('[data-replay]');
  let paused = false;
  previousButton.textContent = ui('上一步', 'Previous step');
  nextButton.textContent = ui('下一步', 'Next step');
  pauseButton.textContent = ui('暂停', 'Pause');
  replay.textContent = ui('重播', 'Replay');
  replay.onclick = outsourcing ? launchOutsourcingDemo : launchBuyerDemo;
  hud.querySelector('a').textContent = ui('退出演示', 'Exit demo');
  pauseButton.onclick = () => {
    paused = !paused;
    pauseButton.textContent = paused ? ui('继续', 'Resume') : ui('暂停', 'Pause');
  };

  const procurement = '#procurements[open] ';
  const visits = '#visits[open] ';
  const messages = '#messages-center[open] ';
  const compose = messages + '.messages-compose:not([hidden]) ';
  const suppliers = ['zhiwu', 'liangmu', 'beijiao-chair', 'lunjiao-chair', 'longjiang-chair', 'daliang-chair'];
  const query = selector => document.querySelector(selector);
  const delay = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));

  function raise(target) {
    const surface = target?.closest('dialog') || document.body;
    if (hud.parentElement !== surface) surface.append(hud);
    if (typeof hud.showPopover === 'function' && !hud.matches(':popover-open')) hud.showPopover();
  }

  const checkpoints = [];
  let liveDialog;
  let reviewDialog;

  function saveCheckpoint(number) {
    liveDialog = hud.closest('dialog');
    const copy = liveDialog.cloneNode(true);
    copy.removeAttribute('open');
    copy.removeAttribute('id');
    copy.querySelector('.rehearsal-hud')?.remove();
    const closeButton = copy.querySelector('[data-close]');
    if (closeButton) closeButton.hidden = true;
    const sourceFields = liveDialog.querySelectorAll('select');
    copy.querySelectorAll('select').forEach((field, index) => { field.value = sourceFields[index].value; });
    const scrollPositions = Array.from(liveDialog.querySelectorAll('*'))
      .filter(element => !hud.contains(element))
      .map(element => [element.scrollLeft, element.scrollTop]);
    checkpoints[number - 1] = { copy, scrollPositions, scrollTop: liveDialog.scrollTop };
  }

  function clearReview() {
    if (!reviewDialog) return;
    raise(liveDialog);
    reviewDialog.close();
    reviewDialog.remove();
    reviewDialog = null;
  }

  function showReview(number) {
    clearReview();
    const { copy, scrollPositions, scrollTop } = checkpoints[number - 1];
    reviewDialog = copy.cloneNode(true);
    const fields = copy.querySelectorAll('select');
    reviewDialog.querySelectorAll('select').forEach((field, index) => { field.value = fields[index].value; });
    reviewDialog.addEventListener('cancel', event => event.preventDefault());
    reviewDialog.querySelector('.dialog-body').inert = true;
    document.body.append(reviewDialog);
    reviewDialog.showModal();
    reviewDialog.scrollTop = scrollTop;
    Array.from(reviewDialog.querySelectorAll('*')).forEach((element, index) => {
      const [left, top] = scrollPositions[index];
      if (left || top) element.scrollTo({ left, top, behavior: 'instant' });
    });
    raise(reviewDialog);
    previousButton.focus({ preventScroll: true });
  }

  async function hold(milliseconds) {
    let remaining = milliseconds / demoPlaybackRate;
    while (remaining > 0 || paused) {
      if (!paused) remaining -= 50;
      await delay(50);
    }
  }

  async function ready(selector, condition = () => true) {
    for (let attempt = 0; attempt < 120; attempt++) {
      raise(document.activeElement?.closest('dialog[open]') || hud.parentElement?.closest('dialog[open]'));
      const element = query(selector);
      if (!paused && element?.getClientRects().length && !element.matches(':disabled') && condition(element)) {
        raise(element);
        return element;
      }
      if (paused) attempt--;
      await delay(50);
    }
    throw new Error('Rehearsal target unavailable: ' + selector);
  }

  async function pointAt(selector, condition) {
    const element = await ready(selector, condition);
    raise(element);
    element.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' });
    await hold(330);
    const bounds = element.getBoundingClientRect();
    pointer.hidden = false;
    pointer.style.setProperty('--px', bounds.left + Math.min(bounds.width / 2, 90) + 'px');
    pointer.style.setProperty('--py', bounds.top + bounds.height / 2 + 'px');
    await hold(370);
    return ready(selector, condition);
  }

  async function click(selector, condition) {
    const target = await pointAt(selector, condition);
    pointer.classList.add('is-clicking');
    target.click();
    await hold(240);
    pointer.classList.remove('is-clicking');
  }

  async function fill(selector, value, type = false, append = false) {
    const field = await pointAt(selector);
    field.focus({ preventScroll: true });
    if (append) value = [field.value, value].filter(Boolean).join('\n');
    if (type) {
      for (const end of [Math.ceil(value.length / 3), Math.ceil(value.length * 2 / 3)]) {
        field.value = value.slice(0, end);
        field.dispatchEvent(new Event('input', { bubbles: true }));
        await hold(160);
      }
    }
    field.value = value;
    field.dispatchEvent(new Event('input', { bubbles: true }));
    field.dispatchEvent(new Event('change', { bubbles: true }));
    await hold(180);
  }

  async function send(text) {
    await fill(compose + '[name=text]', text, true);
    await click(compose + 'button[type=submit]');
    await ready(messages + '.messages-timeline', timeline => timeline.textContent.includes(text));
  }

  const group = visits + '[data-visit-group="zhiwu"]';
  const secondStop = visits + '.visit-stop:nth-child(2) ';
  const scenario = document.createElement('dialog');
  scenario.className = 'dialog rehearsal-scenario';
  scenario.addEventListener('cancel', event => event.preventDefault());
  document.body.append(scenario);
  const projectChat = messages + '[data-cooking-application] ';
  const steps = outsourcing ? [
    {
      label: ui('打开料理机出海外包需求', 'Open the smart cooker localization brief'),
      async run() {
        await click('#main-nav [data-view=opportunities]');
        await click('[data-post=cooking-localization]');
        await pointAt('#detail[open] [data-cooking-markets]');
      }
    },
    {
      label: ui('查看简历和作品集，投递给厂家', 'Review and send the application'),
      async run() {
        await click('#detail[open] [data-cooking-apply]');
        await click(projectChat + '[data-cooking-portfolio] summary');
        await click(projectChat + '[data-cooking-resume] summary');
        await hold(950);
        await click(projectChat + '[data-cooking-action=apply]');
        await pointAt(projectChat + '[data-cooking-reply]');
      }
    },
    {
      label: ui('在聊天里沟通交付，确认项目单', 'Discuss the deliverables and confirm the project'),
      async run() {
        await fill(projectChat + '[name=text]', ui(
          '可以在样机签收后两周内交付。我会在试做记录里标出什么时候拌蛋、什么时候转到平底锅。',
          'I can deliver within two weeks of receiving the sample. I’ll mark when to mix in the eggs and when to transfer to the frying pan.'
        ), true);
        await click(projectChat + '.cooking-compose button[type=submit]');
        await pointAt(projectChat + '[role=log] article:not(.is-mine)');
        await hold(700);
        await click(projectChat + '[data-cooking-action=accept]');
        await pointAt(projectChat + '[data-cooking-order]');
      }
    }
  ] : [
    {
      label: ui('从英文询盘提取采购标签', 'Extract tags from the English inquiry'),
      async run() {
        await hold(650);
        await click('#procurements-open');
        await click(procurement + '[data-example]');
        await hold(1300);
        await click(procurement + '.procurement-source button[type=submit]');
        await ready(procurement + '[name=quantity]', element => element.value === '100');
        await pointAt(procurement + '[name=quantity]');
      }
    },
    {
      label: ui('筛选六家厂商，确认待确认便签', 'Shortlist six suppliers and approve follow-up notes'),
      async run() {
        await click(procurement + '.procurement-context > summary');
        await fill(procurement + '[name=supplierCity]', 'foshan');
        await ready(procurement + '[data-matches]', element => element.children.length === suppliers.length + 1);
        await pointAt(procurement + '[data-factory-id=puyan] + span');
        await hold(900);
        /* 清单解析出来时已经默认勾选全部符合条件的厂家，这时「全选」是禁用的。
           以前无条件点它，点不到就一直等，演示会停在这一步。 */
        const selectAll = query(procurement + '[data-select-all]');
        if (selectAll && !selectAll.disabled) await click(procurement + '[data-select-all]');
        await ready(procurement + '[data-chat-target]', element => element.options.length === suppliers.length + 1);
        await click(procurement + '[data-generate-notes]');
        await pointAt(procurement + '[data-question-preview]:not([hidden]) ol');
        await hold(900);
        await click(procurement + '[data-confirm-questions]');
        await pointAt(procurement + '[data-confirmed-notes]:not([hidden]) textarea');
      }
    },
    {
      label: ui('用采购清单生成六站方案1', 'Build six-stop Plan 1 from the procurement list'),
      async run() {
        await click(procurement + '[data-visit]');
        const zonedDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(new Date());
        const today = Date.parse(zonedDate + 'T00:00:00Z');
        const dateAfter = days => new Date(today + days * 86_400_000).toISOString().slice(0, 10);
        await fill(visits + '[name=startDate]', dateAfter(7));
        await fill(visits + '[name=endDate]', dateAfter(17));
        await click(visits + '#visit-setup details > summary');
        await fill(visits + '[name=requirement]', 'Our first order is 100 chairs. Please show a sample with a 460 mm seat height.', false, true);
        await click(visits + '.procurement-note-buttons button:nth-of-type(2)');
        await click(visits + '#visit-setup details > summary');
        await click(visits + '#visit-setup button[type=submit]');
        await ready(visits + '.visit-map', map => map.querySelectorAll('.leaflet-marker-icon').length === suppliers.length);
        await pointAt(visits + '.visit-map');
        await hold(1400);
        await click(visits + '.visit-map .leaflet-marker-icon');
      }
    },
    {
      label: ui('核对路线，把第 2 站改到 14:30', 'Review the route and move stop 2 to 14:30'),
      async run() {
        await fill(secondStop + 'input[type=time]', '14:30');
        await click(secondStop + 'summary');
        await pointAt(secondStop + 'pre', preview => preview.textContent.includes('14:30'));
      }
    },
    {
      label: ui('按各自时段发出六条模拟预约', 'Send six simulated requests with individual slots'),
      async run() {
        await click(visits + '.visit-review button[type=submit]');
        await ready(group);
        await pointAt(visits + '.visit-stops');
      }
    },
    {
      label: ui('买卖双方在群聊里确认到访', 'Confirm the visit in the buyer–supplier chat'),
      async run() {
        await click(group);
        const pinned = messages + '.messages-visit > p strong';
        const [date, time] = (await ready(pinned)).textContent.trim().split(' ');
        await send('Can we visit on ' + date + ' at ' + time + ' China time? We’d like to see the leather swatches.');
        await pointAt(messages + '.messages-bubble:not(.is-mine)', element => element.textContent.includes('still suitable'));
        await hold(1200);
        await send('That time works for us. Two of us will visit the showroom. Thank you!');
        await ready(messages + '.messages-visit-header span', element => element.textContent === ui('已确认', 'Confirmed'));
        await pointAt(messages + '.messages-bubble:not(.is-mine):last-child');
        await hold(650);
        await pointAt(pinned);
      }
    }
  ];

  steps.unshift({
    label: ui('模拟场景', 'Demo scenario'),
    run() {
      const content = outsourcing
        ? [
            ui('广东厂家为西班牙和意大利适配智能料理机', 'A Guangdong manufacturer adapts a smart cooker for Spain and Italy'),
            ui('岭南智厨要在两地试销同一款料理机。马德里顾问 Lucía Martín 负责土豆蛋饼，验证何时拌蛋、何时转到平底锅。米兰顾问 Giulia Rossi 负责蘑菇烩饭，验证分次加汤和试吃的时机。',
              'Lingnan Smart Kitchen plans to launch the same cooker in both markets. Lucía Martín in Madrid tests when to mix the eggs and transfer tortilla de patatas to a pan. Giulia Rossi in Milan tests when to add stock and taste mushroom risotto.'),
            ui('你会跟随 Lucía 打开外包需求，在聊天里发送模拟简历和作品集，和厂家核对样机与交付时间，最后确认西班牙试点项目单。',
              'Follow Lucía as she opens the brief, shares a sample résumé and portfolio in chat, discusses sample delivery and timing, and confirms the Spain pilot project order.')
          ]
        : [
            ui('迪拜酒店来佛山看样', 'A Dubai hotel visits Foshan to see samples'),
            ui('采购负责人 Samira Khan 想订 100 把真皮餐椅。她需要先排除起订量太高的厂家，再把六家合适的厂安排到一次佛山行程里。',
              'Procurement lead Samira Khan needs 100 genuine leather dining chairs. She filters out factories with excessive minimum orders and schedules six visits in Foshan.'),
            ui('你会跟随 Samira 提取英文询盘标签和待确认问题，生成方案1、调整第二站时段并批量发送模拟预约，最后在聊天中确认到访。',
              'Follow Samira as she extracts inquiry tags and follow-up questions, builds Plan 1, adjusts stop 2, sends simulated visit requests, and confirms a visit in chat.')
          ];
      showDialog(scenario, content[0], '<h2>' + content[0] + '</h2><p>' + content[1] + '</p><p>' + content[2] + '</p>');
      scenario.querySelector('.dialog-header').hidden = true;
      scenario.querySelector('[data-close]').hidden = true;
      nextButton.textContent = ui('开始演示', 'Start demo');
      raise(scenario);
    }
  });

  raise();
  function showProgress({ label, number, total }) {
    progress.textContent = ui('第 ' + number + ' 步 / 共 ' + total + ' 步', 'Step ' + number + ' of ' + total);
    status.textContent = label;
  }

  await playDemoSteps(steps, { previous: previousButton, next: nextButton }, {
    onStep(info) {
      clearReview();
      if (info.number === 2) {
        raise();
        scenario.close();
        nextButton.textContent = ui('下一步', 'Next step');
      }
      showProgress(info);
      pauseButton.hidden = false;
    },
    onWait({ number }) {
      pointer.hidden = true;
      pauseButton.hidden = true;
      saveCheckpoint(number);
    },
    onReview(info, reviewing) {
      showProgress(info);
      if (reviewing) {
        showReview(info.number);
        status.textContent = ui('回看 · ', 'Review · ') + info.label;
      } else {
        clearReview();
        if (info.number === info.total) status.textContent = outsourcing
          ? ui('演示完成 · 项目已确认', 'Demo complete · Project confirmed')
          : ui('演示完成 · 预约已确认', 'Demo complete · Appointment confirmed');
      }
    },
    onError(failure) {
      console.error(failure);
      status.textContent = ui('演示中断，可重播或退出', 'Demo interrupted. Replay or exit.');
      pointer.hidden = true;
      pauseButton.hidden = true;
    }
  });
}
