const palette=['--proteus-panel','--proteus-ink','--proteus-line','--proteus-muted',
 '--proteus-input','--proteus-accent','--proteus-control-hover'];

export function openDesktopOverlay(content,stylesheet,title){
 const styles=getComputedStyle(content);
 const appearance=Object.fromEntries([...palette,'color-scheme','font-family'].map(name=>[name,styles.getPropertyValue(name)]));
 const child=window.open('about:blank','proteus-renderer-overlay','popup');
 if(!child)return null;
 try{
  const host=child.document;
  host.title=title;
  host.documentElement.lang=document.documentElement.lang;
  for(const [name,value] of Object.entries(appearance))host.documentElement.style.setProperty(name,value);
  host.body.style.margin='0';
  const css=host.createElement('link');
  css.rel='stylesheet';
  css.href=new URL(stylesheet,location.href).href;
  host.head.append(css);
  host.body.append(content);
  return child;
 }catch(error){
  child.close();
  document.body.append(content);
  throw error;
 }
}
