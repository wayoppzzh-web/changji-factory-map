import assert from 'node:assert/strict';
import { test } from 'node:test';

test('switches interface and mock data while retaining user-entered text', async () => {
  const storage = new Map([['factory-map-language', 'en']]);
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) }
  });
  try {
    const { getLanguage, localize, setLanguage, t, translateError, translateValue } = await import('../public/i18n.js');
    const item = { name: '模拟厂家', en: { name: 'Demo factory' } };
    assert.equal(getLanguage(), 'en');
    assert.equal(t('units', { count: 50 }), '50 units');
    assert.equal(localize(item, 'name'), 'Demo factory');
    assert.equal(localize({ name: '手动填写的厂家' }, 'name'), '手动填写的厂家');
    assert.equal(translateValue('项目合作'), 'Partnership');
    assert.equal(translateValue('constructor'), 'constructor');
    assert.equal(translateError('请输入有效的 HTTPS 链接', 400), 'Enter a valid HTTPS link.');
    setLanguage('zh');
    assert.equal(storage.get('factory-map-language'), 'zh');
    assert.equal(t('units', { count: 50 }), '50 件');
    assert.equal(localize(item, 'name'), '模拟厂家');
  } finally {
    if (previousStorage) Object.defineProperty(globalThis, 'localStorage', previousStorage);
    else delete globalThis.localStorage;
  }
});
