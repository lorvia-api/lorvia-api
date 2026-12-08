import test from 'node:test';
import assert from 'node:assert/strict';
import { menuItems, menuLanguage, menuModule } from './menu.mjs';

const id = 'e47b9a5a-af14-4afc-a15e-4c28ce7de40b';
const qr = 'dba950e6-45c4-41d3-a335-4fb7a42d8581';
const revision = '0be3048e-50d9-4242-9b22-1491b3c62ffa';
const origin = 'https://example.test';
const fixture = menuItems([{ name: 'Milcao', price_clp: 3000 }]);

function harness(key) {
  const account = { sub: 'owner' };
  const admin = { sub: 'admin' };
  const b = { id, name: 'Test', category: 'food', status: 'approved', trial_until: '2099-01-01' };
  const m = { business_id: id, qr_id: qr, revision, draft: fixture };
  const events = [], cache = new Map();
  const db = async (table, filters, method, body) => {
    if (table === 'lorvia_businesses') return filters.owner_id && filters.owner_id !== 'eq.owner' ? [] : [b];
    if (table === 'lorvia_menu_activity') { events.push(body); return null; }
    if (table === 'lorvia_menu_translations') {
      if (method === 'POST') return cache.set(body.language, body);
      return [cache.get(filters.language.slice(3))].filter(Boolean);
    }
    if (table !== 'lorvia_menus') throw Error('Unexpected query');
    if (filters.revision && filters.revision !== 'eq.' + m.revision) return [];
    if (method === 'PATCH') Object.assign(m, body);
    return [m];
  };
  const json = (res, status, data) => ({ status, data });
  const page = (res, html) => ({ status: 200, html });
  const router = menuModule({ db, json, page, readJson: req => req.body, sameOrigin: req => req.sameOrigin !== false,
    secTake: () => true, secState: () => ({}), key, model: 'test', isAdmin: user => user.sub === 'admin' });
  const privateCall = (method, suffix, who, body, sameOrigin) =>
    router.adminRoute({ method, body, sameOrigin }, {}, new URL('/api/cartas/' + id + suffix, origin), who);
  const publicCall = (path, req = {}, res = {}) => router.publicRoute({ method: 'GET', headers: {}, ...req },
    { setHeader() {}, ...res }, new URL(path, origin));
  return { account, admin, b, m, events, privateCall, publicCall };
}

test('keeps traditional names and CLP, leaves unreported details empty', () => {
  assert.equal(fixture[0].name, 'Milcao');
  assert.equal(fixture[0].price_clp, 3000);
  assert.equal(fixture[0].ingredients, '');
  assert.equal(fixture[0].allergens, '');
  assert.equal(menuItems([{ name: 'Producto' }])[0].price_clp, null);
  assert.throws(() => menuItems([{ name: 'Producto', price_clp: '3000' }]));
  assert.throws(() => menuItems([{ name: 'Producto', price_clp: 1.5 }]));
});

