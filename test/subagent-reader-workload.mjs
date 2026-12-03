import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

export function seedSubagentReader(fixture) {
  const runFile = path.join(fixture.locations.home, 'runs', fixture.user[0].id + '.json');
  const run = JSON.parse(fs.readFileSync(runFile));
  run.subagents = [syntheticAgent()];
  fs.writeFileSync(runFile,JSON.stringify(run));
}

export function syntheticAgent() {
  const events = Array.from({length: 90}, (_, i) => ({
    at: new Date(1800000000000 + 1000 * i).toISOString(), sequence: i + 1,
    role: i % 3 === 0 ? 'tool' : i % 3 === 1 ? 'assistant' : 'user',
    text: i % 3 === 0 ? Array.from({length:120}, (_,n) => 'synthetic output ' + n).join('\n') :
      '**Progress ' + i + '** with `inline code`\n\nA second paragraph.'
  }));
  return {id:'fixture-agent',provider: 'copilot', name:'Reader fixture',
    status:'running',task:'Review a synthetic change.',events,eventStart:0,eventCount:events.length};
}

export async function exerciseSubagentReader(application, host, fixture) {
  await host.locator('#sidebar [data-page=runs]').first().click();
  await host.locator(`[data-chat-index$=":${fixture.user[0].id}"]`).click();
  await verifyAgentReader(host, sequence => application.evaluate(({app},{id,sequence})=>{
    const service=process.mainModule.require(app.getAppPath()+'/desktop/main.cjs').getService();
    const run=service.engine.getRun(id),child=run.subagents[0];
    child.events.push({role:'assistant',sequence,at:new Date().toISOString(),text:'**Newest progress**'});
    child.eventCount++;if(sequence===92)child.status='completed';service.engine.emit('change',run,{});
  },{id:fixture.user[0].id,sequence}));
  await host.locator('#followup').waitFor();
  await host.locator('#sidebar [data-page=home]').first().click();
}

export async function verifyAgentReader(host, update) {
  await host.locator('.subagent-toggle').click();
  const pane = host.locator('.subagent-transcript'), latest = host.getByRole('button',{name:'Jump to latest agent message'});
  await pane.locator('[data-key=e88] strong').waitFor();
  assert.equal(await pane.locator('[data-key=e88] code').innerText(),'inline code');
  const bottom = () => pane.evaluate(n => n.scrollHeight - n.clientHeight - n.scrollTop);
  assert.ok(await bottom() < 3,'Open a child at its latest message.');
  const tool = pane.locator('details[data-key=e84]');
  assert.equal(await tool.locator('pre').textContent(),'');
  await tool.locator('summary').click();
  await host.waitForFunction(() => document.querySelector('[data-key=e84] pre')?.textContent.includes('synthetic output 119'));
  assert.equal(await tool.locator('pre').evaluate(n=>n.scrollHeight > n.clientHeight + 2),false,'Expanded output must use the transcript scrollbar.');
  await pane.evaluate(n=>{n.dataset.identity='stable';n.scrollTop=n.scrollHeight*.4;n.dispatchEvent(new Event('scroll'));});
  const anchor = () => pane.evaluate(n => {
    const top=n.getBoundingClientRect().top;
    const row=[...n.querySelectorAll('[data-key]')].find(e=>e.getBoundingClientRect().bottom>top);
    return {key:row?.dataset.key, offset:row?.getBoundingClientRect().top-top};
  });
  const reading=await anchor();
  await update(91);
  await pane.locator('[data-key=e90] strong').waitFor({state:'attached'});
  assert.equal(await pane.getAttribute('data-identity'),'stable','Refresh replaced the scroller.');
  assert.equal(await tool.evaluate(n=>n.open),true);
  const verifyAnchor = async () => {
    const now=await anchor();
    assert.equal(now.key,reading.key,'Keep the same visible message.');
    assert.ok(Math.abs(now.offset-reading.offset)<4,'Keep the reader at the same line.');
  };
  await verifyAnchor();
  // Exercise prepend at this exact offset, without Playwright first scrolling
  // the history control into view. The action itself uses its real click handler.
  await pane.getByRole('button',{name:'Earlier agent messages'}).evaluate(n=>n.click());
  await pane.locator('[data-key=e0]').waitFor({state:'attached'});
  await verifyAnchor();
  assert.equal(await pane.locator('[data-key]').count(),91);
  await latest.click();assert.ok(await bottom()<3);
  await update(92);
  await pane.locator('[data-key=e91] strong').waitFor();
  assert.ok(await bottom()<3,'Latest must keep following subsequent updates.');
  await host.getByRole('button',{name:'Parent conversation',exact:true}).click();
}
