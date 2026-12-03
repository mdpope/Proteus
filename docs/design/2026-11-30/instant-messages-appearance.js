'use strict';

// Apply the product's palettes to this preview document. Its controls never save app settings.
let themeModule,previewTheme='system',overrideKey='accent';
const colorOverrides=new Map();
const systemDark=matchMedia('(prefers-color-scheme: dark)');
const themesReady=import('../../../public/shared/ui/palette.js').then(module=>{themeModule=module;applyPreviewTheme()}).catch(()=>{});
function themeId(){return previewTheme==='system'?(systemDark.matches?'emerald-canopy':'daylight'):previewTheme}
function applyPreviewTheme(){
  if(themeModule){
    const theme=themeModule.presetPalette(themeId());Object.assign(theme.colors,Object.fromEntries(colorOverrides));
    themeModule.applyPalette(theme);
  }else{
    document.documentElement.style.colorScheme=themeId()==='daylight'?'light':'dark';
    for(const [key,value] of colorOverrides)document.body.style.setProperty('--palette-'+key,value);
  }
  syncColorInput();
}
function resolvedColor(){
  if(colorOverrides.has(overrideKey))return colorOverrides.get(overrideKey);
  if(themeModule)return themeModule.presetPalette(themeId()).colors[overrideKey];
  return themeId()==='daylight'?'#287442':'#c2e8a0';
}
function syncColorInput(){
  const field=document.getElementById('sample-color');if(field)field.value=resolvedColor();
}
function appearanceControls(){
  const presets=themeModule?.palettePresets??{'emerald-canopy':{name:'Emerald Canopy'},daylight:{name:'Daylight'}};
  const options=(entries,selected)=>entries.map(([id,label])=>'<option value="'+escape(id)+'"'+(id===selected?' selected':'')+'>'+escape(label)+'</option>').join('');
  const colorGroups=themeModule?.paletteGroups??{Application:{accent:['Highlights']},Chat:{user:['Your messages'],assistant:['Other messages'],composer:['Composer']}};
  return '<details class="appearance"><summary>Preview appearance</summary><div class="settings">'+
    '<label class="field">Theme<select id="sample-theme">'+options([['system','Follow system'],...Object.entries(presets).map(([id,p])=>[id,p.name])],previewTheme)+'</select></label>'+
    '<label class="field">Color override<select id="sample-token">'+Object.entries(colorGroups).map(([group,values])=>'<optgroup label="'+escape(group)+'">'+options(Object.entries(values).map(([key,[name]])=>[key,name]),overrideKey)+'</optgroup>').join('')+'</select></label>'+
    '<label>Color <input id="sample-color" type="color" value="'+resolvedColor()+'"></label>'+action('reset-color','Reset this color')+'</div></details>';
}
function bindAppearance(){
  systemDark.addEventListener('change',()=>{if(previewTheme==='system')applyPreviewTheme()});
  root.addEventListener('change',event=>{
    if(event.target.id==='sample-theme'){
      if(!themeModule)for(const key of colorOverrides.keys())document.body.style.removeProperty('--palette-'+key);
      previewTheme=event.target.value;colorOverrides.clear();applyPreviewTheme();
    }
    if(event.target.id==='sample-token'){overrideKey=event.target.value;syncColorInput()}
  });
  const changeColor=event=>{if(event.target.id==='sample-color'){colorOverrides.set(overrideKey,event.target.value);applyPreviewTheme()}};
  root.addEventListener('input',changeColor);root.addEventListener('change',changeColor);
  root.addEventListener('click',event=>{
    if(event.target.closest('[data-act=reset-color]')){colorOverrides.delete(overrideKey);document.body.style.removeProperty('--palette-'+overrideKey);applyPreviewTheme()}
  });
}