test('extracts XLSX cells, caches reviewed translations and produces a PNG QR', async t => {
  const { zipSync, strToU8 } = await import('fflate');
  const h = harness('test-only');
  const sheetNs = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const relNs = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const packageNs = 'http://schemas.openxmlformats.org/package/2006/relationships';
  const data = Buffer.from(zipSync({
    '_rels/.rels': strToU8(`<Relationships xmlns="${packageNs}"><Relationship Id="rId1" Type="${relNs}/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
    'xl/workbook.xml': strToU8(`<workbook xmlns="${sheetNs}" xmlns:r="${relNs}"><sheets><sheet name="Carta" sheetId="1" r:id="rId1"/></sheets></workbook>`),
    'xl/_rels/workbook.xml.rels': strToU8(`<Relationships xmlns="${packageNs}"><Relationship Id="rId1" Type="${relNs}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`),
    'xl/worksheets/sheet1.xml': strToU8(`<worksheet xmlns="${sheetNs}"><dimension ref="A1:B1"/><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Milcao</t></is></c><c r="B1"><v>3000</v></c></row></sheetData></worksheet>`)
  })).toString('base64');
  let providerCalls = 0;
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    providerCalls += 1;
    const parts = JSON.parse(options.body).contents[0].parts;
    const input = JSON.parse(parts[0].text);
    if (providerCalls === 1) assert.equal(input[0].data[0][0], 'Milcao');
    const answer = providerCalls === 1 ? [{ name:'Milcao', price_clp:3000, description:'Descripción revisable' }] :
      [{ id:1, description:'Reviewed description', name:'Modified', price_clp:123 }];
    return Response.json({ candidates:[{ finishReason:'STOP', content:{ parts:[{ text:JSON.stringify(answer) }] } }],
      usageMetadata:{ promptTokenCount:100, candidatesTokenCount:20 } });
  });
  const extracted = await h.privateCall('POST', '/extraer', h.account, { name:'carta.xlsx', data });
  assert.equal(extracted.status, 200);
  assert.equal(extracted.data.items[0].price_clp, 3000);
  await h.privateCall('PUT', '', h.account, { revision, items:extracted.data.items, attachment:{ name:'carta.xlsx', data } });
  await h.privateCall('POST', '/publicar', h.admin, { revision:h.m.revision, reviewed:true });
  const uri = '/api/carta/' + qr;
  const translated = await h.publicCall(uri + '?lang=en');
  assert.equal(translated.data.items[0].description, 'Reviewed description');
  assert.equal(translated.data.items[0].name, 'Milcao');
  assert.equal(translated.data.items[0].price_clp, 3000);
  await h.publicCall(uri + '?lang=en-US');
  assert.equal(providerCalls, 2);
  const png = await h.publicCall(uri + '/qr.png', {}, {
    writeHead(status) { assert.equal(status, 200); },
    end(bytes) { return bytes; }
  });
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
});

test('canonicalizes browser locales and preserves language scripts', () => {
  assert.equal(menuLanguage('es-CL'), 'es');
  assert.equal(menuLanguage('pt-BR'), 'pt');
  assert.equal(menuLanguage('zh-Hant-TW'), 'zh-Hant');
  assert.equal(menuLanguage('bad input'), 'es');
});

test('publication requires review and authorization, keeps the QR stable across price updates', async () => {
  const { account, admin, b, m, events, privateCall, publicCall } = harness();
  const url = '/api/carta/' + qr;
  assert.equal((await publicCall(url)).status, 404);
  assert.equal((await privateCall('GET', '', { sub:'unrelated' })).status, 404);
  assert.equal((await privateCall('POST', '/publicar', account, { revision, reviewed:true })).status, 403);
  assert.equal((await privateCall('POST', '/publicar', admin, { revision, reviewed:false })).status, 409);
  assert.equal((await privateCall('POST', '/publicar', admin, { revision, reviewed:true }, false)).status, 403);
  assert.equal((await privateCall('POST', '/publicar', admin, { revision, reviewed:true })).data.url, '/carta/' + qr);
  const update = await privateCall('PUT', '', account, { revision, items: [{ name:'Milcao', price_clp:3500 }] });
  assert.equal(update.status, 200);
  assert.equal((await publicCall(url)).data.items[0].price_clp, 3000);
  assert.equal((await privateCall('POST', '/publicar', admin, { revision, reviewed:true })).status, 409);
  assert.equal((await privateCall('POST', '/publicar', admin, { revision:m.revision, reviewed:true })).data.url, '/carta/' + qr);
  assert.equal((await publicCall(url)).data.items[0].price_clp, 3500);
  assert.equal((await publicCall('/carta/' + qr)).status, 200);
  assert.equal(events.filter(event => event.event === 'qr_open').length, 1);
  b.status = 'suspended';
  assert.equal((await publicCall(url)).status, 404);
});
