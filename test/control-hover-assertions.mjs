import assert from 'node:assert/strict';

const background = locator => locator.evaluate(node=>getComputedStyle(node).backgroundColor);
export async function checkControlHover(page, selectors, {expectHover=true}={}) {
 const controls=selectors.map(selector=>page.locator(selector).first());
 await Promise.all(controls.map(control=>control.waitFor()));
 const {width,height}=await page.evaluate(()=>({width:innerWidth,height:innerHeight}));
 await page.mouse.move(width-2,height-2);
 const boxes=await Promise.all(controls.map(control=>control.boundingBox()));
 const resting=await Promise.all(controls.map(background));
 const hover=await page.evaluate(()=>{
  const node=document.createElement('span');
  node.style.backgroundColor='var(--proteus-control-hover)';
  document.body.append(node);
  const value=getComputedStyle(node).backgroundColor;node.remove();return value;
 });
 for(const [index,control] of controls.entries()){
  const box=boxes[index];
  const position={x:Math.min(8,box.width/4),y:box.height/2};
  if(expectHover)await control.hover({position});
  else await page.mouse.move(box.x+position.x,box.y+position.y);
  if(expectHover)assert.equal(await control.evaluate(node=>node.matches(':hover')),true,selectors[index]);
  const enabled=!await control.evaluate(node=>node.matches(':disabled,[aria-disabled=true]')||Boolean(node.closest('[inert]')));
  const expected=[...resting];
  if(enabled&&expectHover)expected[index]=hover;
  assert.deepEqual(await Promise.all(controls.map(background)),expected,selectors[index]+' highlights only its own enabled hit area');
 }
 await page.mouse.move(width-2,height-2);
 assert.deepEqual(await Promise.all(controls.map(background)),resting,'leaving the strip restores resting colors');
 assert.deepEqual(await Promise.all(controls.map(control=>control.boundingBox())),boxes,'hover leaves control dimensions unchanged');
}
