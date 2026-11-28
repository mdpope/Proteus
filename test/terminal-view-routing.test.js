import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

test('workspace terminal aliases receive live events and dispose by their actual view identity',()=>{
  let listener;
  const sandbox={window:{desktop:{onTerminal:callback=>{listener=callback;return ()=>{};}}},cancelAnimationFrame(){}};
  vm.createContext(sandbox);
  const source=fs.readFileSync(new URL('../public/features/tools/terminals.js',import.meta.url),'utf8').replace(/^import .*;\r?\n/gm,'').replaceAll('export ','');
  vm.runInContext(source+'\nglobalThis.routing={views,initTerminals,disposeTerminalUi};',sandbox);
  const {views,initTerminals,disposeTerminalUi}=sandbox.routing;
  initTerminals({});
  const output=[],disposed=[];
  const status={textContent:''};
  const view={id:'workspace:local:one:terminal:shell',tab:{terminal:{id:'shell'}},loading:false,host:{querySelector:selector=>selector==='[data-terminal-share]'?null:status},readOutput(){output.push(this.outputDirty);},output:{dispose:()=>disposed.push('output')},term:{dispose:()=>disposed.push('term')},resize:{disconnect:()=>disposed.push('resize')}};
  views.set(view.id,view);
  const remote={...view,id:'workspace:remote:one:terminal:shell',tab:{terminal:{id:'shell'},hostId:'remote'},readOutput:()=>assert.fail('remote identity must not receive local events')};
  views.set(remote.id,remote);
  listener({type:'output',ids:['shell']});
  listener({type:'output',ids:['another-shell']});
  assert.deepEqual(output,[true]);
  listener({id:'shell',type:'exit',session:{status:'exited',exitCode:0}});
  assert.equal(view.session.exitCode,0);
  disposeTerminalUi(view.id);
  assert.equal(views.has(view.id),false);
  assert.equal(views.has(remote.id),true);
  assert.deepEqual(disposed,['resize','output','term']);
});
