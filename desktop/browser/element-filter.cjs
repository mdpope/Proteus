const {ipcMain}=require('electron');
const {randomUUID}=require('node:crypto');
const fs=require('node:fs');
const path=require('node:path');
const {atomicRename}=require('../../src/shared/atomic-rename.cjs');
const {openBrowserPageMenu}=require('./browser-page-menu.cjs');
const {createPicker}=require('./element-filter-preload.cjs');
const {pointInFrame}=require('./lookup.cjs');

const channel='proteus:element-filter';
const validSelector=value=>typeof value==='string'&&/^[a-z][a-z0-9-]{0,49}(?:[.#][A-Za-z][\w-]{2,79}|\[data-(?:testid|component|qa)=[A-Za-z][\w-]{2,79}\])$/.test(value)&&
  !/^(?:html|body|head|script|style|link|meta)[.#\[]/.test(value);

function origin(url){
  try{
    const parsed=new URL(url);
    return ['https:','http:'].includes(parsed.protocol)?parsed.origin:null;
  }catch{return null;}
}

// Sandboxed subframes can lack a guest preload. Run only this DOM operation
// in the exact frame, with no privileged bridge or account data in that world.
function insertFrameRules(selectors){
  const selector=selectors.join(','),changed=new Map();
  function hide(element){
    if(!element.style||changed.has(element))return;
    const value=element.style.getPropertyValue('display'),priority=element.style.getPropertyPriority('display');
    changed.set(element,[value,priority]);element.style.setProperty('display','none','important');
  }
  document.querySelectorAll(selector).forEach(hide);
  const observer=new MutationObserver(records=>{
    for(const record of records)for(const node of record.addedNodes)if(node instanceof Element){
      if(node.matches(selector))hide(node);
      node.querySelectorAll(selector).forEach(hide);
    }
    for(const element of changed.keys())if(!element.isConnected)changed.delete(element);
  });
  observer.observe(document.documentElement,{subtree:true,childList:true});
  return ()=>{
    observer.disconnect();
    for(const [element,[value,priority]] of changed){
      if(element.style.getPropertyValue('display')!=='none'||element.style.getPropertyPriority('display')!=='important')continue;
      if(value)element.style.setProperty('display',value,priority);else element.style.removeProperty('display');
    }
  };
}

class ElementFilter {
  constructor(browser,home){
    this.browser=browser;
    this.file=path.join(home,'element-filters.json');
    this.undo=new WeakMap();
    this.frameKeys=new WeakMap();
    this.pending=new Map();
    this.rules=[];
    try{
      const raw=fs.readFileSync(this.file,'utf8');
      const {schemaVersion,rules}=JSON.parse(raw);
      if(raw.length>1024*1024||schemaVersion!==1||!Array.isArray(rules)||rules.length>2000||
        rules.some(rule=>!rule.id||!rule.partition||origin(rule.site)!==rule.site||origin(rule.frame)!==rule.frame||!validSelector(rule.selector)))throw Error('Saved element filters need review.');
      this.rules=rules;
    }catch(error){if(error.code!=='ENOENT')this.loadError='Saved element filters could not be loaded.';}
    this.receiver=(event,message)=>{
      const pending=this.pending.get(message?.id);
      if(pending&&event.sender===pending.wc&&event.senderFrame===pending.frame)pending.finish(message.value);
    };
    ipcMain.on(channel,this.receiver);
    ipcMain.handle(channel,event=>this.frameRules(this.browser.tabForContents(event.sender),event.senderFrame));
  }

  scope(tab,frame){
    const wc=tab?.view?.webContents;
    if(!wc||wc.isDestroyed()||!frame||frame.detached||!this.browser.profileAvailable(tab)||
      !wc.mainFrame.framesInSubtree.includes(frame))return null;
    const site=origin(wc.getURL()),source=origin(frame.url);
    if(!site||!source||[site,source].includes(this.browser.appOrigin))return null;
    return {partition:this.browser.partitionName(tab.profileId),site,frame:source};
  }

  frameRules(tab,frame){
    const scope=this.scope(tab,frame);
    const protection=tab&&this.browser.protection(tab);
    const enabled=!!scope&&protection.enabled&&!protection.paused;
    const selectors=enabled&&!tab.incognito?this.rules.filter(rule=>rule.enabled&&
      rule.partition===scope.partition&&rule.site===scope.site&&rule.frame===scope.frame).map(rule=>rule.selector):[];
    const foxNewsRecovery=enabled&&frame===tab.view.webContents.mainFrame&&
      ['foxnews.com','www.foxnews.com'].includes(new URL(scope.site).hostname);
    return {enabled,selectors,foxNewsRecovery};
  }

  refresh(tab){
    const wc=tab?.view?.webContents;
    if(!wc||wc.isDestroyed())return;
    for(const frame of wc.mainFrame.framesInSubtree)this.refreshFrame(tab,frame);
  }

  refreshFrame(tab,frame){
    if(!frame||frame.detached)return;
    const wc=tab.view?.webContents;
    if(!wc||wc.isDestroyed())return;
    const value=this.frameRules(tab,frame);
    if(frame===wc.mainFrame){
      try{frame.send(channel,{action:'rules',value});}catch{/* The frame navigated. */}
    }else if(this.scope(tab,frame)&&(value.selectors.length||this.frameKeys.has(frame))){
      void this.frameCall(frame,'rules',{value});
    }
  }

  frameCall(frame,action,value){
    let key=this.frameKeys.get(frame);
    if(!key){key='proteusElementFilter'+randomUUID();this.frameKeys.set(frame,key);}
    const script=`(()=>{const key=${JSON.stringify(key)};
      const command=window[key]||Object.defineProperty(window,key,{value:(${createPicker.toString()})(${insertFrameRules.toString()},false)})[key];
      return command(${JSON.stringify({action,...value})});
    })()`;
    let timer;
    return Promise.race([frame.executeJavaScript(script).catch(()=>null),new Promise(resolve=>{timer=setTimeout(()=>resolve(null),450);})]).finally(()=>clearTimeout(timer));
  }

  refreshPartition(partition){
    for(const tab of this.browser.tabs.values()){
      if(!tab.incognito&&this.browser.profileAvailable(tab)&&this.browser.partitionName(tab.profileId)===partition)this.refresh(tab);
    }
  }

  persist(next){
    if(this.loadError)throw Error(this.loadError);
    const temporary=this.file+'.'+randomUUID()+'.tmp';
    try{
      fs.writeFileSync(temporary,JSON.stringify({schemaVersion:1,rules:next})+'\n',{mode:0o600,flag:'wx'});
      atomicRename(temporary,this.file);
      this.rules=next;
    }finally{if(fs.existsSync(temporary))fs.unlinkSync(temporary);}
  }

  change(partition,action,id,enabled){
    const rule=this.rules.find(row=>row.partition===partition&&row.id===id);
    if(!rule)throw Error('This element filter is unavailable. Refresh the list.');
    this.persist(action==='remove'?this.rules.filter(row=>row!==rule):
      this.rules.map(row=>row===rule?{...rule,enabled:enabled===true}:row));
    this.refreshPartition(partition);
  }

  command({action,profileId='default',id,enabled}){
    if(this.loadError)throw Error(this.loadError);
    if(this.browser.incognito.has(profileId)||!this.browser.profileAvailable({profileId}))throw Error('Choose an available browser profile.');
    const partition=this.browser.partitionName(profileId);
    if(action==='element-filters-remove'||action==='element-filters-enable')this.change(partition,action.split('-').at(-1),id,enabled);
    else for(const tab of this.browser.tabs.values())if(tab.profileId===profileId)this.refresh(tab);
    return this.rules.filter(row=>row.partition===partition).map(({partition:_partition,...rule})=>rule);
  }

  call(wc,frame,action,value={}){
    if(wc.isDestroyed()||frame.detached)return Promise.resolve(null);
    if(frame!==wc.mainFrame)return this.frameCall(frame,action,value);
    return new Promise(resolve=>{
      const id=randomUUID();
      const finish=result=>{clearTimeout(timer);this.pending.delete(id);resolve(result);};
      const timer=setTimeout(()=>finish(null),450);
      this.pending.set(id,{wc,frame,finish});
      try{frame.send(channel,{id,action,...value});}catch{finish(null);}
    });
  }

  async capture(tab,frame,x,y){
    const scope=this.scope(tab,frame);
    if(!scope||!this.frameRules(tab,frame).enabled||!Number.isFinite(x)||!Number.isFinite(y))return null;
    const wc=tab.view.webContents,session=randomUUID();
    const zoom=wc.getZoomFactor();
    let point={x:x/zoom,y:y/zoom};
    if(frame!==wc.mainFrame){
      try{point=await pointInFrame(wc,point.x,point.y,frame);}catch{return null;}
      if(!point)return null;
    }
    const selected=await this.call(wc,frame,'capture',{session,x:point.x,y:point.y});
    return selected?{scope,session,frame,wc}:null;
  }

  async edit(tab,hit,parent,position,palette={}){
    const {wc,frame,session,scope}=hit;
    const valid=()=>!parent.isDestroyed()&&JSON.stringify(this.scope(tab,frame))===JSON.stringify(scope)&&this.frameRules(tab,frame).enabled;
    const controller=new AbortController();
    const close=()=>controller.abort();
    const navigation=details=>{if(details.isMainFrame||details.frame===frame||details.frameProcessId===frame.processId&&details.frameRoutingId===frame.routingId)close();};
    wc.on('did-start-navigation',navigation);wc.once('destroyed',close);
    try{
      let selected=await this.call(wc,frame,'highlight',{session});
      while(valid()&&!controller.signal.aborted&&selected){
        const canSave=!tab.incognito&&!this.loadError&&validSelector(selected.selector)&&selected.matches>0&&selected.matches<=100;
        const count=canSave?selected.matches:1;
        const summary=canSave?count+(count===1?' matching element':' matching elements'):'Selected element · Hide once available';
        const pick=await openBrowserPageMenu({parent,...position,align:'left',title:'Block this element',valid,signal:controller.signal,
          colors:{background:palette.menu||palette.panel,text:palette.menuText||palette.text,border:palette.menuBorder||palette.border,
            hover:palette.menuHover||palette.hover,accent:palette.menuAccent||palette.accent},
          items:[
            {id:'summary',label:summary,enabled:false},
            {id:'larger',label:'Select enclosing element',enabled:selected.larger},
            {id:'smaller',label:'Select inner element',enabled:selected.smaller},
            {id:'preview',label:selected.preview?'Show element again':'Preview hiding '+(count>1?count+' elements':'element')},
            {id:'once',label:'Hide once'},
            {id:'save',label:'Save for this site',enabled:canSave},
            {id:'cancel',label:'Cancel'},
          ]});
        if(!pick||pick==='cancel'||!valid()||controller.signal.aborted)break;
        if(pick==='once'){
          const undo=randomUUID();
          if(await this.call(wc,frame,'once',{session,undo}))this.undo.set(wc,{frame,scope,undo});
          break;
        }
        if(pick==='save'){
          // The frame checks the same live target again after the user reviews the effect.
          const observed=await this.call(wc,frame,'check',{session});
          if(!valid()||controller.signal.aborted||!canSave||observed?.selector!==selected.selector||observed.matches!==count)throw Error('The selected element changed. Open the picker again.');
          const existing=this.rules.find(rule=>rule.partition===scope.partition&&rule.site===scope.site&&rule.frame===scope.frame&&rule.selector===observed.selector);
          if(!existing&&this.rules.length>=2000)throw Error('Remove an existing element filter before adding another.');
          const rule={...scope,id:existing?.id||randomUUID(),selector:observed.selector,enabled:true};
          this.persist(existing?this.rules.map(row=>row===existing?rule:row):[...this.rules,rule]);
          this.undo.set(wc,{frame,scope,rule:rule.id,prior:existing?.enabled??null});
          this.refreshPartition(scope.partition);
          break;
        }
        selected=await this.call(wc,frame,pick,{session});
      }
    }finally{
      wc.off('did-start-navigation',navigation);wc.off('destroyed',close);
      await this.call(wc,frame,'cancel',{session});
      if(valid()&&!controller.signal.aborted){parent.focus();wc.focus();}
    }
  }

  hasUndo(tab){
    const wc=tab.view?.webContents;
    const item=wc&&this.undo.get(wc);
    return item&&JSON.stringify(this.scope(tab,item.frame))===JSON.stringify(item.scope);
  }

  async undoLast(tab){
    if(!this.hasUndo(tab))return;
    const wc=tab.view.webContents,item=this.undo.get(wc);
    this.undo.delete(wc);
    if(item.rule)this.change(item.scope.partition,item.prior===null?'remove':'enable',item.rule,item.prior);
    else await this.call(wc,item.frame,'undo',{undo:item.undo});
  }

  dispose(){
    ipcMain.off(channel,this.receiver);ipcMain.removeHandler(channel);
    for(const pending of this.pending.values())pending.finish(null);
  }
}

module.exports={ElementFilter};
