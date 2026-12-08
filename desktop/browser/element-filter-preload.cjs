// The owner enables this only for the top-level Fox News site with filtering
// on. Identify the wall by its copy and Admiral attribution, not its class.
function recoverFoxNewsPage(mark){
  const roots=[document.documentElement,document.body],body=document.body;
  const suppressed=new Map(),unlocked=new Map();
  let timer, walls=[];

  function repair(){
    const prompts=new Map();
    const competingLayers=[];
    for(const element of body.children){
      if(element.tagName!=='DIV')continue;
      const style=getComputedStyle(element);
      if(style.position!=='fixed')continue;
      if(style.display!=='none'&&style.visibility!=='hidden')competingLayers.push(element);
      // Both observed prompts use full-page stacking levels on direct body children.
      if(Number(style.zIndex)<2147483000||!Number.isFinite(Number(style.zIndex)))continue;
      const message=element.textContent.replace(/\s+/g,' ').trim();
      const wall=/using an ad blocker/i.test(message)&&/our journalism is supported through advertising/i.test(message)&&
        [...element.querySelectorAll('a[href]')].some(link=>/^https:\/\/(?:www\.)?getadmiral\.com(?:[/:?#]|$)/i.test(link.href));
      const notice=style.bottom==='0px'&&/you are seeing this message because ad or script blocking software is interfering with this page/i.test(message)&&
        /disable any ad or script blocking software, then reload this page/i.test(message);
      if(!wall&&!notice)continue;
      prompts.set(element,wall);
      if(style.display!=='none')suppressed.set(element,mark(element,'display','none'));
    }
    for(const [element,undo] of suppressed)if(!prompts.has(element)){undo();suppressed.delete(element);}
    walls=[...prompts].filter(([,wall])=>wall).map(([element])=>element);
    if(!walls.length){unlocked.clear();return;}
    // Leave ordinary dialogs and fixed covers in charge of their own scroll lock.
    if(roots.some(root=>root.style.getPropertyValue('overflow')!=='hidden'))return;
    for(const element of [...competingLayers,...document.querySelectorAll('dialog[open],[role="dialog"],[aria-modal="true"]')]){
      if(prompts.has(element))continue;
      const style=getComputedStyle(element),box=element.getBoundingClientRect();
      if(style.display==='none'||style.visibility==='hidden'||!box.width||!box.height)continue;
      if(element.matches('dialog,[role="dialog"],[aria-modal="true"]')||box.width>=innerWidth*.75&&box.height>=innerHeight*.7)return;
    }
    for(const root of roots){
      unlocked.set(root,root.style.getPropertyPriority('overflow'));
      root.style.removeProperty('overflow');
    }
  }

  const observer=new MutationObserver(()=>{
    if(!timer)timer=setTimeout(()=>{timer=null;repair();},50);
  });
  observer.observe(document.documentElement,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['style','class','href','open','role','aria-modal']});
  repair();
  return ()=>{
    clearTimeout(timer);
    observer.disconnect();
    if(walls.some(element=>element.isConnected&&suppressed.has(element))){
      for(const [root,priority] of unlocked)if(!root.style.getPropertyValue('overflow'))root.style.setProperty('overflow','hidden',priority);
    }
    for(const undo of suppressed.values())undo();
  };
}

function createPicker(insertRules,trackClicks=true,repairFoxNews){
  const excluded=new Set(['BODY','HTML','HEAD','SCRIPT','STYLE','LINK','META']);
  let clicked, selection, savedCleanup, siteCleanup;
  const hidden=new Map();

  if(trackClicks)window.addEventListener('contextmenu',event=>{
    if(event.isTrusted)clicked={target:event.composedPath().find(node=>node instanceof Element),x:event.clientX,y:event.clientY,at:Date.now()};
  },true);

  function candidate(element){
    return element?.isConnected&&!excluded.has(element.tagName)&&element.getRootNode()===document;
  }

  function describe(element){
    const tag=element.tagName.toLowerCase();
    const selectors=[];
    const stable=value=>/^[A-Za-z][A-Za-z0-9_-]{2,79}$/.test(value||'')&&
      !/\d{4,}|[A-Z][a-z]+[A-Z]/.test(value);
    for(const name of ['data-testid','data-component','data-qa']){
      const value=element.getAttribute(name);
      if(stable(value))selectors.push(tag+'['+name+'='+CSS.escape(value)+']');
    }
    if(stable(element.id))selectors.push(tag+'#'+CSS.escape(element.id));
    // A generated class can be a unique match today and a different element tomorrow.
    for(const value of element.classList)if(stable(value)&&/^[a-z]+(?:[-_][a-z]+)+$/.test(value))
      selectors.push(tag+'.'+CSS.escape(value));
    const selector=selectors[0]||null;
    return {label:selector||tag,selector,matches:selector?document.querySelectorAll(selector).length:1,
      larger:candidate(element.parentElement),smaller:selection.depth>0,preview:selection.preview};
  }

  function mark(element,property,value){
    const old=element.style.getPropertyValue(property), priority=element.style.getPropertyPriority(property);
    element.style.setProperty(property,value,'important');
    return ()=>{
      if(element.style.getPropertyValue(property)!==value||element.style.getPropertyPriority(property)!=='important')return;
      if(old)element.style.setProperty(property,old,priority);else element.style.removeProperty(property);
    };
  }

  function restore(){
    selection?.restore?.();
    if(selection)selection.restore=null;
  }

  function paint(){
    const element=selection.nodes[selection.depth];
    const {selector,matches}=describe(element);
    const targets=selection.preview&&selector&&matches<=100?[...document.querySelectorAll(selector)]:[element];
    const undo=targets.map(target=>mark(target,selection.preview?'display':'outline',selection.preview?'none':'3px solid rgb(40, 151, 235)'));
    selection.restore=()=>undo.forEach(reset=>reset());
  }

  function updateRules(next){
    if(next.foxNewsRecovery&&repairFoxNews)siteCleanup??=repairFoxNews(mark);
    else if(siteCleanup){siteCleanup();siteCleanup=null;}
    savedCleanup?.();savedCleanup=null;
    if(next.selectors?.length){
      // Apply only selectors produced by the picker. The owner checks their grammar again.
      savedCleanup=insertRules(next.selectors);
    }
    if(!next.enabled){restore();selection=null;for(const undo of hidden.values())undo();hidden.clear();}
  }

  function act({action,session,undo,x,y,value}){
    if(action==='rules'){updateRules(value);return true;}
    if(action==='undo'){
      hidden.get(undo)?.();hidden.delete(undo);return true;
    }
    if(action==='capture'){
      restore();selection=null;
      const sameClick=Date.now()-clicked?.at<=1500&&Math.abs(clicked.x-x)<3&&Math.abs(clicked.y-y)<3;
      const target=sameClick&&candidate(clicked.target)?clicked.target:document.elementFromPoint(x,y);
      if(!candidate(target))return null;
      selection={session,nodes:[target],depth:0,preview:false};
      return describe(target);
    }
    if(selection?.session!==session)return null;
    if(action==='cancel'){restore();selection=null;return true;}
    const element=selection.nodes[selection.depth];
    if(!candidate(element)){restore();selection=null;return null;}
    if(action==='once'){
      restore();
      if(hidden.size>=25){const first=hidden.keys().next().value;hidden.get(first)();hidden.delete(first);}
      hidden.set(undo,mark(element,'display','none'));selection=null;return true;
    }
    if(action==='larger'&&candidate(element.parentElement)){selection.depth++;selection.nodes[selection.depth]=element.parentElement;}
    if(action==='smaller'&&selection.depth>0)selection.depth--;
    if(action==='preview')selection.preview=!selection.preview;
    restore();paint();
    return describe(selection.nodes[selection.depth]);
  }

  return message=>{try{return act(message);}catch{restore();selection=null;return null;}};
}

if(process.type==='renderer'){
  const {ipcRenderer,webFrame}=require('electron');
  const channel='proteus:element-filter';
  const act=createPicker(selectors=>{
    const key=webFrame.insertCSS(selectors.map(selector=>selector+' { display: none !important; }').join('\n'),{cssOrigin:'user'});
    return ()=>webFrame.removeInsertedCSS(key);
  },true,recoverFoxNewsPage);
  ipcRenderer.on(channel,(_event,message)=>{
    const value=act(message);
    if(message.id)ipcRenderer.send(channel,{id:message.id,value});
  });
  window.addEventListener('DOMContentLoaded',()=>{
    void ipcRenderer.invoke(channel).then(value=>act({action:'rules',value})).catch(()=>{});
  },{once:true});
}else module.exports={createPicker};
