import { visitMessage } from './public/visit-message.js';

export function visitRecipient(factory, hasSender) {
  const email = factory.contact?.trim() || '';
  const domain = email.split('@').at(-1).toLowerCase();
  const demo = /(?:^|\.)(?:example|invalid|test|localhost)$/.test(domain)
    || /(?:^|\.)example\.(?:com|net|org)$/.test(domain);
  if (demo) return { channel: 'demo' };
  if (hasSender && /^[^\s@,;<>]+@[a-z\d-]+(?:\.[a-z\d-]+)+$/i.test(email)) {
    return { channel: 'email', email };
  }
  return { channel: 'unavailable' };
}

export function createVisitMailer({ apiKey, from, replyTo, fetcher = fetch }) {
  if (!apiKey || !from || !replyTo) return null;
  return async plan => {
    const recipients = plan.stops.filter(stop => stop.channel === 'email');
    const messages = recipients.map(stop => ({ from, to: [stop.email], reply_to: replyTo, ...visitMessage(stop, plan) }));
    try {
      const response = await fetcher('https://api.resend.com/emails/batch', {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json',
          'Idempotency-Key': 'factory-visit-' + plan.id
        },
        body: JSON.stringify(messages),
        signal: AbortSignal.timeout(12_000)
      });
      if (!response.ok) return response.status >= 500 || response.status === 409 || response.status === 429 ? 'unknown' : 'failed';
      const { data } = await response.json();
      return Array.isArray(data) && data.length === recipients.length
        && data.every(item => typeof item?.id === 'string' && item.id) ? 'submitted' : 'unknown';
    } catch {
      return 'unknown';
    }
  };
}
