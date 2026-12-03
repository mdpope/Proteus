import {notificationButton,notificationClears,notificationPanel} from '../../../public/features/chats/notifications-overlay.js';
import {activityAttentionItem} from '../../../public/features/chats/notification-delivery.js';
import {lifeDestinationURL} from '../../../public/features/tools/life-destinations.js';
import {appRequest,ownerRequest,ownerNotificationRows,dateTime} from './shared-app.js';
import '../../../public/features/chats/notifications-overlay.css';

export function installNotificationsOverlay(overviewButton,account) {
  if (!overviewButton.isConnected) return;
  const {ownerDocument:document}=overviewButton,window=document.defaultView;
  const button=notificationButton(overviewButton);
  const clears=notificationClears(window.localStorage,'proteus.notifications.cleared.'+account);
  const justRead=new Set();
  let lifeAccountId,open=false,loadGeneration=0,accountRows=[],entries=new Map(),status='';
  const panel=notificationPanel(document,{
    close,
    clear: key=>{clears.add(key);draw();},
    history: ()=>window.location.assign('/engine-room?tab=notifications'),
    async choose(key,index){
      const action=entries.get(key)?.actions[index];
      if(!action)return;
      try{
        await action.run();
        if(action.read){justRead.add(key);draw();}
      }catch(error){status=error.message;draw();}
    }
  });
  panel.root.id='app-notifications-panel';
  panel.root.setAttribute('popover','manual');
  button.setAttribute('aria-controls',panel.root.id);
  document.body.append(panel.root);

  function close(restoreFocus=false){
    if(!open)return;
    open=false;loadGeneration++;
    button.setAttribute('aria-expanded','false');
    panel.root.hidePopover();
    if(restoreFocus)button.focus({preventScroll:true});
  }
  function layout(){
    if(open)panel.root.style.setProperty('--notification-panel-top',Math.round(button.closest('.shell-tabbar').getBoundingClientRect().bottom+6)+'px');
  }
  function actionsFor(item){
    const actions=[];
    const destination=lifeDestinationURL(item.destination,lifeAccountId);
    const openChat=()=>{
      const detail={hostId:item.hostId,id:item.chatId};
      document.dispatchEvent(new CustomEvent('proteus:notification-chat',{detail}));
      if(detail.promise)return detail.promise;
      window.location.assign('/remote?'+new URLSearchParams({view:'chats',host:item.hostId,chat:item.chatId}));
    };
    if(destination)actions.push({label:'Open '+item.destination.kind,run:()=>{close();window.location.assign(destination);}});
    else if(!item.destination&&item.chatId&&item.hostId)actions.push({label:'Open chat',run:async()=>{await openChat();close();}});
    if(item.notificationType==='website.notification'&&item.hostId)actions.push({
      label:'Open website',read:true,
      run:async()=>{await ownerRequest(item.hostId,'notifications.open',{id:item.notificationId});if(item.accountRecordId)await markAccountRead(item.accountRecordId);}
    });
    if(item.kind==='connection')actions.push({label:'Open connections',run:()=>window.location.assign('/engine-room?tab=integrations')});
    if(item.notificationId)actions.push({
      label:'Mark read',read:true,
      run:async()=>{
        if(item.owner)await ownerRequest(item.hostId,'notifications.read',{id:item.notificationId});
        if(item.accountRecordId)await markAccountRead(item.accountRecordId);
      }
    });
    return actions;
  }
  function markAccountRead(id){
    return appRequest('/notifications/'+encodeURIComponent(id),'PATCH',{read:true});
  }
  function draw(){
    if(!open)return;
    const remote={items:[]};
    document.dispatchEvent(new CustomEvent('proteus:notification-owner-snapshot',{detail:remote}));
    const items=new Map();
    const keyFor=item=>(item.hostId||'account')+':'+item.id;
    for(const item of accountRows)items.set(keyFor(item),item);
    for(const item of [...ownerNotificationRows(),...remote.items]){
      const key=keyFor(item);
      items.set(key,{...items.get(key),...item,owner:true});
    }
    entries=new Map([...items.entries()].filter(([key,item])=>!item.read&&!item.readAt&&!item.resolvedAt&&!clears.has(key)&&!justRead.has(key))
      .sort(([,a],[,b])=>String(b.at||'').localeCompare(String(a.at||''))).slice(0,60)
      .map(([key,item])=>[key,{item,actions:actionsFor(item)}]));
    panel.draw([...entries].map(([key,{item,actions}])=>({
      key,title:item.title,body:item.body,detail:[item.hostLabel,item.at&&dateTime(item.at)].filter(Boolean).join(' · '),
      actions:actions.map(action=>action.label)
    })),status);
  }
  button.onclick=()=>{
    if(open){close(true);return;}
    open=true;status='Loading notifications…';
    button.setAttribute('aria-expanded','true');
    layout();panel.root.showPopover();panel.focus();draw();
    const generation=++loadGeneration;
    void appRequest('?view=bootstrap&include=notifications').then(value=>{
      if(!open||generation!==loadGeneration)return;
      lifeAccountId=value.accountId;
      accountRows=(value.notifications||[]).map(item=>({
        ...activityAttentionItem({...item,id:item.eventId||item.id}),
        accountRecordId:item.id,hostLabel:item.hostName,read:item.read
      }));
      status='';draw();
    }).catch(error=>{if(open&&generation===loadGeneration){status=error.message;draw();}});
  };
  document.addEventListener('pointerdown',event=>{
    if(open&&!panel.root.contains(event.target)&&!button.contains(event.target))close();
  },true);
  document.addEventListener('keydown',event=>{
    if(open&&event.key==='Escape'){event.preventDefault();event.stopPropagation();close(true);}
  },true);
  window.addEventListener('blur',()=>{
    if(open)setTimeout(()=>{if(document.activeElement?.tagName==='IFRAME')close();},0);
  });
  window.addEventListener('resize',layout);
  window.addEventListener('storage',event=>{if(event.key===clears.key){clears.refresh();draw();}});
  document.addEventListener('proteus:notification-owner-update',draw);
}
