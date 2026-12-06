export const dubaiExample = `Subject: RFQ for 100 leather dining chairs – Dubai hotel refurbishment

Hello, I manage purchasing for a boutique hotel in Dubai. We are refurbishing our all-day dining room and need 100 genuine leather dining chairs for the initial order. We prefer to work with factories in Foshan. A second order may follow after the opening, but it is outside this quote.

We are considering warm tan and dark brown. Please send swatches for both colors and confirm whether a 460 mm seat height is possible. We would also like the finished dimensions, cleaning instructions, and any wear or load test reports for the exact chair model.

Could you price one pre-production sample, including courier charges, and tell us how soon it can be ready for approval? Please confirm your MOQ per color and whether the sample fee can be credited against the bulk order.

Our contractor has marked January 20, 2027 as the delivery milestone for the bulk order. We still need to confirm whether that means arrival at Jebel Ali or delivery to the hotel. Please quote FOB Shenzhen and DAP Dubai separately, with production time, estimated transit time, and payment terms for each.

Please include carton dimensions, gross weight, units per carton, warranty coverage, and your process for supplying replacement chairs or parts.

Best regards,
Samira Khan
Purchasing Manager`;

export function useProcurementNotes(container, field, { api, ui, record } = {}) {
  const section = document.createElement('details');
  const title = document.createElement('summary');
  title.textContent = ui('采购便签', 'Procurement notes');
  const entries = document.createElement('div');
  entries.className = 'procurement-note-buttons';
  section.append(title, entries);
  container.append(section);
  section.addEventListener('toggle', async () => {
    if (!section.open) return;
    entries.textContent = ui('加载中…', 'Loading…');
    try {
      const records = record ? [record] : await api('procurements');
      entries.replaceChildren();
      for (const list of records.filter(list => list.notes.length)) {
        const label = document.createElement('p');
        label.textContent = [list.criteria.material, list.criteria.quantity, list.criteria.deliveryCountry].filter(Boolean).join(' · ')
          || list.source.slice(0, 60);
        entries.append(label);
        for (const note of list.notes) {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'secondary';
          button.textContent = note;
          button.onclick = () => {
            const value = [field.value.trim(), note].filter(Boolean).join('\n');
            if (field.maxLength > 0 && value.length > field.maxLength) {
              field.setCustomValidity(ui('便签超出字数限制，请先删减草稿。', 'Trim the draft before adding this note.'));
              field.reportValidity();
              field.setCustomValidity('');
              return;
            }
            field.value = value;
            field.focus();
          };
          entries.append(button);
        }
      }
      if (!entries.childElementCount) entries.textContent = ui('先在采购清单保存便签。', 'Save notes in a procurement list first.');
    } catch (failure) {
      entries.textContent = failure.message;
    }
  });
}

