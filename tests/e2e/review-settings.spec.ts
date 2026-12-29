import {expect,test} from '@playwright/test';
import {openSurface,visitGame} from './shell';

test.beforeEach(({},info)=>test.skip(info.project.name!=='1280x800','explicit viewport matrix'));

for(const [width,height] of [[390,844],[360,640],[320,640],[844,390]] as const){
 test(`T212 #572 ${width}x${height}: every Settings option fits when selected`,async({page})=>{
  await page.setViewportSize({width,height});
  await visitGame(page,'/?seed=23');
  await openSurface(page,'menu');
  await page.evaluate(()=>document.fonts.ready);
  const drawer=page.getByRole('dialog',{name:'Settings',exact:true});
  await expect(drawer.getByRole('combobox')).toHaveCount(10);
  for(const select of await drawer.getByRole('combobox').all()){
   const values=await select.locator('option').evaluateAll(options=>options.map(option=>(option as HTMLOptionElement).value));
   for(const value of values){
    await select.selectOption(value);
    const {text,required,available}=await select.evaluate(node=>{
     const select=node as HTMLSelectElement,style=getComputedStyle(select);
     const text=select.selectedOptions[0]!.text;
     const probe=document.createElement('span');
     probe.textContent=text;
     Object.assign(probe.style,{position:'fixed',visibility:'hidden',whiteSpace:'pre',
      fontFamily:style.fontFamily,fontSize:style.fontSize,fontWeight:style.fontWeight,
      fontStretch:style.fontStretch,letterSpacing:style.letterSpacing,textTransform:style.textTransform});
     document.body.append(probe);
     const required=probe.getBoundingClientRect().width+parseFloat(style.paddingLeft)+parseFloat(style.paddingRight)+24;
     probe.remove();
     return {text,required,available:select.clientWidth};
    });
    expect.soft(required,text).toBeLessThanOrEqual(available);
   }
  }
  await drawer.getByLabel('Button labels',{exact:true}).selectOption('auto');
  await drawer.getByLabel('Failed attack',{exact:true}).selectOption('keep');
  await drawer.locator('.game-drawer-content').evaluate(node=>node.scrollTop=0);
  await page.screenshot({path:test.info().outputPath(`settings-${width}.png`)});
 });
}

for(const [width,height] of [[390,844],[1280,800]] as const){
 test(`T212 #575 ${width}x${height}: Scoreboard is reachable on first opening Settings`,async({page})=>{
  await page.setViewportSize({width,height});
  await visitGame(page,'/?seed=23');
  await openSurface(page,'menu');
  const scoreboard=page.getByRole('button',{name:'Scoreboard',exact:true});
  await expect(scoreboard).toBeInViewport({ratio:1});
  await scoreboard.click();
  await expect(page.getByRole('dialog',{name:'Scoreboard',exact:true})).toBeVisible();
  await page.screenshot({path:test.info().outputPath(`scoreboard-${width}.png`)});
 });
}
