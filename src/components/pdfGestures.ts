// Keep the paper point under the gesture midpoint fixed while the viewport moves.
export function pdfGestures(host:HTMLElement, onZoom:(scale:number)=>void) {
  let scale=1;
  let pinch:{distance:number;x:number;y:number}|null=null;
  let single:Touch|null=null;
  function transform(next:number,oldX:number,oldY:number,x:number,y:number) {
    const bounds=host.getBoundingClientRect();
    const left=(host.scrollLeft+oldX-bounds.left)/scale;
    const top=(host.scrollTop+oldY-bounds.top)/scale;
    scale=Math.max(.65,Math.min(6,next));
    host.style.setProperty("--paper-zoom",String(scale));
    host.scrollLeft=left*scale-(x-bounds.left);
    host.scrollTop=top*scale-(y-bounds.top);
    onZoom(scale);
  }
  function wheel(e:WheelEvent){
    if(!e.ctrlKey)return;
    e.preventDefault();
    transform(scale*Math.exp(-e.deltaY*.012),e.clientX,e.clientY,e.clientX,e.clientY);
  }
  function pair(list:TouchList) {
    const [a,b]=[list[0],list[1]];
    return {distance:Math.max(1,Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)),
      x:(a.clientX+b.clientX)/2,y:(a.clientY+b.clientY)/2};
  }
  function start(e:TouchEvent) {
    pinch=e.touches.length===2?pair(e.touches):null;
    single=e.touches.length===1?e.touches[0]:null;
    if(pinch)e.preventDefault();
  }
  function move(e:TouchEvent) {
    if(e.touches.length===2 && pinch){
      e.preventDefault();const current=pair(e.touches);
      transform(scale*current.distance/pinch.distance,pinch.x,pinch.y,current.x,current.y);pinch=current;
    }else if(single && e.touches.length===1 && !window.getSelection()?.toString()){
      const t=e.touches[0];host.scrollBy(single.clientX-t.clientX,single.clientY-t.clientY);single=t;
    }
  }
  let safariScale=1;
  type Gesture=Event & {scale:number;clientX:number;clientY:number};
  function gesture(e:Event){
    e.preventDefault();const g=e as Gesture;
    if(e.type==="gesturestart"){safariScale=1;return;}
    if(pinch)return;
    const r=host.getBoundingClientRect(),x=g.clientX||r.left+r.width/2,y=g.clientY||r.top+r.height/2;
    transform(scale*g.scale/safariScale,x,y,x,y);safariScale=g.scale;
  }
  host.addEventListener("wheel",wheel,{passive:false});
  host.addEventListener("touchstart",start,{passive:false});host.addEventListener("touchmove",move,{passive:false});
  host.addEventListener("touchend",start);host.addEventListener("touchcancel",start);
  host.addEventListener("gesturestart",gesture,{passive:false});host.addEventListener("gesturechange",gesture,{passive:false});
  function reset(){scale=1;host.style.setProperty("--paper-zoom","1");host.scrollTo(0,0);onZoom(1);}
  return {reset,destroy(){
    host.removeEventListener("wheel",wheel);host.removeEventListener("touchstart",start);
    host.removeEventListener("touchmove",move);host.removeEventListener("touchend",start);host.removeEventListener("touchcancel",start);
    host.removeEventListener("gesturestart",gesture);host.removeEventListener("gesturechange",gesture);
  }};
}