export function createProcurementDesk({ dialog, api, ui, escape, localize, geography, products, showDialog, onVisit, onChat }) {
  const heading = ui('采购清单', 'Procurement lists');
  const field = (label, control) => '<label class="form-field"><span>' + label + '</span>' + control + '</label>';
  const option = (value, label) => '<option value="' + escape(value) + '">' + escape(label) + '</option>';
  const markets = [...new Map(geography.overseasCities.map(city => [city.countryId, localize(city, 'country')]))];
  markets.push(['CN', ui('中国', 'China')]);

  function open() {
    const viewId = Symbol();
    dialog.procurementView = viewId;
    showDialog(dialog, heading, '<form class="procurement-source dialog-form" novalidate>'
      + field(ui('英文询盘原文', 'Original English inquiry'), '<textarea name="source" maxlength="4000" rows="7" required placeholder="'
        + ui('把买家发来的英文询盘整段粘进来：RFQ、邮件正文都可以。', 'Paste the buyer’s English inquiry — an RFQ or an email body.')
        + '"></textarea>')
      + '<p class="form-hint">' + ui('粘进来就行，品类、数量和材料会自动认出来。',
        'Just paste it — category, quantity, and material are picked out for you.') + '</p>'
      + '<div class="action-row"><button class="primary" type="submit">' + ui('AI提采购标签', 'AI extract procurement tags') + '</button>'
      + '<button class="secondary" type="button" data-example>' + ui('填入迪拜酒店示例', 'Use Dubai hotel example') + '</button></div></form>'
      + '<label class="form-field"><span>' + ui('已保存清单', 'Saved lists') + '</span><select data-history>'
      + option('', ui('新清单', 'New list')) + '</select></label>'
      + '<p class="form-error" role="alert" hidden></p><section data-work></section>');
    const sourceForm = dialog.querySelector('form');
    const work = dialog.querySelector('[data-work]');
    const history = dialog.querySelector('[data-history]');
    const error = dialog.querySelector('.form-error');
    let records = [];
    let active;
    let revision = 0;

    async function loadHistory(selected = '') {
      records = await api('procurements');
      if (!dialog.open || dialog.procurementView !== viewId) return;
      const title = record => [localize(products.find(item => item.id === record.criteria.product), 'name'),
        record.criteria.quantity, new Map(markets).get(record.criteria.deliveryCountry) || record.criteria.deliveryCountry]
        .filter(Boolean).join(' · ') || record.source.slice(0, 50);
      history.innerHTML = option('', ui('新清单', 'New list')) + records.map(record => option(record.id, title(record))).join('');
      history.value = selected;
    }

    function showError(failure) {
      if (!dialog.open || dialog.procurementView !== viewId) return;
      error.textContent = failure.message;
      error.hidden = false;
    }

    function render(record) {
      const entry = active = record;
      revision++;
      sourceForm.elements.source.value = record.source;
      work.innerHTML = '<form class="procurement-fields dialog-form"><div class="procurement-tags">'
        + field(ui('品类', 'Product category'), '<select name="product">' + option('', ui('不限', 'Any'))
          + products.map(item => option(item.id, localize(item, 'name'))).join('') + '</select>')
        + field(ui('采购数量', 'Order quantity'), '<input name="quantity" type="number" min="1" max="1000000">')
        + field(ui('材料标签', 'Material'), '<input name="material" maxlength="60">')
        + '</div><label><input name="strictMOQ" type="checkbox"> ' + ui('排除起订量高于采购数量的厂家', 'Exclude factories with MOQ above the order quantity') + '</label>'
        + '<details class="procurement-context"><summary>' + ui('交付信息和可选找厂城市', 'Delivery details and optional supplier city')
        + '</summary><div class="procurement-tags">'
        + field(ui('找厂城市（可选）', 'Supplier city (optional)'), '<select name="supplierCity">' + option('', ui('不限', 'Any'))
          + [...geography.cities, ...geography.overseasCities].map(city => option(city.id, localize(city, 'name'))).join('') + '</select>')
        + field(ui('交付国家或地区', 'Delivery market'), '<input name="deliveryCountry" list="procurement-markets" maxlength="60">'
          + '<datalist id="procurement-markets">' + markets.map(([code, name]) => option(code, name)).join('') + '</datalist>')
        + field(ui('买家期望交付时间', 'Requested delivery date'), '<input name="deliveryDate" maxlength="60">')
        + '</div></details>'
        + '<button class="secondary" type="submit">' + ui('应用标签筛选', 'Apply filters') + '</button>'
        + '<div class="action-row"><h3>' + ui('选择厂家', 'Select factories') + '</h3>'
        + '<span class="form-hint" data-picked aria-live="polite"></span>'
        + '<button class="secondary" type="button" data-select-all disabled>'
        + ui('全选符合条件的厂家', 'Select all eligible suppliers') + '</button></div><div data-matches></div>'
        + '<label><input name="includeIntermediaries" type="checkbox"> '
        + ui('推荐入选厂家所在国的采购对接人', 'Suggest intermediaries based in the selected factories’ countries') + '</label>'
        + '<div data-intermediaries></div>'
        + '<button type="button" class="secondary" data-generate-notes>'
        + ui('AI提取可能问题', 'AI extract possible questions') + '</button>'
        + '<section data-question-preview hidden><h3>' + ui('建议核对的问题', 'Suggested questions') + '</h3>'
        + '<ol></ol><div class="action-row"><button type="button" class="primary" data-confirm-questions>'
        + ui('确认生成待确认便签', 'Confirm follow-up notes') + '</button>'
        + '<button type="button" class="secondary" data-cancel-questions>' + ui('取消', 'Cancel') + '</button></div></section>'
        + '<div data-confirmed-notes hidden>'
        + field(ui('待确认便签（每行一条）', 'Follow-up notes (one per line)'), '<textarea name="notes" rows="8" maxlength="2407"></textarea>') + '</div>'
        + field(ui('单聊对象', 'Factory for direct chat'), '<select data-chat-target disabled></select>')
        + '<div class="action-row"><button class="primary" type="button" data-save>' + ui('保存清单', 'Save list') + '</button>'
        + '<button class="secondary" type="button" data-visit>' + ui('用清单安排探访', 'Plan a visit from this list') + '</button>'
        + '<button class="secondary" type="button" data-chat>' + ui('打开厂家单聊', 'Open a factory chat') + '</button>'
        + '<span data-saved role="status"></span></div></form>';
      const form = work.querySelector('form');
      const { elements } = form;
      const matches = work.querySelector('[data-matches]');
      const selectAll = work.querySelector('[data-select-all]');
      const picked = work.querySelector('[data-picked]');
      const intermediaries = work.querySelector('[data-intermediaries]');
      const saved = work.querySelector('[data-saved]');
      const chatTarget = work.querySelector('[data-chat-target]');
      const actions = [...form.querySelectorAll('[data-save], [data-visit], [data-chat]')];
      const questionPreview = form.querySelector('[data-question-preview]');
      const confirmedNotes = form.querySelector('[data-confirmed-notes]');
      const selection = new Set(record.selectedIds);
      /* 新解析出来的清单：符合条件的厂家默认全勾上。
         以前默认一个不勾，而「保存清单 / 安排探访 / 打开单聊」都要先有选中项，
         于是四个动作全是灰的，看起来像功能坏了。 */
      let autoSelect = !record.id && !record.selectedIds.length;
      let saving = false;
      let pendingQuestions = [];
      let questionVersion = 0;
      for (const [key, value] of Object.entries(record.criteria)) {
        if (key === 'strictMOQ') elements[key].checked = value;
        else if (elements[key]) elements[key].value = value ?? '';
      }
      elements.notes.value = record.notes.join('\n');
      confirmedNotes.hidden = !record.notes.length;
      elements.includeIntermediaries.checked = record.includeIntermediaries;

      function payload() {
        const values = Object.fromEntries(new FormData(form));
        const { notes, includeIntermediaries, ...criteria } = values;
        return {
          id: entry.id, source: sourceForm.elements.source.value, criteria: {
            ...criteria, quantity: criteria.quantity ? Number(criteria.quantity) : null, strictMOQ: elements.strictMOQ.checked
          }, selectedIds: [...selection], includeIntermediaries: Boolean(includeIntermediaries),
          notes: notes.split('\n').map(note => note.trim()).filter(Boolean)
        };
      }

      async function preview() {
        const version = ++revision;
        const input = payload();
        selectAll.disabled = true;
        const result = await api('procurements/preview', 'POST', input);
        if (active !== entry || version !== revision || !dialog.open || dialog.procurementView !== viewId) return;
        const current = new Set(result.candidates.filter(item => !input.criteria.strictMOQ || item.moqStatus !== 'above')
          .map(item => item.factory.id));
        for (const id of selection) if (!current.has(id)) selection.delete(id);
        if (autoSelect) {
          autoSelect = false;
          for (const id of current) selection.add(id);
        }
        selectAll.disabled = !current.size || selection.size === current.size;
        picked.textContent = selection.size
          ? ui('已选 ' + selection.size + ' 家', selection.size + ' selected')
          : ui('还没选厂家，下面的动作会没有对象。', 'Nothing selected yet — the actions below need a factory.');
        const previousTarget = chatTarget.value;
        chatTarget.innerHTML = option('', ui('从入选厂家中选择', 'Choose a shortlisted factory'))
          + result.candidates.filter(item => selection.has(item.factory.id))
            .map(({ factory }) => option(factory.id, localize(factory, 'name'))).join('');
        chatTarget.disabled = !selection.size;
        if (selection.has(previousTarget)) chatTarget.value = previousTarget;
        else if (selection.size === 1) chatTarget.value = [...selection][0];
        matches.innerHTML = result.candidates.map(({ factory, moqStatus }) => {
          const excluded = input.criteria.strictMOQ && moqStatus === 'above';
          return '<label class="procurement-candidate"><input type="checkbox" data-factory-id="' + escape(factory.id) + '"'
            + (selection.has(factory.id) ? ' checked' : '') + (excluded ? ' disabled' : '') + '><span><strong>'
            + escape(localize(factory, 'name')) + '</strong> · ' + escape(localize(factory, 'label')) + '<br>'
            + escape(localize(factory, 'product')) + ' · '
            + escape(factory.moq ? ui('起订 ' + factory.moq + ' 件', 'MOQ ' + factory.moq) : ui('起订量待确认', 'MOQ to confirm'))
            + (moqStatus === 'above' ? ' · <b>' + ui('高于采购量', 'Above order quantity') + '</b>' : '') + '</span></label>';
        }).join('') || '<p>' + ui('暂无匹配厂家，试着调整品类、城市或材料。', 'No factories match these tags.') + '</p>';
        intermediaries.innerHTML = input.includeIntermediaries ? result.intermediaries.map(person => '<p><strong>'
          + escape(localize(person, 'name')) + '</strong> · ' + escape(localize(person, 'address')) + ' · '
          + escape(localize(person, 'role')) + '<br>' + escape(localize(person, 'bio')) + '</p>').join('')
          || '<p>' + ui('勾选厂家后显示该国可推荐的对接人。', 'Select a factory to see available intermediaries in its country.') + '</p>' : '';
      }

      function refresh() {
        if (sourceForm.reportValidity() && form.reportValidity()) preview().catch(showError);
      }
      selectAll.onclick = () => {
        for (const checkbox of matches.querySelectorAll('[data-factory-id]:enabled')) {
          checkbox.checked = true;
          selection.add(checkbox.dataset.factoryId);
        }
        saved.textContent = '';
        refresh();
      };
      form.querySelector('[data-generate-notes]').onclick = async event => {
        if (!sourceForm.reportValidity() || !form.reportValidity()) return;
        const button = event.currentTarget;
        const version = ++questionVersion;
        questionPreview.hidden = true;
        error.hidden = true;
        button.disabled = true;
        try {
          const result = await api('procurements/preview', 'POST', payload());
          if (active !== entry || questionVersion !== version || !dialog.open || dialog.procurementView !== viewId) return;
          pendingQuestions = result.notes;
          questionPreview.querySelector('ol').innerHTML = pendingQuestions.map(note => '<li>' + escape(note) + '</li>').join('');
          questionPreview.hidden = false;
        } catch (failure) {
          showError(failure);
        } finally {
          button.disabled = false;
        }
      };
      form.querySelector('[data-cancel-questions]').onclick = () => { questionPreview.hidden = true; };
      form.querySelector('[data-confirm-questions]').onclick = () => {
        elements.notes.value = pendingQuestions.join('\n');
        confirmedNotes.hidden = false;
        questionPreview.hidden = true;
        saved.textContent = '';
        elements.notes.focus();
      };
      function invalidateQuestions() {
        questionVersion++;
        questionPreview.hidden = true;
      }
      sourceForm.elements.source.oninput = invalidateQuestions;
      form.onsubmit = event => { event.preventDefault(); refresh(); };
      form.onchange = event => {
        const target = event.target;
        saved.textContent = '';
        if (Object.hasOwn(entry.criteria, target.name)) invalidateQuestions();
        if (target.dataset.factoryId) {
          if (target.checked) selection.add(target.dataset.factoryId);
          else selection.delete(target.dataset.factoryId);
        }
        if (target.name !== 'notes' && target !== chatTarget) refresh();
      };
      async function save(next, nextArg) {
        if (saving || !sourceForm.reportValidity() || !form.reportValidity()) return;
        error.hidden = true;
        saving = true;
        for (const button of actions) button.disabled = true;
        try {
          const record = await api('procurements/save', 'POST', payload());
          if (active !== entry || !dialog.open || dialog.procurementView !== viewId) return;
          entry.id = record.id;
          await loadHistory(record.id);
          if (active !== entry || !dialog.open || dialog.procurementView !== viewId) return;
          saved.textContent = ui('已保存', 'Saved');
          next?.(record, nextArg);
        } catch (failure) {
          showError(failure);
        } finally {
          saving = false;
          for (const button of actions) button.disabled = false;
        }
      }
      form.querySelector('[data-save]').onclick = () => save();
      form.querySelector('[data-visit]').onclick = () => save(onVisit);
      form.querySelector('[data-chat]').onclick = () => {
        if (!chatTarget.value) {
          showError(new Error(ui('请先选择单聊对象。', 'Choose a factory for direct chat first.')));
          return;
        }
        save(onChat, chatTarget.value);
      };
      refresh();
    }

    dialog.querySelector('[data-example]').onclick = () => { sourceForm.elements.source.value = dubaiExample; };
    sourceForm.onsubmit = async event => {
      event.preventDefault();
      const source = sourceForm.elements.source.value.trim();
      /* 空着点「AI提采购标签」原来什么都不发生：表单是 required，浏览器只在
         提交那一刻弹原生气泡，页面自己一句提示都没有。改成先自己判断，
         把「下一步做什么」写清楚。 */
      if (!source) {
        showError(new Error(ui('先把英文询盘粘进来，或者点「填入迪拜酒店示例」看一个例子。',
          'Paste an English inquiry first, or try the Dubai hotel example.')));
        sourceForm.elements.source.focus();
        return;
      }
      const version = ++revision;
      error.hidden = true;
      try {
        const parsed = await api('procurements/parse', 'POST', { source });
        if (revision === version && dialog.open && dialog.procurementView === viewId) {
          history.value = '';
          render({ criteria: parsed.criteria, notes: [], source, selectedIds: [] });
        }
      } catch (failure) {
        showError(failure);
      }
    };
    history.onchange = () => {
      const record = records.find(item => item.id === history.value);
      error.hidden = true;
      if (record) render({ ...record });
      else {
        active = null;
        revision++;
        sourceForm.reset();
        work.replaceChildren();
      }
    };
    loadHistory().catch(showError);
  }

  return { open };
}
