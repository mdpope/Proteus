import {screenshotTrayView} from '../../../public/features/tools/screenshot-tray-view.js';

const view=screenshotTrayView((action,id)=>window.screenshotTray.act({action,id}));
document.body.append(view.root);
let expanded;
window.screenshotTray.onState(state=>{
  if(state.items)view.setItems(state.items);
  view.setState(state);
  if(expanded!==undefined&&expanded!==state.expanded&&document.hasFocus())
    (state.expanded?view.panel.querySelector('header button'):view.toggle).focus();
  expanded=state.expanded;
});
window.screenshotTray.act({action:'ready'});
