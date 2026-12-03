// Profile a disposable Proteus instance from outside its main process. The only
// continuous in-process probe is the event-loop histogram. Enumerating processes
// inside the workload can itself introduce the pauses this fixture looks for.
import assert from 'node:assert/strict';
import path from 'node:path';
import os from 'node:os';
import {parseArgs} from 'node:util';
import {setTimeout as delay} from 'node:timers/promises';
import { _electron as electron } from 'playwright';
import {sidebarFixture} from './preview-sidebar-fixture.mjs';
import {seedSubagentReader, exerciseSubagentReader} from './subagent-reader-workload.mjs';

const {values} = parseArgs({options: {
  source: {type: 'string'}, executable: {type: 'string'},
  'idle-seconds': {type: 'string', default: '60'},
  notifications: {type: 'boolean'}, agents: {type: 'boolean'}, assert: {type: 'boolean'}
}});
assert.ok(!(values.source && values.executable), 'Choose either a checkout or a packaged executable.');
const idleSeconds = Number(values['idle-seconds']);
assert.ok(Number.isInteger(idleSeconds) && idleSeconds >= 10, 'Measure at least ten seconds of idle time.');
const round = n => Math.round(n * 100) / 100;

function summarizeProcesses(before, after, elapsedSeconds) {
  const key = row => row.pid + '/' + row.created;
  const initial = new Map(before.map(row => [key(row), row]));
  const final = new Set(after.map(key));
  const residentMiB = rows => round(rows.reduce((sum, row) => sum + row.workingKiB, 0) / 1024);
  const surviving = after.filter(row => initial.has(key(row)));
  const cpu = surviving.every(row => Number.isFinite(row.cpu) && Number.isFinite(initial.get(key(row)).cpu))
    ? round(100 * surviving.reduce((sum, row) => sum + row.cpu - initial.get(key(row)).cpu, 0) / elapsedSeconds)
    : null;
  return {
    // A short-lived helper may exit between endpoints. The separate main CPU
    // counter covers its entire interval, including main-process child setup.
    survivingProcessesCpuPctOfOneCore: cpu,
    workingSetStartMiB: residentMiB(before), workingSetEndMiB: residentMiB(after),
    processesAtStart: before.length, processesAtEnd: after.length,
    startedByEnd: after.filter(row => !initial.has(key(row))).map(row => row.type),
    goneByEnd: before.filter(row => !final.has(key(row))).map(row => row.type),
  };
}

async function snapshot(application) {
  return application.evaluate(({app, BrowserWindow, webContents}) => ({
    processes: app.getAppMetrics().map(row => ({
      pid: row.pid, created: row.creationTime, type: row.type,
      cpu: row.cpu.cumulativeCPUUsage, workingKiB: row.memory.workingSetSize
    })),
    windows: BrowserWindow.getAllWindows().length,
    contents: webContents.getAllWebContents().length,
    mainRssMiB: Math.round(process.memoryUsage.rss() / 1048576)
  }));
}

async function measure(application, name, workload) {
  const loadBefore = os.loadavg()[0];
  const before = await snapshot(application);
  await application.evaluate(() => {
    const {monitorEventLoopDelay} = process.mainModule.require('node:perf_hooks');
    const histogram = monitorEventLoopDelay({resolution: 10});
    histogram.enable();
    globalThis.__proteusFeatureProfile = {histogram, cpu: process.cpuUsage(),
      utilization: performance.eventLoopUtilization(), start: performance.now()};
  });
  await workload();
  const main = await application.evaluate(() => {
    const {histogram, cpu, utilization, start} = globalThis.__proteusFeatureProfile;
    histogram.disable();
    delete globalThis.__proteusFeatureProfile;
    const elapsedMs = performance.now() - start;
    const used = process.cpuUsage(cpu);
    const loop = performance.eventLoopUtilization(utilization);
    return {elapsedMs, mainCpuPctOfOneCore: 100 * (used.user + used.system) / (elapsedMs * 1000),
      ...(loop.active + loop.idle > 0 ? {mainLoopActivePct: 100 * loop.utilization} : {}),
      mainLoopP99Ms: histogram.percentile(99) / 1e6, mainLoopMaxMs: histogram.max / 1e6};
  });
  const after = await snapshot(application);
  console.error(`${name}: ${round(main.elapsedMs)} ms elapsed, ${round(main.mainLoopMaxMs)} ms longest main-loop delay`);
  return {
    name, hostLoad1m: [round(loadBefore),round(os.loadavg()[0])],
    ...Object.fromEntries(Object.entries(main).map(([k,v]) => [k, round(v)])),
    ...summarizeProcesses(before.processes, after.processes, main.elapsedMs / 1000),
    mainRssStartMiB: before.mainRssMiB, mainRssEndMiB: after.mainRssMiB,
    windows: [before.windows, after.windows], webContents: [before.contents, after.contents]
  };
}

