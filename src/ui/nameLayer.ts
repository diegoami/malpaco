import {s} from './dom';

/**
 * The active country's name, drawn once more above every country: a name lives inside its own
 * country, so a country painted later (often the chosen target) could cover it. SVG has no
 * z-index, and moving the country to the end would change the keyboard order, so the copy is the
 * last group painted, and the camera grows and turns it upright with the labels.
 * Active means hovered, else focused, else selected. Presentation only; it takes no pointer.
 */
export class NameLayer {
 readonly el:SVGGElement;
 private readonly anchor:SVGTextElement;
 private readonly text:SVGTextElement;
 /** T181: a macroregion map's area line (macroregion, landmass, bonus); empty elsewhere. */
 private readonly area:SVGTextElement;
 private hover:SVGGElement|null=null;
 private focus:SVGGElement|null=null;
 private selected:SVGGElement|null=null;
 constructor(private readonly nodes:readonly SVGGElement[]){
  // The camera places a label group by its count; this hidden count carries the active anchor.
  this.anchor=s('text',{class:'count',visibility:'hidden'});
  this.text=s('text',{class:'name'});
  this.area=s('text',{class:'area'});
  this.el=s('g',{class:'name-top','aria-hidden':'true',display:'none'},this.anchor,this.text,this.area);
  for(const n of nodes){
   n.addEventListener('pointerenter',()=>{this.hover=n;this.sync();});
   n.addEventListener('pointerleave',()=>{if(this.hover===n){this.hover=null;this.sync();}});
   n.addEventListener('focus',()=>{this.focus=n;this.sync();});
   n.addEventListener('blur',()=>{if(this.focus===n){this.focus=null;this.sync();}});
  }
 }
 select(id:string|null){this.selected=this.nodes.find(n=>n.dataset['country']===id)??null;this.sync();}
 private sync(){
  const node=this.hover??this.focus??this.selected,label=node?.querySelector<SVGGElement>('.country-label'),name=label?.querySelector<SVGTextElement>('.name'),count=label?.querySelector<SVGTextElement>('.count');
  if(!label||!name||!count){this.el.setAttribute('display','none');return;}
  for(const a of ['x','y'])this.anchor.setAttribute(a,count.getAttribute(a)!),this.text.setAttribute(a,name.getAttribute(a)!);
  this.text.textContent=name.textContent;
  const area=label.querySelector<SVGTextElement>('.area');
  if(area){for(const a of ['x','y'])this.area.setAttribute(a,area.getAttribute(a)!);this.area.textContent=area.textContent;this.area.removeAttribute('display');}else this.area.setAttribute('display','none');
  const transform=label.getAttribute('transform');
  if(transform)this.el.setAttribute('transform',transform);else this.el.removeAttribute('transform');
  this.el.removeAttribute('display');
  this.fit(this.text);this.fit(this.area);
 }
 /**
  * Keeps a line inside the visible map (#496: on a phone the area line of a region near the edge
  * ran off the screen). The line stays centred on its region unless that would cut it; then it
  * slides inward just enough, or centres on the map when it is wider than the map.
  */
 private fit(line:SVGTextElement){
  line.removeAttribute('dx');
  const svg=line.ownerSVGElement;
  if(!svg||line.getAttribute('display')==='none'||typeof line.getBBox!=='function')return;
  const box=line.getBoundingClientRect(),view=svg.getBoundingClientRect();
  if(!box.width)return;
  const margin=4,left=Math.max(view.left,0)+margin,right=Math.min(view.right,window.innerWidth)-margin;
  const shift=box.width>right-left?(left+right-box.left-box.right)/2:box.right>right?right-box.right:box.left<left?left-box.left:0;
  if(shift)line.setAttribute('dx',String(shift*line.getBBox().width/box.width));
 }
}
