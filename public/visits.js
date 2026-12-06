import { visitMessage } from './visit-message.js';
import { useProcurementNotes } from './procurements.js';
import { directionUrl } from './geo-search.js';

const timeZone = 'Asia/Shanghai';

function visitToday() {
  return new Intl.DateTimeFormat('sv-SE', { timeZone }).format(new Date());
}

/* 日期预填用：今天往后推 n 天。用 UTC 加减再格式化，避免跨时区回退一天。 */
function visitDay(offset) {
  const base = new Date(visitToday() + 'T00:00:00Z');
  base.setUTCDate(base.getUTCDate() + offset);
  return base.toISOString().slice(0, 10);
}

function chronological(first, second) {
  return (first.date + first.time).localeCompare(second.date + second.time);
}

export function createVisitPlanner({ dialog, api, ui, escape, localize, getLanguage, showDialog, openGroup }) {
  let activeView;
  let routeMap;

  function removeMap() {
    routeMap?.remove();
    routeMap = null;
  }

  dialog.addEventListener('close', () => {
    activeView = null;
    removeMap();
  });

  function statusLabel(stop) {
    return ({
      demo: ui('模拟站内预约', 'Simulated message'),
      email: ui('邮件预约', 'Email request'),
      unavailable: ui('暂无发送渠道', 'No delivery channel'),
      simulated: ui('已模拟发送', 'Simulated send'),
      pending: ui('发送中', 'Sending'),
      submitted: ui('邮件已提交 · 待回复', 'Email submitted · Awaiting reply'),
      failed: ui('邮件发送失败', 'Email failed'),
      unknown: ui('邮件发送结果待核实', 'Email outcome unknown')
    })[stop.status || stop.channel];
  }

  function drawMap(element, stops) {
    const leaflet = globalThis.leaflet;
    if (!routeMap) {
      const map = leaflet.map(element, { scrollWheelZoom: false, maxZoom: 18, attributionControl: false });
      leaflet.control.attribution({ prefix: false }).addTo(map);
      leaflet.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>', maxZoom: 19
      }).addTo(map);
      routeMap = map;
    }
    const map = routeMap;
    if (map.visitLayer) map.visitLayer.clearLayers();
    else map.visitLayer = leaflet.layerGroup().addTo(map);
    const points = stops.map(stop => [stop.lat, stop.lon]);
    if (!points.length) return;
    leaflet.polyline(points, { color: '#0071e3', weight: 3, dashArray: '6 6', interactive: false }).addTo(map.visitLayer);
    stops.forEach((stop, index) => {
      const pin = document.createElement('span');
      pin.className = 'visit-pin';
      pin.textContent = String(index + 1);
      const name = localize(stop, 'name');
      const marker = leaflet.marker(points[index], {
        title: name, alt: name,
        icon: leaflet.divIcon({ className: 'visit-marker', html: pin, iconSize: [26, 26], iconAnchor: [13, 13] })
      });
      const popup = document.createElement('span');
      popup.textContent = name + ' · ' + stop.date + ' ' + stop.time;
      const directions = document.createElement('a');
      directions.href = directionUrl(stops[index - 1], stop);
      directions.target = '_blank';
      directions.rel = 'noopener noreferrer';
      directions.textContent = ui('打开导航', 'Open directions');
      popup.append(document.createElement('br'), directions);
      marker.bindPopup(popup).addTo(map.visitLayer);
    });
    map.invalidateSize();
    map.fitBounds(points, { padding: [30, 30], maxZoom: 14, animate: false });
  }

  function open({ cities, cityId, procurement, topic }) {
    const title = ui('探访行程', 'Visit plan');
    const cityOptions = cities.map(city => '<option value="' + escape(city.id) + '"'
      + (city.id === cityId ? ' selected' : '') + '>' + escape(localize(city, 'name')) + '</option>').join('');
    const field = (label, input) => '<label class="form-field"><span>' + label + '</span>' + input + '</label>';
    const fallbackError = ui('操作失败，请重试。', 'The request failed. Please try again.');
    showDialog(dialog, title, '<div class="visits-layout"><section class="visits-setup">'
      + '<h2>' + ui('定制探访行程', 'Build your itinerary') + '</h2>'
      + '<form id="visit-setup" class="dialog-form" novalidate>'
      + '<div class="visit-fields">' + field(ui('城市', 'City'), '<select name="cityId">' + cityOptions + '</select>')
      + field(ui('目标厂商数', 'Target factories'), '<input type="number" name="count" min="1" max="12" value="7" required>')
      + field(ui('开始日期', 'Start date'), '<input type="date" name="startDate" required>')
      + field(ui('结束日期', 'End date'), '<input type="date" name="endDate" required>') + '</div>'
      + field(ui('厂商或产品关键词', 'Factory or product keyword'), '<input name="topic" maxlength="100" required placeholder="'
        + ui('例如 皮质家具', 'e.g. leather furniture') + '">')
      + field(ui('探访要求（选填）', 'Visit requirements (optional)'), '<textarea name="requirement" rows="2" maxlength="400" placeholder="'
        + ui('例如 看皮料样板，了解小批量打样', 'e.g. review leather swatches and discuss sample runs') + '"></textarea>')
      + '<p class="visit-error form-error" role="alert" hidden></p>'
      + '<p class="form-hint">' + ui('城市、日期和关键词已经填好，直接点「生成路线」就能看到结果。',
        'City, dates, and a keyword are pre-filled — press Build route to see a result right away.') + '</p>'
      + '<div class="action-row"><button type="submit" class="primary">' + ui('生成路线', 'Build route') + '</button>'
      + (procurement ? '' : '<button type="button" class="secondary" data-visit-example>'
        + ui('换成佛山示例', 'Use Foshan example') + '</button>') + '</div></form>'
      + '<details class="visit-history"><summary>' + ui('预约记录', 'Visit request history')
      + '</summary><div data-history></div></details></section>'
      + '<section class="visits-preview" aria-label="' + ui('行程预览', 'Itinerary preview')
      + '"><div class="visit-empty"><h2>' + ui('探访路线', 'Visit route') + '</h2><p>'
      + ui('点「生成路线」，这里会出现带编号的路线和每家厂商的建议时段。',
        'Press Build route to see a numbered route with a suggested slot for each factory.')
      + '</p></div></section></div>');

    const view = Symbol();
    activeView = view;
    const setup = dialog.querySelector('#visit-setup');
    useProcurementNotes(setup, setup.elements.requirement, { api, ui, record: procurement });
    if (procurement) {
      setup.elements.topic.value = topic || procurement.criteria.material || ui('清单入选厂家', 'Shortlisted factories');
      setup.elements.count.value = Math.min(12, procurement.selectedIds.length);
    }
    const preview = dialog.querySelector('.visits-preview');
    const history = dialog.querySelector('[data-history]');
    const { startDate, endDate } = setup.elements;
    startDate.min = endDate.min = visitToday();
    /* 打开就预填一周后的四天。原来两个日期是空的，右栏停在占位文案，
       「生成路线」点下去只弹浏览器原生气泡——第一次来的人以为按钮坏了。 */
    startDate.value = visitDay(7);
    endDate.value = visitDay(10);
    if (!setup.elements.topic.value) setup.elements.topic.value = ui('家具', 'Furniture');
    startDate.onchange = () => {
      endDate.min = startDate.value || visitToday();
      if (endDate.value && endDate.value < endDate.min) endDate.value = '';
    };
    const example = dialog.querySelector('[data-visit-example]');
    if (example) example.onclick = () => {
      const today = visitToday();
      const currentYear = Number(today.slice(0, 4));
      const year = today <= currentYear + '-12-10' ? currentYear : currentYear + 1;
      startDate.value = year + '-12-10';
      startDate.onchange();
      endDate.value = year + '-12-20';
      setup.elements.cityId.value = 'foshan';
      setup.elements.count.value = 7;
      setup.elements.topic.value = ui('皮质家具', 'Leather furniture');
      setup.elements.requirement.value = ui('希望看皮质家具成品、皮料色卡，并了解小批量打样。',
        'We would like to see finished furniture and leather swatches and discuss small sample runs.');
    };

    function report(element, failure) {
      element.textContent = failure.message || fallbackError;
      element.hidden = false;
    }

    async function loadHistory() {
      try {
        const plans = await api('visit-plans');
        if (view !== activeView) return;
        history.innerHTML = plans.length ? plans.map(plan => {
          const city = cities.find(city => city.id === plan.cityId);
          return '<button type="button" class="visit-history-item" data-plan="' + plan.id + '"><strong>'
            + escape((plan.name ? ui(plan.name, 'Plan 1') + ' · ' : '') + localize(city, 'name') + ' · ' + plan.topic) + '</strong><span>'
            + escape(plan.startDate + ' — ' + plan.endDate) + ' · ' + plan.stops.length
            + ui(' 家', ' stops') + '</span></button>';
        }).join('') : '<p>' + ui('暂无预约记录。', 'No visit requests yet.') + '</p>';
        history.onclick = event => {
          const button = event.target.closest('[data-plan]');
          if (button && !setup.querySelector('button[type=submit]').disabled) {
            renderPlan(plans.find(plan => plan.id === button.dataset.plan));
          }
        };
      } catch (failure) {
        if (view === activeView) report(history, failure);
      }
    }

    function renderPlan(plan) {
      removeMap();
      const city = localize(cities.find(city => city.id === plan.cityId), 'name');
      const result = Boolean(plan.submittedAt);
      const missing = plan.stops.length < plan.count
        ? ui('计划 ' + plan.count + ' 家 · 匹配 ' + plan.eligibleCount + ' 家 · 可用时段 ' + plan.availableSlots + ' 个',
          plan.count + ' requested · ' + plan.eligibleCount + ' matches · ' + plan.availableSlots + ' available slots')
        : '';
      const title = plan.name ? ui(plan.name, 'Plan 1') : city + ui('探访路线', ' visit route');
      const heading = '<div class="visit-heading"><div><h2 tabindex="-1">' + escape(title)
        + '</h2><p>' + escape((plan.name ? city + ' · ' : '') + plan.startDate + ' — ' + plan.endDate)
        + ' · ' + ui('北京时间', 'China Standard Time') + '</p></div><strong>' + plan.stops.length + ui(' 家', ' stops') + '</strong></div>';
      if (!plan.stops.length) {
        preview.innerHTML = heading + '<p>' + escape(missing) + '</p><p>'
          + ui('试试更宽的日期范围，或调整城市和产品关键词。',
            'Try a wider date range or change the city and product keyword.') + '</p>';
        preview.querySelector('h2').focus();
        return;
      }
      preview.innerHTML = heading + (missing && !result ? '<p>' + escape(missing) + '</p>' : '')
        + '<div class="visit-map"></div><p class="visit-map-caption">'
        + ui('虚线表示建议访问顺序，点位与通行时间以厂商和导航为准。',
          'The dashed line shows visit order. Confirm locations with factories and travel time with your navigation app.')
        + '</p><form class="visit-review"><fieldset><legend class="visit-visually-hidden">'
        + ui('逐家核对', 'Review individual visits') + '</legend><ol class="visit-stops">'
        + plan.stops.map(stop => stopRow(stop, plan, result)).join('') + '</ol></fieldset>'
        + '<p class="visit-error form-error" role="alert" hidden></p><div class="visit-actions">'
        + '<p class="visit-selection" aria-live="polite"></p>'
        + (!result || plan.canRetry ? '<button class="primary" type="submit"></button>' : '')
        + '</div></form>';
      const form = preview.querySelector('form');
      form.onclick = event => {
        const button = event.target.closest('[data-visit-group]');
        if (button) openGroup({ planId: plan.id, factoryId: button.dataset.visitGroup });
      };
      const mapElement = preview.querySelector('.visit-map');
      const submit = form.querySelector('button[type=submit]');
      const generate = setup.querySelector('button[type=submit]');
      const selected = plan.stops.map(stop => ({ ...stop }));

      function updateRoute() {
        const ordered = selected.filter(stop => !stop.excluded && stop.date && stop.time).sort(chronological);
        const count = channel => ordered.filter(stop => stop.channel === channel).length;
        for (const [index, row] of Array.from(form.querySelectorAll('.visit-stop')).entries()) {
          const stop = selected[index];
          const order = ordered.indexOf(stop);
          row.querySelector('.visit-order').textContent = order < 0 ? '–' : order + 1;
          row.querySelector('pre').textContent = stop.date && stop.time ? visitMessage(stop, plan).text : '';
        }
        mapElement.hidden = !ordered.length;
        preview.querySelector('.visit-map-caption').hidden = !ordered.length;
        if (ordered.length) drawMap(mapElement, ordered);

        const summary = form.querySelector('.visit-selection');
        if (result) {
          const totals = Object.fromEntries(['simulated', 'submitted', 'unavailable', 'failed', 'unknown', 'pending']
            .map(status => [status, ordered.filter(stop => stop.status === status).length]));
          summary.textContent = Object.entries(totals).filter(([, total]) => total)
            .map(([status, total]) => statusLabel({ status }) + ' ' + total).join(' · ');
          if (submit) submit.textContent = ui('重试邮件发送', 'Retry email');
        } else {
          const labels = [
            count('email') && ui('邮件 ' + count('email') + ' 家', count('email') + ' by email'),
            count('demo') && ui('模拟预约 ' + count('demo') + ' 家', count('demo') + ' simulated'),
            count('unavailable') && ui('跳过 ' + count('unavailable') + ' 家', count('unavailable') + ' skipped')
          ];
          summary.textContent = labels.filter(Boolean).join(' · ');
          submit.disabled = !count('demo') && !count('email');
          submit.textContent = count('email') ? ui('确认并批量发送', 'Confirm and send')
            : ui('确认并模拟发送', 'Confirm and simulate');
        }
        return ordered;
      }

      form.onchange = event => {
        const row = event.target.closest('.visit-stop');
        const index = Array.from(form.querySelectorAll('.visit-stop')).indexOf(row);
        if (index < 0) return;
        const stop = selected[index];
        const checkbox = row.querySelector('input[type=checkbox]');
        const date = row.querySelector('input[type=date]');
        const time = row.querySelector('input[type=time]');
        stop.excluded = !checkbox.checked;
        stop.date = date.value;
        stop.time = time.value;
        date.disabled = time.disabled = stop.excluded;
        updateRoute();
      };
      form.onsubmit = async event => {
        event.preventDefault();
        const ordered = updateRoute();
        if (!submit || submit.disabled) return;
        const error = form.querySelector('.visit-error');
        error.hidden = true;
        form.querySelector('fieldset').disabled = submit.disabled = generate.disabled = true;
        submit.textContent = ui('正在处理预约…', 'Submitting requests…');
        try {
          const sent = await api('visit-plans/' + plan.id + '/send', 'POST', result ? { retry: true } : {
            stops: ordered.map(({ factoryId, date, time }) => ({ factoryId, date, time }))
          });
          if (view !== activeView) return;
          renderPlan(sent);
          loadHistory();
        } catch (failure) {
          if (view !== activeView) return;
          report(error, failure);
          submit.disabled = false;
          updateRoute();
        } finally {
          form.querySelector('fieldset').disabled = generate.disabled = false;
        }
      };
      updateRoute();
      preview.querySelector('h2').focus();
    }

    setup.onsubmit = async event => {
      event.preventDefault();
      const generate = setup.querySelector('button[type=submit]');
      const previousSend = preview.querySelector('button[type=submit]:not(:disabled)');
      const error = setup.querySelector('.visit-error');
      const values = Object.fromEntries(new FormData(setup));
      /* 表单加了 novalidate：空值不再交给浏览器弹一个原生小气泡（那气泡
         出现在日期框上，和右栏的空白放在一起，看起来像没反应），
         改成在表单里写一句具体的话，并聚焦到该填的那一格。 */
      const complaint = !values.topic.trim() ? ui('先写一个产品关键词，比如「皮质家具」。', 'Add a product keyword, e.g. leather furniture.')
        : !values.startDate || !values.endDate ? ui('选一下开始和结束日期。', 'Pick a start and an end date.')
          : values.endDate < values.startDate ? ui('结束日期要晚于开始日期。', 'The end date must be after the start date.')
            : Number(values.count) < 1 ? ui('目标厂商数至少 1 家。', 'Ask for at least one factory.') : '';
      if (complaint) {
        report(error, new Error(complaint));
        const target = !values.topic.trim() ? setup.elements.topic
          : !values.startDate ? setup.elements.startDate
            : !values.endDate || values.endDate < values.startDate ? setup.elements.endDate : setup.elements.count;
        target.focus();
        return;
      }
      generate.disabled = true;
      if (previousSend) previousSend.disabled = true;
      error.hidden = true;
      try {
        const plan = await api('visit-plans', 'POST', { ...values, count: Number(values.count), language: getLanguage(), procurementId: procurement?.id });
        if (view === activeView) renderPlan(plan);
      } catch (failure) {
        if (view === activeView) report(error, failure);
      } finally {
        generate.disabled = false;
        if (previousSend) previousSend.disabled = false;
      }
    };
    loadHistory();
  }

  function stopRow(stop, plan, result) {
    const name = escape(localize(stop, 'name'));
    const schedule = result ? '<p class="visit-time">' + escape(stop.date + ' ' + stop.time) + '</p>'
      : '<div class="visit-time"><input type="date" required value="' + stop.date + '" min="' + plan.startDate
        + '" max="' + plan.endDate + '" aria-label="' + name + ui('的预约日期', ' visit date') + '">'
        + '<input type="time" required value="' + stop.time + '" aria-label="' + name + ui('的预约时间', ' visit time') + '"></div>';
    return '<li class="visit-stop"><span class="visit-order" aria-hidden="true"></span><div class="visit-stop-body">'
      + '<div class="visit-stop-heading"><strong>' + name + '</strong><span class="visit-status">'
      + statusLabel(stop) + '</span></div><p>' + escape(localize(stop, 'area') + ' · ' + localize(stop, 'product'))
      + '</p>' + schedule + '<details><summary>' + ui('预约内容', 'Request message') + '</summary>'
      + (stop.email ? '<p>' + ui('收件人 ', 'To ') + escape(stop.email) + '</p>' : '') + '<pre></pre></details>'
      + (result ? '<button type="button" class="secondary visit-group" data-visit-group="' + escape(stop.factoryId) + '">'
        + ui('发起探访群', 'Open visit group') + '</button>' : '') + '</div>'
      + (!result ? '<input type="checkbox" checked aria-label="' + ui('预约 ', 'Include ') + name + '">' : '') + '</li>';
  }

  return { open };
}