const fixture = await sidebarFixture();
let application;
try {
  if (values.agents) seedSubagentReader(fixture);
  application = await electron.launch({
    ...(values.executable ? {executablePath: path.resolve(values.executable)} : {}),
    args: [...(values.executable ? [] : [path.resolve(values.source || '.')]),
      '--use-mock-keychain', '--user-data-dir=' + fixture.locations.userData],
    env: {...process.env, PROTEUS_DESKTOP_PREVIEW: '1', PROTEUS_PREVIEW_AUTH: 'none',
      PROTEUS_PREVIEW_HOME: fixture.locations.root, PROTEUS_HOME: fixture.locations.home,
      CODEX_HOME: fixture.auth, PORT: '0'}
  });
  const host = await application.firstWindow();
  const home = host.locator('#sidebar [data-page=home]').first();
  const chats = host.locator('#sidebar [data-page=runs]').first();
  await home.click();
  await delay(10000);
  const build = await application.evaluate(({app}) => ({
    version: app.getVersion(), electron: process.versions.electron,
    arch: process.arch, platform: process.platform
  }));
  const phases = [];
  phases.push(await measure(application, 'Home idle', () => delay(idleSeconds * 1000)));
  phases.push(await measure(application, 'Open Chats and return Home 12 times', async () => {
    for (let i = 0; i < 12; i++) {
      await chats.click();
      await host.locator('.chat-index-row').first().waitFor();
      await home.click();
    }
  }));
  if (values.notifications) {
    const toggle = host.locator('#app-notifications');
    await application.evaluate(({app,BrowserWindow}) => {
      app.focus({steal:true});
      BrowserWindow.getAllWindows().find(window=>!window.getParentWindow())?.focus();
    });
    phases.push(await measure(application, 'Open and dismiss Notifications on Home 12 times', async () => {
      for (let i = 0; i < 12; i++) {
        await toggle.click();
        await host.getByRole('dialog',{name:'Notifications'}).waitFor();
        await host.locator('#app-notifications[aria-expanded=true]').waitFor();
        await home.click();
        await host.locator('#app-notifications[aria-expanded=false]').waitFor();
      }
    }));
    const browserTab = await application.evaluate(async ({app},{url,parentId})=>{
      const owner=process.mainModule.require(app.getAppPath()+'/desktop/main.cjs').getBrowser();
      const tab=await owner.create(url,null,null,{parentId});
      owner.actions.send({type:'select-tab',info:tab});
      return tab.id;
    },{url:fixture.origin+'/panel-profile',parentId:fixture.parentId});
    try {
      const ready=await application.evaluate(async ({app},id)=>{
        const owner=process.mainModule.require(app.getAppPath()+'/desktop/main.cjs').getBrowser();
        for(let i=0;i<100;i++){
          const view=owner.get(id).view;
          if(view?.getVisible()&&!view.webContents.isLoading())return true;
          await new Promise(resolve=>setTimeout(resolve,50));
        }
        return false;
      },browserTab);
      assert.ok(ready,'Native page must be visible for the over-browser measurement.');
      phases.push(await measure(application,'Open and dismiss Notifications above a native page six times',async()=>{
        for(let i=0;i<6;i++){
          const opening=application.waitForEvent('window');
          await toggle.click();
          const panel=await opening;
          await panel.getByRole('dialog',{name:'Notifications'}).waitFor();
          await panel.keyboard.press('Escape').catch(error=>{
            if(!/Target page, context or browser has been closed/.test(error.message))throw error;
          });
          await host.locator('#app-notifications[aria-expanded=false]').waitFor();
        }
      }));
    } finally {
      await application.evaluate(async ({app},id)=>{
        const owner=process.mainModule.require(app.getAppPath()+'/desktop/main.cjs').getBrowser();
        await owner.close(id);
      },browserTab);
      await home.click();
    }
  }
  if (values.agents) {
    await chats.click();
    await host.locator(`[data-chat-index$=":${fixture.user[0].id}"]`).click();
    await host.locator('.subagent-toggle').click();
    await host.locator('.subagent-transcript [data-key=e88] strong').waitFor();
    let idleReads = 0;
    const countAgentReads = request => {
      if (new URL(request.url()).pathname === '/api/subagents') idleReads++;
    };
    host.on('request', countAgentReads);
    const idleReader = await measure(application, 'Running agent reader open without incoming messages', () => delay(idleSeconds * 1000));
    host.off('request', countAgentReads);
    phases.push({...idleReader, transcriptReads: idleReads});
    await host.getByRole('button', {name: 'Parent conversation', exact: true}).click();
    await home.click();
    phases.push(await measure(application, 'Read agent progress, update, page back and jump to latest',
      () => exerciseSubagentReader(application,host,fixture)));
  }
  phases.push(await measure(application, 'Home idle after interaction', () => delay(idleSeconds * 1000)));
  console.log(JSON.stringify({build, hostCpus:os.cpus().length, idleSeconds, synthetic: true, phases}, null, 2));
  if (values.assert) {
    const last = phases.at(-1);
    assert.equal(last.windows.at(-1), phases[0].windows[0], 'Auxiliary window remained open after dismissal.');
    assert.equal(last.webContents.at(-1), phases[0].webContents[0], 'Page or auxiliary renderer remained open after dismissal.');
    for (const phase of phases) {
      if ('transcriptReads' in phase) assert.equal(phase.transcriptReads, 0, 'An idle reader fetched the unchanged transcript again.');
      assert.ok(phase.mainLoopMaxMs < 100, phase.name + ' exceeded the release main-loop limit.');
    }
  }
} finally {
  try { await application?.close(); } finally { await fixture.cleanup(); }
}
