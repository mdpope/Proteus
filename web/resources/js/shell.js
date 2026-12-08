import {installNotificationsOverlay} from './notifications-overlay.js';
import {successorAfterClose} from '../../../public/shared/navigation/tab-interactions.js';
import {navIcon} from './navigation-icons.js';
import {chatLink} from '../../../public/features/chats/chat-links.js';
// The sidebar owns sections. The top strip contains only content the user opened.
import {mount as mountMarkdown} from '../../../src/shared/markdown-renderer.js';
import {openContextMenu} from './context-menu.js';
import {installLookupMenus} from '../../../public/shared/ui/lookup-popover.js';
import '../../../public/shared/ui/lookup.css';
import {googleSearchAddress,launchLookupSearch,lookupSearchLink} from './lookup-browser.js';
import {workspaceProjectsFor} from './shared-app.js';
export function initShell(document=globalThis.document,window=globalThis.window) {
    const strip=document.querySelector('#shell-tabs'),account=document.body.dataset.browserAccount;
    if(!strip||!account)return;
    let sections;try{sections=JSON.parse(document.querySelector('#shell-sections').textContent);}catch{return;}
    const chatKey='proteus.chat-tabs.v1.'+account;
    const contentKey='proteus.content-tabs.v1.'+account;
    const scrollKey='proteus.tab-scroll.v1.'+account;
    const chatTitle=value=>typeof value==='string'?value.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,' ').replace(/\s+/g,' ').trim().slice(0,120)||'Chat':'Chat';
    const validChat=tab=>tab&&/^[a-f0-9-]{36}$/i.test(tab.hostId||'')&&/^[a-zA-Z0-9_-]{1,100}$/.test(tab.id||'');
    let chats=[];try{const saved=JSON.parse(window.localStorage.getItem(chatKey));if(Array.isArray(saved))chats=saved.filter(validChat).slice(-32).map(({hostId,id,title})=>({hostId,id,title:chatTitle(title)}));}catch{}
    const validSchedule=tab=>tab&&/^[a-f0-9-]{36}$/i.test(tab.hostId||'')&&/^[a-z0-9][a-z0-9-]{0,79}$/.test(tab.id||'');
    const cleanOrder=value=>{const seen=new Set();return (Array.isArray(value)?value:[]).flatMap(item=>{const tab=item?.type==='instant-messages'&&sections['instant-messages']&&/^[0-9a-f-]{36}$/i.test(item.id)?{type:'instant-messages',id:item.id}:item?.type==='search'&&/^[a-f0-9-]{36}$/i.test(item.id)&&googleSearchAddress(item.url)?{type:'search',id:item.id,url:googleSearchAddress(item.url)}:item==='browser-home'||item?.type==='browser'?{type:'browser'}:item?.type==='chat'&&validChat(item)?{type:'chat',hostId:item.hostId,id:item.id,title:chatTitle(item.title)}:item?.type==='workspace'&&validChat(item)?{type:'workspace',hostId:item.hostId,id:item.id,title:chatTitle(item.title)}:item?.type==='schedule'&&validSchedule(item)?{type:'schedule',hostId:item.hostId,id:item.id,title:String(item.title||'Schedule').slice(0,120)}:item?.type==='file'&&/^[a-f0-9-]{36}$/i.test(item.id||'')?{type:'file',id:item.id,name:String(item.name||'Markdown file').slice(0,120)}:null;if(!tab)return [];const key=['chat','schedule','workspace'].includes(tab.type)?`${tab.type}:${tab.hostId}:${tab.id}`:tab.id?`${tab.type}:${tab.id}`:tab.type;if(seen.has(key))return [];seen.add(key);return [tab];}).slice(0,40);};
    let order=[];try{order=cleanOrder(JSON.parse(window.localStorage.getItem(contentKey)));}catch{}
    const localFiles=new Map();let pendingFileId=null,activeFileId=null,cleared=false;
    let activeChat=null,activeSchedule=null,activeWorkspace=null,closingShellTabs=false;
    let active=document.body.dataset.shellSection;
    const selectedSearch=active==='browser-home'?order.find(item=>item.type==='search'&&item.id===new URLSearchParams(window.location.search).get('lookup')):null;
    if(active==='browser-home'&&!selectedSearch&&!order.some(item=>item.type==='browser'))order.push({type:'browser'});
    for(const descriptor of order.filter(item=>item.type==='chat')){const chat=chats.find(item=>item.hostId===descriptor.hostId&&item.id===descriptor.id);if(chat){if(chat.title==='Chat')chat.title=descriptor.title;else descriptor.title=chat.title;}else chats.push({hostId:descriptor.hostId,id:descriptor.id,title:descriptor.title});}
    for(const chat of chats)if(!order.some(item=>item.type==='chat'&&item.hostId===chat.hostId&&item.id===chat.id))order.push({type:'chat',hostId:chat.hostId,id:chat.id,title:chat.title});
    const persist=()=>{if(cleared)return;try{window.localStorage.setItem(contentKey,JSON.stringify(order));}catch{}};persist();
    const searchPage=id=>sections['browser-home'].url+'?lookup='+encodeURIComponent(id);
    installLookupMenus({menu:openContextMenu,captureOrigin:(_event,target)=>{
        const row=target.closest('.shell-tab[data-order-index]');
        if(!row){const detail={target,origin:null};document.dispatchEvent(new CustomEvent('proteus:capture-lookup-origin',{detail}));if(detail.origin)return detail.origin;}
        const at=order[Number((row||strip.querySelector('.selected[data-order-index]'))?.dataset.orderIndex)], section=active;
        const valid=()=>at?order.includes(at):active===section;
        return {valid,search:url=>{
            const opened={type:'search',id:crypto.randomUUID(),url};
            const index=at?order.indexOf(at)+1:0;order.splice(index,0,opened);persist();render();
            launchLookupSearch(url);
            strip.querySelector(`[data-order-index="${index}"] > a`)?.click();
        }};
    }});
    const saveChats=()=>{if(cleared)return;try{window.localStorage.setItem(chatKey,JSON.stringify(chats.slice(-32).map(({hostId,id,title})=>({hostId,id,title:chatTitle(title)}))));}catch{}};
    const saveScroll=()=>{try{window.sessionStorage.setItem(scrollKey,String(strip.scrollLeft));}catch{}};
    const updateFade=()=>{strip.classList.toggle('fade-left',strip.scrollLeft>2);strip.classList.toggle('fade-right',strip.scrollLeft+strip.clientWidth<strip.scrollWidth-2);};
    strip.addEventListener('scroll',()=>{saveScroll();updateFade();},{passive:true});window.addEventListener('resize',updateFade);
    function restoreScroll(){let value=0;try{value=Number(window.sessionStorage.getItem(scrollKey))||0;}catch{}strip.scrollLeft=value;}
    function tab(label,url,selected,close,name){
        const item=document.createElement('div'),link=document.createElement('a');
        item.className='shell-tab'+(selected?' selected':'');item.draggable=true;link.href=url;link.textContent=label;link.title=label;if(selected)link.setAttribute('aria-current','page');item.append(link);
        if(close){const button=document.createElement('button');button.type='button';button.className='shell-tab-close';button.setAttribute('aria-label','Close '+name);button.textContent='×';button.onclick=event=>{event.preventDefault();event.stopPropagation();close();};item.append(button);}
        item.onclick=event=>{if(!event.target.closest('a,button')&&window.getSelection()?.isCollapsed!==false)link.click();};return item;
    }
    function chatIcon(){const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');for(const [name,value]of Object.entries({viewBox:'0 0 24 24',width:'17',height:'17',fill:'none',stroke:'currentColor','stroke-width':'1.8','aria-hidden':'true'}))icon.setAttribute(name,value);for(const d of ['M3 4h10a3 3 0 0 1 3 3v5a3 3 0 0 1-3 3H8l-4 3v-4a3 3 0 0 1-1-2V4Z','M17 8h3a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-3l-3 2v-4']){const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d',d);icon.append(path);}return icon;}
    function closeTabs(descriptors) {
        const closing = new Set(descriptors);
        const visible = [...strip.querySelectorAll('[data-order-index]')];
        const selected = visible.find(node => node.classList.contains('selected'));
        const selectedTab = selected && order[Number(selected.dataset.orderIndex)];
        const next = closing.has(selectedTab) && successorAfterClose(visible, selected, node => !closing.has(order[Number(node.dataset.orderIndex)]));
        // Keep the ordinary navigation handler, including the local file picker.
        const nextTab = next && order[Number(next.dataset.orderIndex)];
        order = order.filter(tab => !closing.has(tab));
        chats = chats.filter(chat => !descriptors.some(tab => tab.type === 'chat' && tab.hostId === chat.hostId && tab.id === chat.id));
        closingShellTabs = true;
        try {
            for (const tab of descriptors) {
                if (tab.type === 'file') localFiles.delete(tab.id);
                if (tab.type === 'chat' || tab.type === 'workspace') document.dispatchEvent(new CustomEvent('proteus:' + tab.type + '-close', {detail:tab}));
            }
        } finally {
            closingShellTabs = false;
            saveChats(); persist(); render();
        }
        if (!closing.has(selectedTab)) return;
        const index = order.indexOf(nextTab);
        const link = index >= 0 && strip.querySelector('[data-order-index="' + index + '"] > a');
        if (link) link.click();
        else window.location.assign(sections.home.url);
    }
    function render(){
        const offset=strip.scrollLeft;strip.replaceChildren();
        for(const [orderIndex,descriptor] of order.entries()){
            if(descriptor.type==='browser'){
                const section=sections['browser-home'];if(!section)continue;
                const item=tab(section.label,section.url,active==='browser-home'&&!selectedSearch&&!activeChat&&!activeSchedule&&!activeWorkspace,()=>closeTabs([descriptor]),section.label);item.querySelector('a').insertAdjacentHTML('afterbegin',navIcon('browser'));item.dataset.orderIndex=orderIndex;strip.append(item);
            }else if(descriptor.type==='instant-messages' && sections['instant-messages']){
                const url = new URL(sections['instant-messages'].url, window.location.origin);
                url.searchParams.set('tab', descriptor.id);
                const selected = active==='instant-messages' && new URLSearchParams(window.location.search).get('tab')===descriptor.id;
                const item = tab('Instant Messages',url.href,selected,()=>closeTabs([descriptor]),'Instant Messages');
                item.querySelector('a').prepend(chatIcon());item.dataset.orderIndex=orderIndex;strip.append(item);
            }else if(descriptor.type==='search'){
                const item=tab('Google Search',searchPage(descriptor.id),descriptor.id===selectedSearch?.id,()=>closeTabs([descriptor]),'Google Search');
                item.querySelector('a').insertAdjacentHTML('afterbegin',navIcon('browser'));item.dataset.orderIndex=orderIndex;strip.append(item);
            }else if(descriptor.type==='chat'){
                const chat=chats.find(value=>value.hostId===descriptor.hostId&&value.id===descriptor.id);if(!chat)continue;
                const selected=activeChat?.hostId===chat.hostId&&activeChat?.id===chat.id;
                const url='/remote?view=chats&host='+encodeURIComponent(chat.hostId)+'&chat='+encodeURIComponent(chat.id);
                const item=tab(chat.title||'Chat',url,selected,()=>closeTabs([descriptor]),chat.title||'Chat');item.querySelector('a').prepend(chatIcon());
                item.dataset.shellChat=chat.id;item.dataset.shellChatHost=chat.hostId;item.dataset.orderIndex=orderIndex;strip.append(item);
            }else if(descriptor.type==='workspace'){
                const selected=activeWorkspace?.hostId===descriptor.hostId&&activeWorkspace?.id===descriptor.id;
                const url='/remote?view=workspaces&host='+encodeURIComponent(descriptor.hostId)+'&workspace='+encodeURIComponent(descriptor.id);
                const item=tab(descriptor.title,url,selected,()=>closeTabs([descriptor]),descriptor.title);item.querySelector('a').insertAdjacentHTML('afterbegin',navIcon('workspace'));item.dataset.shellWorkspace=descriptor.id;item.dataset.orderIndex=orderIndex;strip.append(item);
            }else if(descriptor.type==='schedule'){
                const selected=activeSchedule?.hostId===descriptor.hostId&&activeSchedule?.id===descriptor.id;
                const url='/remote?view=schedules&host='+encodeURIComponent(descriptor.hostId)+'&schedule='+encodeURIComponent(descriptor.id);
                const item=tab(descriptor.title,url,selected,()=>closeTabs([descriptor]),descriptor.title);
                item.querySelector('a').insertAdjacentHTML('afterbegin',navIcon('schedule'));item.dataset.shellSchedule=descriptor.id;item.dataset.shellScheduleHost=descriptor.hostId;item.dataset.orderIndex=orderIndex;strip.append(item);
            }else if(descriptor.type==='file'){
                const selected=active==='file'&&activeFileId===descriptor.id;
                const item=tab(descriptor.name,window.location.href,selected,()=>closeTabs([descriptor]),descriptor.name);
                item.querySelector('a').insertAdjacentHTML('afterbegin',navIcon('document'));item.querySelector('a').onclick=event=>{event.preventDefault();pendingFileId=descriptor.id;const content=localFiles.get(descriptor.id);if(content!==undefined)showLocalFile(descriptor,content);else document.querySelector('#shell-file-picker')?.click();};item.dataset.orderIndex=orderIndex;strip.append(item);
            }
        }
        strip.scrollLeft=offset;updateFade();
        document.querySelectorAll('[data-shell-nav]').forEach(link=>{const selected=link.dataset.shellNav===active;link.classList.toggle('active',selected);if(selected)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');});
    }
    render();restoreScroll();
    if(selectedSearch){
        const browser=document.querySelector('#browser-home'),result=document.createElement('section'),title=document.createElement('h1');
        title.textContent='Google Search';result.append(title,lookupSearchLink(selectedSearch.url));
        if(browser){browser.hidden=true;browser.before(result);}
    }
    const sidebar=document.querySelector('.sidebar'),resizer=document.querySelector('#shell-sidebar-resizer'),widthKey='proteus.sidebar-width.v1.'+account;
    const setWidth=value=>{const width=Math.max(190,Math.min(460,Math.round(value)));document.body.style.setProperty('--web-sidebar-width',width+'px');resizer?.setAttribute('aria-valuenow',String(width));return width;};
    let width=230;try{width=Number(localStorage.getItem(widthKey))||230;}catch{}setWidth(width);
    const persistWidth=()=>{try{localStorage.setItem(widthKey,String(width));}catch{}};
    resizer?.addEventListener('pointerdown',event=>{if(event.button!==0)return;event.preventDefault();resizer.setPointerCapture(event.pointerId);const start=event.clientX,initial=sidebar.getBoundingClientRect().width;document.body.classList.add('web-sidebar-resizing');const move=event=>{width=setWidth(initial+event.clientX-start);};const stop=()=>{document.body.classList.remove('web-sidebar-resizing');resizer.removeEventListener('pointermove',move);resizer.removeEventListener('pointerup',stop);resizer.removeEventListener('pointercancel',stop);persistWidth();};resizer.addEventListener('pointermove',move);resizer.addEventListener('pointerup',stop);resizer.addEventListener('pointercancel',stop);});
    resizer?.addEventListener('keydown',event=>{if(!['ArrowLeft','ArrowRight','Home'].includes(event.key))return;event.preventDefault();width=setWidth(event.key==='Home'?230:width+(event.key==='ArrowRight'?10:-10));persistWidth();});
    const compact=window.matchMedia('(max-width:730px)');const updateCompact=()=>document.body.classList.toggle('web-compact-sidebar',compact.matches);updateCompact();compact.addEventListener('change',updateCompact);
    const overlay=()=>document.body.classList.toggle('web-sidebar-overlay-open',(document.body.classList.contains('rail-collapsed')||compact.matches)&&(sidebar.matches(':hover')||sidebar.contains(document.activeElement)));
    document.addEventListener('pointerdown',event=>{if(!sidebar.contains(event.target)&&sidebar.contains(document.activeElement)){document.activeElement.blur();overlay();}});
    sidebar?.addEventListener('pointerenter',overlay);sidebar?.addEventListener('pointerleave',overlay);sidebar?.addEventListener('focusin',overlay);sidebar?.addEventListener('focusout',()=>queueMicrotask(overlay));document.querySelector('#shell-rail-toggle')?.addEventListener('click',()=>queueMicrotask(overlay));

    document.addEventListener('proteus:default-status',event=>{const target=document.querySelector('#shell-default-status');if(target){target.dataset.status=event.detail.status;target.replaceChildren();const dot=document.createElement('span');dot.className='connection-dot';dot.setAttribute('aria-hidden','true');target.append(dot,document.createTextNode(event.detail.message));}});
    const overviewButton=document.createElement('button');overviewButton.type='button';overviewButton.className='shell-overview-button';overviewButton.innerHTML=navIcon('grid');overviewButton.setAttribute('aria-label','Tab overview');overviewButton.title='Tab overview';document.querySelector('#shell-add-menu')?.before(overviewButton);
    installNotificationsOverlay(overviewButton,account);
    const overview=document.createElement('dialog');overview.className='shell-overview';overview.setAttribute('aria-label','Open tabs');document.body.append(overview);
    overview.addEventListener('click',event=>{if(event.target!==overview)return;const r=overview.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)overview.close();});
    overviewButton.onclick=()=>{
        overview.replaceChildren();const heading=document.createElement('h2');heading.textContent='Open tabs';overview.append(heading);const dismiss=document.createElement('button');dismiss.type='button';dismiss.className='overview-dismiss';dismiss.textContent='×';dismiss.setAttribute('aria-label','Close tab overview');dismiss.onclick=()=>overview.close();overview.append(dismiss);
        const add=(parent,label,url,callback)=>{const link=document.createElement(callback?'button':'a');link.textContent=label;if(callback){link.type='button';link.onclick=()=>{overview.close();callback();};}else {link.href=url;link.onclick=()=>overview.close();}parent.append(link);};
        let children={};try{children=JSON.parse(window.localStorage.getItem('proteus.chat-child-tabs.v1.'+account)||'{}');}catch{}
        for(const descriptor of order){
            if(descriptor.type==='chat')continue;
            if(descriptor.type==='browser')add(overview,'Browse',sections['browser-home'].url);
            if(descriptor.type==='search')add(overview,'Google Search',searchPage(descriptor.id));
            if(descriptor.type==='workspace'){
                add(overview,descriptor.title,'/remote?view=workspaces&host='+encodeURIComponent(descriptor.hostId)+'&workspace='+encodeURIComponent(descriptor.id));
                // Project home entries reach each project's Chats page in one step.
                for(const project of workspaceProjectsFor(descriptor.hostId,descriptor.id))add(overview,(project.name||'Project')+' · Project home','/remote?view=workspaces&host='+encodeURIComponent(descriptor.hostId)+'&workspace='+encodeURIComponent(descriptor.id)+'&project='+encodeURIComponent(project.id)+'&page=chats');
            }
            if(descriptor.type==='schedule')add(overview,descriptor.title,'/remote?view=schedules&host='+encodeURIComponent(descriptor.hostId)+'&schedule='+encodeURIComponent(descriptor.id));
            if(descriptor.type==='file')add(overview,descriptor.name,'',()=>{const content=localFiles.get(descriptor.id);if(content!==undefined)showLocalFile(descriptor,content);else{pendingFileId=descriptor.id;document.querySelector('#shell-file-picker')?.click();}});
        }
        for(const descriptor of order.filter(item=>item.type==='chat')){
            const group=document.createElement('section'),title=document.createElement('h3');title.textContent=descriptor.title||'Chat';group.append(title);
            const url='/remote?view=chats&host='+encodeURIComponent(descriptor.hostId)+'&chat='+encodeURIComponent(descriptor.id),saved=children[descriptor.hostId+':'+descriptor.id],items=Array.isArray(saved?.tabs)?saved.tabs:[];
            add(group,'Conversation',url+'&panel=conversation');for(const child of items){if(child.type==='browser')add(group,'Browser',url+'&panel=browser');if(child.type==='document'&&child.documentId)add(group,child.title||'Document',url+'&panel='+encodeURIComponent(child.documentId));}overview.append(group);
        }
        let team={};try{team=JSON.parse(window.localStorage.getItem('proteus.team-child-tabs.v1.'+account)||'{}');}catch{}
        if(Array.isArray(team.tabs)){const group=document.createElement('section'),title=document.createElement('h3');title.textContent='Team Tools';group.append(title);for(const tab of team.tabs)if(['overview','standup','browser'].includes(tab))add(group,tab==='overview'?'Team Tools':tab==='standup'?'Standup':'Browser',sections.team.url+'?tab='+tab);overview.append(group);}
        const close=document.createElement('button');close.type='button';close.textContent='Close overview';close.onclick=()=>overview.close();overview.append(close);overview.showModal();
    };
    let dragging=null;
    const move=(from,to)=>{if(!Number.isInteger(from)||!Number.isInteger(to)||from<0||to<0||from>=order.length||to>=order.length||from===to)return;const [tab]=order.splice(from,1);order.splice(to,0,tab);persist();render();strip.querySelector(`[data-order-index="${to}"]`)?.focus?.({preventScroll:true});};
    strip.addEventListener('dragstart',event=>{const item=event.target.closest('.shell-tab');if(!item)return;dragging=Number(item.dataset.orderIndex);event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('text/plain','proteus-tab');item.classList.add('dragging');});
    strip.addEventListener('dragover',event=>{const item=event.target.closest('.shell-tab');if(dragging===null||!item)return;event.preventDefault();event.dataTransfer.dropEffect='move';item.classList.add('drop-target');if(event.clientX<strip.getBoundingClientRect().left+24)strip.scrollLeft-=18;else if(event.clientX>strip.getBoundingClientRect().right-24)strip.scrollLeft+=18;});
    strip.addEventListener('dragleave',event=>event.target.closest('.shell-tab')?.classList.remove('drop-target'));
    strip.addEventListener('drop',event=>{const item=event.target.closest('.shell-tab');event.preventDefault();if(item&&dragging!==null)move(dragging,Number(item.dataset.orderIndex));dragging=null;});
    strip.addEventListener('dragend',()=>{dragging=null;strip.querySelectorAll('.dragging,.drop-target').forEach(item=>item.classList.remove('dragging','drop-target'));});
    strip.addEventListener('keydown',event=>{const item=event.target.closest('.shell-tab');if(!item||!event.ctrlKey||!event.shiftKey||!['ArrowLeft','ArrowRight'].includes(event.key))return;event.preventDefault();const index=Number(item.dataset.orderIndex);move(index,index+(event.key==='ArrowLeft'?-1:1));});
    strip.addEventListener('contextmenu',event=>{const item=event.target.closest('.shell-tab');if(!item)return;const index=Number(item.dataset.orderIndex),descriptor=order[index],siblings=[...strip.querySelectorAll('.shell-tab')];void openContextMenu(event,[...(descriptor?.type==='chat'?[{id:'copy-chat-link',label:'Copy chat link'},{id:'rename',label:'Rename chat…'},{id:'workspace',label:'Move to…'}]:[]),{id:'close',label:'Close tab'},{id:'close-others',label:'Close other tabs',enabled:siblings.length>1},{id:'close-right',label:'Close tabs to the right',enabled:index<order.length-1},{id:'move-left',label:'Move tab left',enabled:index>0},{id:'move-right',label:'Move tab right',enabled:index<order.length-1}]).then(async choice=>{if(choice==='copy-chat-link'){try{await navigator.clipboard.writeText(chatLink(descriptor,{origin:location.origin}));}catch(error){window.alert(error.message);}return;}if(choice==='workspace'){const request={hostId:descriptor.hostId,id:descriptor.id,handled:false};document.dispatchEvent(new CustomEvent('proteus:chat-send-workspace',{detail:request}));if(!request.handled)window.location.assign('/remote?view=chats&host='+encodeURIComponent(descriptor.hostId)+'&chat='+encodeURIComponent(descriptor.id)+'&sendWorkspace=1');return;}if(choice==='rename'){const request={hostId:descriptor.hostId,id:descriptor.id,handled:false};document.dispatchEvent(new CustomEvent('proteus:chat-rename',{detail:request}));if(!request.handled)window.location.assign('/remote?view=chats&host='+encodeURIComponent(descriptor.hostId)+'&chat='+encodeURIComponent(descriptor.id)+'&rename=1');return;}if(choice==='move-left'||choice==='move-right'){move(index,index+(choice==='move-left'?-1:1));return;}if(!choice)return;const currentIndex=order.indexOf(descriptor);if(currentIndex<0)return;const closing=choice==='close'?[descriptor]:choice==='close-others'?order.filter(tab=>tab!==descriptor):order.slice(currentIndex+1);closeTabs(closing);});});
    document.querySelector('#main-content')?.addEventListener('contextmenu',event=>{if(event.target.isContentEditable||event.target.closest('input,textarea,select,[contenteditable],a,img,#remote-workspace'))return;const target=event.target.closest('pre,code,td,dd,.engine-log-entry,.shell-local-file');if(!target)return;const selected=window.getSelection()?.toString()||'',items=selected?[{id:'selection',label:'Copy selection'}]:[{id:'value',label:target.classList.contains('engine-log-entry')?'Copy log entry':'Copy value or entry'}];void openContextMenu(event,items).then(async choice=>{if(!choice)return;try{await navigator.clipboard.writeText(choice==='selection'?selected:target.textContent||'');}catch{window.alert('Clipboard access is unavailable. Use your browser’s Copy command.');}});});
    document.addEventListener('proteus:chat-tabs',event=>{if(cleared||closingShellTabs)return;chats=(event.detail?.tabs||[]).filter(validChat).slice(-32).map(tab=>({hostId:tab.hostId,id:tab.id,title:chatTitle(tab.title)}));for(const chat of chats){const descriptor=order.find(item=>item.type==='chat'&&item.hostId===chat.hostId&&item.id===chat.id);if(descriptor)descriptor.title=chat.title;else order.push({type:'chat',hostId:chat.hostId,id:chat.id,title:chat.title});}activeChat=event.detail?.active||null;if(activeChat){activeWorkspace=null;activeSchedule=null;}saveChats();persist();render();});
    document.addEventListener('proteus:schedule-open',event=>{if(cleared||!validSchedule(event.detail))return;const schedule=event.detail;let descriptor=order.find(item=>item.type==='schedule'&&item.hostId===schedule.hostId&&item.id===schedule.id);if(!descriptor){descriptor={type:'schedule',hostId:schedule.hostId,id:schedule.id,title:String(schedule.title||'Schedule').slice(0,120)};order.push(descriptor);}else descriptor.title=String(schedule.title||descriptor.title).slice(0,120);activeSchedule={hostId:schedule.hostId,id:schedule.id};activeChat=null;activeWorkspace=null;persist();render();});
    document.addEventListener('proteus:workspace-open',event=>{if(cleared)return;const workspace=event.detail;activeWorkspace=workspace;if(workspace&&validChat(workspace)){let descriptor=order.find(item=>item.type==='workspace'&&item.hostId===workspace.hostId&&item.id===workspace.id);if(descriptor)descriptor.title=chatTitle(workspace.title);else order.push({type:'workspace',hostId:workspace.hostId,id:workspace.id,title:chatTitle(workspace.title)});activeChat=null;activeSchedule=null;}persist();render();});
    document.addEventListener('proteus:section',event=>{active=event.detail?.key||active;document.body.dataset.shellSection=active;document.body.dataset.activeFeature=active;activeChat=null;activeSchedule=null;activeWorkspace=null;render();document.querySelector('#shell-recent-chats')?.toggleAttribute('hidden',active!=='chats');});
    document.addEventListener('proteus:open-browser',()=>{if(!order.some(item=>item.type==='browser'))order.push({type:'browser'});persist();window.location.assign(sections['browser-home'].url);});
    const menu=document.querySelector('#shell-add-menu');
    menu?.addEventListener('click',event=>{const action=event.target.closest('[data-shell-create]')?.dataset.shellCreate;if(!action)return;menu.open=false;if(action==='instant-messages'&&sections['instant-messages']){
            const id=crypto.randomUUID(), url=new URL(sections['instant-messages'].url,window.location.origin);
            url.searchParams.set('tab',id);order.push({type:action,id});persist();window.location.assign(url.href);return;
        }if(action==='browser')document.dispatchEvent(new CustomEvent('proteus:open-browser'));if(action==='chat')window.location.assign('/remote?view=chats&new=1');if(action==='internet')window.location.assign('/remote?view=chats&type=internet&new=1');if(action==='markdown')document.dispatchEvent(new CustomEvent('proteus:choose-file'));});
    document.addEventListener('proteus:choose-file',()=>{pendingFileId=null;document.querySelector('#shell-file-picker')?.click();});
    function showLocalFile(descriptor,content){const main=document.querySelector('#main-content');if(!main)return;main.replaceChildren();const article=document.createElement('article'),heading=document.createElement('h1'),body=document.createElement('div');article.className='card shell-local-file';heading.textContent=descriptor.name;article.append(heading,body);main.append(article);mountMarkdown(body,content,{copy:value=>navigator.clipboard.writeText(value),link:url=>{if(/^https?:\/\//i.test(url))window.open(url,'_blank','noopener,noreferrer');}});active='file';activeFileId=descriptor.id;activeChat=null;activeSchedule=null;activeWorkspace=null;render();}
    document.querySelector('#shell-file-picker')?.addEventListener('change',async event=>{
        const file=event.target.files?.[0];if(!file)return;
        if(file.size>2*1024*1024){window.alert('Choose a Markdown file smaller than 2 MB.');return;}
        const text=await file.text();const main=document.querySelector('#main-content');if(!main)return;
        const opened={file,text,handled:false};document.dispatchEvent(new CustomEvent('proteus:open-local-file',{detail:opened}));event.target.value='';if(opened.handled)return;
        const descriptor=order.find(item=>item.type==='file'&&item.id===pendingFileId)||{type:'file',id:crypto.randomUUID(),name:file.name.slice(0,120)};
        descriptor.name=file.name.slice(0,120);if(!order.includes(descriptor))order.push(descriptor);pendingFileId=null;localFiles.set(descriptor.id,text);persist();showLocalFile(descriptor,text);
    });
    const clear=()=>{cleared=true;chats=[];order=[];localFiles.clear();strip.replaceChildren();document.querySelector('.shell-local-file')?.remove();try{window.localStorage.removeItem(chatKey);window.localStorage.removeItem(contentKey);window.localStorage.removeItem('proteus.workspace-view.v1.'+account);window.localStorage.removeItem('proteus.team-child-tabs.v1.'+account);window.localStorage.removeItem('proteus.chat-child-tabs.v1.'+account);window.sessionStorage.removeItem(scrollKey);window.localStorage.removeItem(`proteus-remote-ui:${account}`);}catch{}};
    document.querySelector('form[action$="/logout"]')?.addEventListener('submit',clear);
    window.addEventListener('storage',event=>{if(event.key===contentKey){try{order=cleanOrder(JSON.parse(event.newValue));render();}catch{}}});
    if(typeof window.BroadcastChannel==='function'){const channel=new window.BroadcastChannel('proteus-remote-account');channel.addEventListener('message',event=>{if(event.data?.type==='logout'&&event.data.account===account)clear();});window.addEventListener('pagehide',()=>channel.close(),{once:true});}
}
initShell();
