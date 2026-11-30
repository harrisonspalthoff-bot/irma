import {useEffect,useId,useRef,useState} from 'react';
import {TIMING_TEXT,TIMING_COLOR,chartHorizon,whole} from './scenarioPresentation.js';

type Series={id:string;label:string;color:string;points:Array<{day:number;orders:number}>;selected:boolean};

/** Extra orders waiting to ship, by elapsed day, one line per detection timing. Same SVG pattern as the former recovery chart. */
export function BacklogChart({series,caption}:{series:Series[];caption:string}){
 const titleId=useId();
 const box=useRef<HTMLDivElement|null>(null);
 const [width,setWidth]=useState(720);
 useEffect(()=>{const el=box.current;if(!el)return;const update=()=>setWidth(Math.max(280,Math.round(el.clientWidth)));update();
  if(typeof ResizeObserver==='undefined')return;const ro=new ResizeObserver(update);ro.observe(el);return ()=>ro.disconnect();},[]);
 const horizon=chartHorizon(series.map(s=>s.points));
 const visible=series.map(s=>({...s,points:s.points.filter(p=>p.day<=horizon)}));
 const peak=Math.max(1,...visible.flatMap(s=>s.points.map(p=>p.orders)));
 // Round tick steps (1, 2, 2.5 or 5 times a power of ten) so axis labels read as plain numbers.
 const raw=peak/4,pow=Math.pow(10,Math.floor(Math.log10(raw)));
 const stepY=[1,2,2.5,5,10].map(m=>m*pow).find(v=>v>=raw)??10*pow;
 const yMax=Math.ceil(peak/stepY)*stepY;
 const W=width,H=Math.round(Math.min(220,Math.max(170,width*.36))),L=40,R=14,T=10,B=42;
 const x=(day:number)=>L+day*(W-L-R)/Math.max(1,horizon);
 const y=(v:number)=>T+(H-T-B)*(1-v/yMax);
 const line=(pts:Array<{day:number;orders:number}>)=>['M'+x(0).toFixed(1)+' '+y(0).toFixed(1),...pts.map(p=>'L'+x(p.day).toFixed(1)+' '+y(p.orders).toFixed(1))].join(' ');
 const ticks=Array.from({length:Math.round(yMax/stepY)+1},(_,i)=>i*stepY);
 const step=horizon<=30?7:horizon<=120?(W<500?60:30):(W<500?120:60);
 const dayTicks=Array.from({length:Math.floor(horizon/step)+1},(_,i)=>i*step);
 const ordered=[...visible].sort((a,b)=>Number(a.selected)-Number(b.selected));
 return <figure className="ir-chart">
  <figcaption id={titleId}>{caption}</figcaption>
  <div className="ir-chart-legend">{series.map(s=><span key={s.id} className={s.selected?'is-selected':''}><i style={{background:s.color}}/>{s.label}</span>)}</div>
  <div ref={box} className="ir-chart-box"><svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-labelledby={titleId}>
   <desc>{series.map(s=>s.label+': peak '+whole(Math.max(0,...s.points.map(p=>p.orders)))+' orders').join('; ')}</desc>
   {ticks.map(t=><g key={t}><line x1={L} x2={W-R} y1={y(t)} y2={y(t)} stroke="#a9c2d0" strokeOpacity={t===0?.45:.12}/><text x={L-8} y={y(t)+4} textAnchor="end" fontSize="12" fill="#9fb3c1">{whole(t)}</text></g>)}
   {dayTicks.map(d=><text key={d} x={x(d)} y={H-B+17} textAnchor="middle" fontSize="12" fill="#9fb3c1">{d}</text>)}
   <text x={W-R} y={H-3} textAnchor="end" fontSize="12" fill="#9fb3c1">Days since the incident</text>
   {ordered.map(s=><path key={s.id} d={line(s.points)} fill="none" stroke={s.color} strokeWidth={s.selected?2.75:1.5} strokeOpacity={s.selected?1:.75} strokeLinejoin="round" data-timing={s.id}/>)}
  </svg></div>
 </figure>;
}

export function timingSeries(summaries:Record<string,any>,selected:string,series:(s:any)=>Array<{day:number;orders:number}>):Series[]{
 return Object.keys(TIMING_TEXT).filter(t=>summaries[t]?.available).map(t=>({id:t,label:TIMING_TEXT[t as keyof typeof TIMING_TEXT].label,color:TIMING_COLOR[t as keyof typeof TIMING_COLOR],points:series(summaries[t]),selected:t===selected}));
}
