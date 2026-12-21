const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');

const html = readFileSync(path.join(__dirname, '..', 'EQLogTools.html'), 'utf8');
const functions = ['itemPageCandidates', 'wikiLootObservation', 'validWikiContributionTitle', 'wikiContributionRead', 'checkWikiLoot', 'wikiLootDraft']
  .map(name => html.match(new RegExp(`(?:async )?function ${name}\\([^]*?\\n\\}`))[0]);

function fixture({ page, blocks = [], heading = true, item = true, fail = false } = {}) {
  const requests = [];
  const api = runInNewContext(`${functions.join('\n')}\n({wikiLootObservation,checkWikiLoot,wikiLootDraft})`, {
    wiki: 'https://eqlwiki.com', URL, URLSearchParams,
    inventoryItemName: name => name.replace(/\*+$/, '').trim(), itemTierSuffix: /\s+\+\d+$/,
    wikiContent: () => ({querySelector: () => item ? {} : null, querySelectorAll: () => heading ? [{textContent:'Drops From'}] : []}),
    sectionElements: section => section ? blocks.map(text => ({textContent:text,querySelector:() => null})) : [],
    fetch: async (url, options) => {
      requests.push({url, options});
      const action = url.searchParams.get('action');
      return {ok: !fail, json: async () => action === 'query' ? {query:{pages:[page]}} : {parse:{title:page.title,pageid:page.pageid,text:'html'}}};
    },
  });
  return {...api, requests};
}

test('contribution uses only item, quantity and logged zone, never a raw excerpt or manually chosen zone', () => {
  const api = fixture();
  const observation = api.wikiLootObservation({kind:'loot',name:'Short Sword +2*',quantity:2,zone:'North Qeynos',text:"You looted it from SecretName's corpse."});
  assert.equal(observation.title, 'Short Sword');
  assert.match(api.wikiLootDraft(observation), /Short Sword ×2.*North Qeynos.*not been verified/);
  assert.doesNotMatch(api.wikiLootDraft(observation), /SecretName/);
  assert.equal(api.wikiLootObservation({kind:'loot',name:'Sword',zone:'Freeport (selected manually)'}).zone, '');
  assert.equal(api.wikiLootObservation({kind:'loot',name:'Special:Bad'}), null);
  assert.equal(api.wikiLootObservation({kind:'loot',name:'Sword',text:'You looted Sword to create a different item.'}), null);
  assert.equal(api.wikiLootObservation({kind:'loot'}), null);
  assert.equal(api.wikiLootDraft({...observation,zone:'</nowiki>{{sample}}'}).match(/<\/nowiki>/g).length, 1);
});

test('read-only wiki checks handle missing pages, redirects, and populated drop sections', async () => {
  const missing = fixture({page:{title:'Some Item',ns:0,missing:true}});
  assert.equal((await missing.checkWikiLoot('some item')).state, 'missing-page');
  assert.equal(missing.requests.length, 1);
  assert.equal(missing.requests[0].url.searchParams.get('titles'), 'some item');
  assert.equal(missing.requests[0].options.credentials, 'omit');
  assert.equal(missing.requests[0].options.body, undefined);

  const page = {title:'Canonical Item',ns:0,pageid:42};
  const empty = fixture({page, blocks:['  ']});
  const result = await empty.checkWikiLoot('Old Item');
  assert.equal(result.state, 'missing-sources');
  assert.equal(result.title, 'Canonical Item');
  assert.equal(empty.requests[1].url.searchParams.get('pageid'), '42');
  assert.equal((await fixture({page, heading:false}).checkWikiLoot('Old Item')).state, 'missing-sources');
  assert.equal((await fixture({page, blocks:['A source listed in plain text']}).checkWikiLoot('Old Item')).state, 'listed');
});

test('failed lookups and non-item pages never become missing-data reports', async () => {
  const page = {title:'Example',ns:0,pageid:42};
  assert.equal((await fixture({page, item:false}).checkWikiLoot('Example')).state, 'uncertain');
  assert.equal((await fixture({page:{...page,pageprops:{disambiguation:''}}}).checkWikiLoot('Example')).state, 'uncertain');
  assert.equal((await fixture({page:{...page,ns:1}}).checkWikiLoot('Example')).state, 'uncertain');
  await assert.rejects(fixture({fail:true}).checkWikiLoot('Example'), /lookup failed/);
});
