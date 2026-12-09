import test from 'node:test';
import assert from 'node:assert/strict';
import {start, callback} from '../functions/api/customer/_google.js';

const origin = 'https://preview.example.test';
const env = {CUSTOMER_AUTH_ENABLED:'true', CUSTOMER_AUTH_ORIGIN:origin, GOOGLE_CLIENT_ID:'synthetic', GOOGLE_CLIENT_SECRET:'synthetic', DB:{}};
for (const [name, overrides, url] of [
  ['disabled', {CUSTOMER_AUTH_ENABLED:'false'}, origin],
  ['missing flag', {CUSTOMER_AUTH_ENABLED:undefined}, origin],
  ['missing database', {DB:undefined}, origin],
  ['missing secret', {GOOGLE_CLIENT_SECRET:undefined}, origin],
  ['wrong origin', {}, 'https://other.example.test'],
  ['insecure configured origin', {CUSTOMER_AUTH_ORIGIN:'http://preview.example.test'}, 'http://preview.example.test'],
]) {
  test('OAuth fails closed: '+name, async () => {
    const request = new Request(url+'/api/customer/callback');
    const config = {...env,...overrides};
    const a = await start(request,config);
    const b = await callback(request,config,()=>{throw new Error('unexpected network call');});
    for (const response of [a,b]) {
      assert.equal(response.status,503);
      assert.equal(response.headers.get('Cache-Control'),'no-store');
      assert.equal(response.headers.get('Set-Cookie'),null);
    }
  });
}
