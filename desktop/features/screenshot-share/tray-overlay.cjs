const {WebContentsView,ipcMain}=require('electron');
const path=require('node:path');

// Website views sit above the shell renderer. Mount only the card (or its
// collapsed button) as a native sibling when it intersects the visible page.
class ScreenshotTrayOverlay {
  constructor({items,surface}) {
    this.items=items; this.surface=surface; this.windows=new Map(); this.senders=new Map();
    this.receive=(event,command)=>{
      const row=this.senders.get(event.sender);
      if(!row||event.senderFrame!==event.sender.mainFrame)return;
      if(command?.action==='ready'){row.ready=true;this.sync(row.parent);return;}
      if(!row.view.getVisible()||!['expand','collapse','copy','attach','preview','remove'].includes(command?.action))return;
      if(!['expand','collapse'].includes(command.action)&&!this.items().some(item=>item.id===command.id))return;
      row.parent.webContents.send('proteus:screenshot-tray-action',{action:command.action,id:command.id});
    };
    ipcMain.on('proteus:screenshot-tray-command',this.receive);
  }
  layout(parent,input) {
    if(!input||!this.items().length){this.remove(parent);return;}
    if(!['x','y','width','height'].every(key=>Number.isFinite(input[key]))||input.width<=0||input.height<=0)return;
    let row=this.windows.get(parent);
    if(!row){
      row={parent,shell:parent.webContents,closed:()=>this.remove(parent),reloaded:(_event,_url,sameDocument,mainFrame)=>{
        if(mainFrame&&!sameDocument)this.remove(parent);
      }};
      this.windows.set(parent,row);
      parent.once('closed',row.closed); parent.webContents.on('did-start-navigation',row.reloaded);
    }
    row.layout={x:input.x,y:input.y,width:Math.min(input.width,350),height:Math.min(input.height,460),
      generation:input.generation,expanded:input.expanded===true,status:String(input.status||'').slice(0,512),
      busy:Array.isArray(input.busy)?input.busy.filter(id=>typeof id==='string').slice(0,24):[]};
    row.dirty=true;this.sync(parent);
  }
  create(row) {
    const view=new WebContentsView({webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,disableDialogs:true,
      partition:'proteus-screenshot-tray',preload:path.join(__dirname,'tray-preload.cjs')}});
    row.view=view; row.contents=view.webContents; this.senders.set(row.contents,row);
    view.setBackgroundColor('#00000000');view.setVisible(false);
    row.parent.contentView.addChildView(view);
    view.webContents.setWindowOpenHandler(()=>({action:'deny'}));
    view.webContents.on('will-navigate',event=>event.preventDefault());
    view.webContents.on('will-attach-webview',event=>event.preventDefault());
    view.webContents.on('context-menu',event=>event.preventDefault());
    void view.webContents.loadFile(path.join(__dirname,'tray.html')).catch(()=>this.remove(row.parent));
  }
  sync(parent) {
    const row=this.windows.get(parent);
    if(!row||parent.isDestroyed())return;
    const page=this.surface(parent),area=page?.getVisible()?page.getBounds():null;
    const layout=row.layout, zoom=parent.webContents.getZoomFactor(), size=parent.getContentSize();
    const x=Math.max(0,Math.round(layout.x*zoom)),y=Math.max(0,Math.round(layout.y*zoom));
    const width=Math.min(Math.round(layout.width*zoom),size[0]-x),height=Math.min(Math.round(layout.height*zoom),size[1]-y);
    const overlaps=area&&width>0&&height>0&&x<area.x+area.width&&x+width>area.x&&y<area.y+area.height&&y+height>area.y;
    if(!overlaps){this.visible(row,false);return;}
    if(!row.view)this.create(row);
    if(!row.ready)return;
    const view=row.view, bounds=view.getBounds();
    if(bounds.x!==x||bounds.y!==y||bounds.width!==width||bounds.height!==height)view.setBounds({x,y,width,height});
    if(row.zoom!==zoom){row.zoom=zoom;view.webContents.setZoomFactor(zoom);}
    if(parent.contentView.children.at(-1)!==view)parent.contentView.addChildView(view);
    if(row.dirty){
      const {expanded,busy,status,generation}=layout, state={expanded,busy,status};
      if(generation!==row.sentGeneration){state.items=this.items();row.sentGeneration=generation;}
      view.webContents.send('proteus:screenshot-tray-state',state);row.dirty=false;
      view.setBorderRadius(Math.round((expanded?12:6)*zoom));
    }
    this.visible(row,true);
  }
  visible(row,show) {
    if(!row.view||row.view.getVisible()===show)return;
    row.view.setVisible(show);
    if(!row.parent.isDestroyed())row.parent.webContents.send('proteus:screenshot-tray-action',{floating:show});
  }
  remove(parent) {
    const row=this.windows.get(parent);if(!row)return;
    this.windows.delete(parent);parent.removeListener('closed',row.closed);
    if(!row.shell.isDestroyed())row.shell.removeListener('did-start-navigation',row.reloaded);
    if(row.view){
      if(!parent.isDestroyed()){this.visible(row,false);parent.contentView.removeChildView(row.view);}
      this.senders.delete(row.contents);
      if(!row.contents.isDestroyed())row.contents.close();
    }
  }
  close() {
    ipcMain.removeListener('proteus:screenshot-tray-command',this.receive);
    for(const parent of this.windows.keys())this.remove(parent);
  }
}
module.exports={ScreenshotTrayOverlay};
