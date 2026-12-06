import { randomUUID } from 'node:crypto';
import { cookingMaterials, cookingTerms } from './public/outsourcing-demo.js';

export function createOutsourcingRehearsal(now) {
  let phase = 'open';
  let order = null;
  const messages = [];

  function read() {
    return {
      phase, order, terms: cookingTerms, messages,
      application: phase === 'open' ? null : { consultant: cookingTerms.consultant, materials: cookingMaterials.map(material => material.id) }
    };
  }

  function advance({ action, message, nonce }) {
    if (action === 'message') {
      if (phase === 'open') return null;
      if (messages.some(item => item.nonce === nonce)) return read();
      messages.push({ author: 'consultant', text: message, nonce }, {
        author: 'manufacturer',
        text: ['收到。西班牙试点请在试做记录里标出土豆软化和转入平底锅的两个节点，其他事项可对照项目单。',
          'Got it. Please mark the potato-softening and transfer-to-pan checkpoints in your test record. The project terms cover the rest.']
      });
      return read();
    }
    if (action === 'apply' && phase === 'open') phase = 'offered';
    else if (action === 'accept' && phase === 'offered') {
      phase = 'accepted';
      order = {
        id: 'LOC-' + randomUUID().slice(0, 8).toUpperCase(),
        agreedAt: now().toISOString(),
        ...cookingTerms
      };
    } else if (!(action === 'apply' && phase !== 'open' || action === 'accept' && phase === 'accepted')) {
      return null;
    }
    return read();
  }

  return { read, advance };
}
