import {notificationPanel} from '../../../public/features/chats/notifications-overlay.js';

const send = (action,key,index) => window.notificationPanel.action({action,key,index});
const panel = notificationPanel(document,{
 close: () => send('escape'),
 choose: (key,index) => send('choose',key,index),
 clear: key => send('clear',key),
 history: () => send('history')
});
document.body.append(panel.root);
window.notificationPanel.state(({rows,palette,status,focus})=>{
 for(const [key,value] of Object.entries(palette)) document.body.style.setProperty('--palette-'+key,value);
 panel.draw(rows,status);
 if(focus)panel.focus();
});
document.addEventListener('keydown',event=>{
 if(event.key==='Escape'){event.preventDefault();send('escape');}
});
