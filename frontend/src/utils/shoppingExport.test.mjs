import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBringDeeplink,
  formatShoppingListAsText,
  isPubliclyReachableOrigin,
} from './shoppingExport.js';

describe('shoppingExport', () => {
  describe('buildBringDeeplink', () => {
    it('builds Bring! deeplink with source=web and quantity parameters', () => {
      const exportUrl = 'https://rezeptbuch.example.com/api/shopping/bring-export';
      const deeplink = buildBringDeeplink(exportUrl);
      const parsed = new URL(deeplink);

      assert.equal(parsed.origin, 'https://api.getbring.com');
      assert.equal(parsed.pathname, '/rest/bringrecipes/deeplink');
      assert.equal(parsed.searchParams.get('url'), exportUrl);
      assert.equal(parsed.searchParams.get('source'), 'web');
      assert.equal(parsed.searchParams.get('baseQuantity'), '1');
      assert.equal(parsed.searchParams.get('requestedQuantity'), '1');
      assert.equal(
        deeplink,
        `https://api.getbring.com/rest/bringrecipes/deeplink?url=${encodeURIComponent(
          exportUrl
        )}&source=web&baseQuantity=1&requestedQuantity=1`
      );
    });
  });

  describe('isPubliclyReachableOrigin', () => {
    it('rejects empty, invalid, and non-http(s) origins', () => {
      assert.equal(isPubliclyReachableOrigin(''), false);
      assert.equal(isPubliclyReachableOrigin(null), false);
      assert.equal(isPubliclyReachableOrigin('not-a-url'), false);
      assert.equal(isPubliclyReachableOrigin('ftp://rezeptbuch.example.com'), false);
    });

    it('rejects localhost, loopback, local domains, and private network ranges', () => {
      const nonPublic = [
        'http://localhost:8080',
        'https://localhost',
        'http://app.localhost:3000',
        'http://127.0.0.1:8080',
        'http://127.0.1.1',
        'http://0.0.0.0:8080',
        'http://[::1]:8080',
        'http://rezeptbuch.local',
        'http://service.internal',
        'http://backend:3000',
        'http://192.168.1.42:8080',
        'http://10.0.0.5:8080',
        'http://169.254.169.254',
        'http://172.16.0.1:8080',
        'http://172.31.255.254',
        'http://[::ffff:192.168.1.1]',
        'http://[::ffff:127.0.0.1]',
      ];
      for (const origin of nonPublic) {
        assert.equal(isPubliclyReachableOrigin(origin), false, `expected false for ${origin}`);
      }
    });

    it('accepts publicly reachable http/https origins', () => {
      const publicOrigins = [
        'https://rezeptbuch.example.com',
        'http://rezeptbuch.example.com:8080',
        'https://172.15.0.1',
        'https://172.32.0.1',
        'https://8.8.8.8',
        'http://[::ffff:8.8.8.8]',
      ];
      for (const origin of publicOrigins) {
        assert.equal(isPubliclyReachableOrigin(origin), true, `expected true for ${origin}`);
      }
    });
  });

  describe('formatShoppingListAsText', () => {
    it('formats open items and omits checked items', () => {
      const text = formatShoppingListAsText([
        { name: 'Kartoffeln', amount: 550, unit: 'g', note: 'Bio festkochend', checked: false },
        { name: 'Zwiebel', amount: 2, unit: 'Stk.', note: 'Benötigt: 2 Stk.', checked: false },
        { name: 'Milch', amount: 1, unit: 'l', checked: true },
      ]);
      assert.equal(
        text,
        'Einkaufsliste:\n- 550 g Kartoffeln (Bio festkochend)\n- 2 Stk. Zwiebel'
      );
    });

    it('returns empty placeholder when no open items exist', () => {
      assert.equal(formatShoppingListAsText([]), 'Einkaufsliste (leer)');
      assert.equal(formatShoppingListAsText([{ name: 'Milch', checked: true }]), 'Einkaufsliste (leer)');
    });
  });
});
