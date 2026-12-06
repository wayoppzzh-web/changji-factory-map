const copy = {
  zh: {
    title: '合作简报',
    request: '原始需求',
    noRequest: '尚未填写需求。',
    conversation: '所选对话',
    noCounterpart: '尚未选择合作对象。',
    notes: '我方对话笔记',
    noNotes: '尚无我方消息。',
    questions: '待确认问题',
    noQuestions: '尚未列出待确认问题。'
  },
  en: {
    title: 'Collaboration brief',
    request: 'Original request',
    noRequest: 'No request entered yet.',
    conversation: 'Selected conversation',
    noCounterpart: 'No counterpart selected yet.',
    notes: 'Notes from my messages',
    noNotes: 'No messages from me yet.',
    questions: 'Open questions',
    noQuestions: 'No follow-up questions listed yet.'
  }
};

function clean(text) {
  return typeof text === 'string' ? text.replace(/\r\n?/g, '\n').trim() : '';
}

function localized(value, language) {
  const alternate = language === 'en' ? 'zh' : 'en';
  return clean(value) || clean(value?.[language]) || clean(value?.[alternate]);
}

function listItem(text) {
  return '• ' + text.replace(/\n/g, '\n  ');
}

export function buildSummary({ text, lanes, history, counterpart } = {}, language = 'zh') {
  const locale = typeof language === 'string' && /^en(?:-|$)/i.test(language) ? 'en' : 'zh';
  const labels = copy[locale];
  const request = clean(text);
  const name = (locale === 'en' ? clean(counterpart?.en?.name) : '')
    || localized(counterpart?.name, locale) || localized(counterpart, locale);
  const notes = Array.isArray(history) ? history
    .filter(message => message?.role === 'user')
    .map(message => clean(message.text))
    .filter(Boolean)
    .map(listItem) : [];
  const questions = Array.isArray(lanes) ? lanes.flatMap(lane => {
    const question = localized(lane?.question, locale);
    if (!question) return [];
    const title = localized(lane.title, locale).replace(/\n/g, ' ');
    return [listItem(title ? title + ' — ' + question : question)];
  }) : [];

  return [
    labels.title,
    [labels.request, request ? listItem(request) : labels.noRequest].join('\n'),
    [labels.conversation, name ? listItem(name) : labels.noCounterpart].join('\n'),
    [labels.notes, ...(notes.length ? notes : [labels.noNotes])].join('\n'),
    [labels.questions, ...(questions.length ? questions : [labels.noQuestions])].join('\n')
  ].join('\n\n');
}
