import assert from 'node:assert/strict';
import {test} from 'node:test';
import {googleLookupURL,lookupDefinition,lookupLabel} from '../public/shared/ui/text-lookup.js';

test('lookup retains the full selected query while limiting the menu label',()=>{
  const text='  "Café & crème"\n'+ 'an example '.repeat(12);
  const url=new URL(googleLookupURL(text));
  assert.equal(url.origin,'https://www.google.com');
  assert.equal(url.pathname,'/search');
  assert.equal(url.searchParams.get('q'),text);
  assert.match(lookupLabel(text),/^Lookup "Café & crème" an example .*…$/);
  assert.equal(lookupLabel('lantern'),'Lookup lantern');
});

test('phrase lookup sends only the chosen phrase and keeps definition attribution',async()=>{
  const result=await lookupDefinition('ice cream',{request:async(url,options)=>{
    assert.equal(url,'https://api.dictionaryapi.dev/api/v2/entries/en/ice%20cream');
    assert.equal(options.credentials,'omit');
    assert.equal(options.referrerPolicy,'no-referrer');
    assert.equal(options.redirect,'error');
    return Response.json([{meanings:[{partOfSpeech:'noun',definitions:[{definition:'A frozen dessert.'}]}],
      sourceUrls:['https://en.wiktionary.org/wiki/ice_cream'],license:{name:'CC BY-SA 3.0',url:'https://creativecommons.org/licenses/by-sa/3.0/'}}]);
  }});
  assert.deepEqual(result,{state:'defined',part:'noun',definition:'A frozen dessert.',
    source:'https://en.wiktionary.org/wiki/ice_cream',license:'CC BY-SA 3.0',licenseURL:'https://creativecommons.org/licenses/by-sa/3.0/'});
});

test('sentences skip the dictionary and misses and offline errors differ',async()=>{
  let calls=0;
  assert.deepEqual(await lookupDefinition('Bring your lantern.',{request:()=>{calls++;}}),{state:'search'});
  assert.equal(calls,0);
  assert.deepEqual(await lookupDefinition('lantern',{request:()=>new Response(null,{status:404})}),{state:'missing'});
  assert.deepEqual(await lookupDefinition('lantern',{request:()=>{throw Error('Offline');}}),{state:'unavailable'});
});
