import { useEffect,useId,useRef,useState,type PointerEvent } from 'react';
import { money,type Currency } from '../shared/contracts';

type Point={day:string;amount:number};
const formatTick=(value:number)=>new Intl.NumberFormat('en',{notation:'compact',maximumFractionDigits:1}).format(value);

function scale(amount:number){
  const guess=Math.max(1,amount/4);
  const magnitude=10**Math.floor(Math.log10(guess));
  const step=( [1,2,2.5,5,10].find(candidate=>candidate*magnitude>=guess)??10)*magnitude;
  return step;
}

export function SalesTrend({trend,currency,comparison,metric='netSales',interval='Daily'}:{
  trend:Point[];currency:Currency;comparison?:Point[];metric?:'netSales'|'revenue'|'orders';interval?:string;
}){
  const chart=useRef<HTMLDivElement>(null),trackId=useId();
  const [width,setWidth]=useState(620),[height,setHeight]=useState(235);
  const [active,setActive]=useState<number|null>(null);
  useEffect(()=>{
    if(!chart.current)return;
    const observer=new ResizeObserver(([box])=>{
      setWidth(Math.max(190,Math.round(box.contentRect.width)));
      setHeight(Math.max(140,Math.round(box.contentRect.height)));
    });
    observer.observe(chart.current);
    return ()=>observer.disconnect();
  },[]);
  if(!trend.length)return <p>No sales in this period.</p>;
  const padding={left:43,right:13,top:9,bottom:23};
  const innerWidth=width-padding.left-padding.right;
  const bottom=height-padding.bottom;
  const step=scale(Math.max(...trend.map(p=>p.amount),...(comparison??[]).map(p=>p.amount)));
  const maximum=step*4;
  const points=trend.map(({day,amount},i)=>({day,amount,x:padding.left+innerWidth*i/Math.max(1,trend.length-1),y:bottom-(bottom-padding.top)*amount/maximum}));
  const line=points.map((p,i)=>(i?'L':'M')+p.x+' '+p.y).join(' ');
  const prior=comparison?.map((point,i)=>(i?'L':'M')+(padding.left+innerWidth*i/Math.max(1,comparison.length-1))+' '+(bottom-(bottom-padding.top)*point.amount/maximum)).join(' ');
  const area=line+' L'+points.at(-1)!.x+' '+bottom+' H'+padding.left+' Z';
  const displayed=active===null?undefined:points[Math.min(active,points.length-1)];
  const tickCount=width<365?3:6;
  const labels=Array.from({length:Math.min(tickCount,trend.length)},(_,i)=>Math.round(i*(trend.length-1)/Math.max(1,tickCount-1)));

  function hover(event:PointerEvent<HTMLDivElement>){
    if(event.pointerType==='touch')return;
    const x=event.clientX-event.currentTarget.getBoundingClientRect().left-padding.left;
    setActive(Math.max(0,Math.min(points.length-1,Math.round(x/innerWidth*(points.length-1)))));
  }

  const title=metric==='orders'?'order volume':metric==='revenue'?'collected revenue':'net sales';
  const value=(amount:number)=>metric==='orders'?amount+' orders':money(amount*100,currency);
  return <div ref={chart} className="trend-track" tabIndex={0} role="group" aria-label={interval+' '+title+' chart. Use the arrow keys to inspect values.'}
    onPointerMove={hover} onPointerLeave={()=>setActive(null)} onBlur={()=>setActive(null)}
    onKeyDown={event=>{
      if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
      event.preventDefault();
      const index=active??0;
      setActive(event.key==='Home'?0:event.key==='End'?points.length-1:Math.max(0,Math.min(points.length-1,index+(event.key==='ArrowLeft'?-1:1))));
    }}>
    <svg width="100%" height="100%" viewBox={'0 0 '+width+' '+height} aria-hidden="true">
      <defs><linearGradient id={trackId} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#a0c000" stopOpacity=".24"/><stop offset="100%" stopColor="#a0c000" stopOpacity="0"/></linearGradient></defs>
      {[0,1,2,3,4].map(tick=>{
        const y=bottom-(bottom-padding.top)*tick/4;
        return <g key={tick}><line x1={padding.left} x2={width-padding.right} y1={y} y2={y} stroke="var(--border)" strokeDasharray="3 4"/>
          <text x={padding.left-8} y={y+3} textAnchor="end">{formatTick(tick*step)}</text></g>;
      })}
      <path d={area} fill={'url(#'+trackId+')'}/>
      {prior&&<path d={prior} fill="none" stroke="var(--info)" strokeWidth="1.4" strokeDasharray="4 4"/>}
      <path d={line} fill="none" stroke="var(--accent-ink)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round"/>
      {labels.map(i=><text key={i} x={points[i].x} y={height-6} textAnchor={i===0?'start':i===points.length-1?'end':'middle'}>{points[i].day}</text>)}
      {displayed&&<><line x1={displayed.x} x2={displayed.x} y1={padding.top} y2={bottom} stroke="var(--muted)" strokeDasharray="3 3"/>
        <circle cx={displayed.x} cy={displayed.y} r="4" fill="var(--accent-ink)"/></>}
    </svg>
    {displayed&&<p className="trend-tooltip" role="status" style={{left:Math.max(3,Math.min(width-157,displayed.x+12)),top:Math.max(3,Math.min(height-65,displayed.y-15))}}><span>{displayed.day}</span><strong>{value(displayed.amount)}</strong>{active!==null&&comparison?.[active]&&<span>Previous {value(comparison[active].amount)}</span>}</p>}
  </div>;
}
