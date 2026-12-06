export function visitMessage(stop, { sender, topic, requirement, language, name, purchase }) {
  const dateTime = stop.date + ' ' + stop.time;
  const details = purchase && [
    purchase.quantity && (language === 'en' ? 'Quantity: ' + purchase.quantity : '采购数量：' + purchase.quantity),
    purchase.material && (language === 'en' ? 'Material: ' : '材料：') + purchase.material,
    purchase.deliveryDate && (language === 'en' ? 'Requested delivery: ' : '期望交付：') + purchase.deliveryDate
  ].filter(Boolean);
  const purchaseText = details?.length ? '\n' + details.join('\n') : '';
  if (language === 'en') {
    return {
      subject: (name ? 'Plan 1 · ' : '') + 'Factory visit request · ' + dateTime,
      text: 'Hello ' + (stop.en?.name || stop.name) + ',\n\nI’m ' + sender
        + '. I would like to visit on ' + dateTime + ' (China Standard Time, UTC+8).'
        + '\nProducts of interest: ' + topic + purchaseText + (requirement ? '\nVisit requirements: ' + requirement : '')
        + '\n\nCould you confirm this time and share the visit address and check-in details? Thank you.'
    };
  }
  return {
    subject: (name ? name + ' · ' : '') + '到厂探访预约 · ' + dateTime,
    text: stop.name + '您好！\n\n我是' + sender + '，希望于 ' + dateTime + '（北京时间）到厂探访。'
      + '\n关注产品：' + topic + purchaseText + (requirement ? '\n探访要求：' + requirement : '')
      + '\n\n烦请确认该时段，并回复到访地址及入厂安排。谢谢！'
  };
}
