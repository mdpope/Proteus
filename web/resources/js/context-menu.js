import {showContextMenu} from '../../../public/features/workspaces/context-menu.js';

export function openContextMenu(event,items){
    return showContextMenu(event,items,message=>document.dispatchEvent(new CustomEvent('proteus-notice',{detail:message})),{renderer:true});
}
