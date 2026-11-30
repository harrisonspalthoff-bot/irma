import {Info} from 'lucide-react';
import './OrderExamples.css';
const money=(value:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(value);
/** Elapsed hours from incident start as a calendar day, matching the day counts on the front page. */
const dayOf=(h:any)=>typeof h==='number'&&Number.isFinite(h)?'day '+Math.max(1,Math.ceil(h/24)):'not shipped';
const daysText=(h:any)=>{if(typeof h!=='number'||!Number.isFinite(h))return 'not shipped';const d=Math.round(h/24*10)/10;return d+(d===1?' day':' days');};
export function OrderExamples({data,runKey,mode,error,onShowSource}:{data:any;runKey:string|null;mode:string;error?:string;onShowSource?:()=>void}){
 if(!data)return <section className="order-example-view"><h2>Order-level impact not available</h2><p>{mode==='foundry'?'The authenticated V5 Order Impact rows are unavailable for this run.':'No subset was published for this exact reference run. Other profiles and recovery bands are not extrapolated.'}{error?' · '+error:''}</p><p>For an exact customer assessment, individual orders must be joined to the current scenario, production routes, shipping constraints and customer-approved financial records.</p></section>;
 if(data.scenarioKey!==runKey)throw new Error('Order sample does not match the selected scenario');
 return <section className="order-example-view">
  <div className="inspector-section-tag">EXACT SOURCE SUBSET · FICTIONAL TEMPLATE</div>
  <h2>Which orders arrive late?</h2>
  <p>The selected fictional run has <strong>{data.totalOrders} orders</strong> and <strong>{data.lateOrders} late or unshipped</strong>. {typeof data.baselineLateOrders==='number'&&<span>Of these, <strong>{data.baselineLateOrders}</strong> were already late in the undisrupted baseline; <strong>{data.newlyLateOrders}</strong> became newly late under this run, and <strong>{data.additionallyDelayedOrders}</strong> experienced an additional modeled shipment delay.</span>} The cards show the <strong>{data.rows.length} most delayed with a modeled ship date</strong>. {data.unshippedOrders>0&&<span>{data.unshippedOrders} late orders have no modeled ship date.</span>}</p>
  <div className="order-example-grid">{data.rows.map((order:any)=> <article className="order-example-card" key={order.order_id}>
   <div className="order-example-header"><b>{order.order_id}</b><span>{order.customer}</span><strong>{order.days_late} days past due</strong></div>
   <div className="order-example-timing"><span>Scheduled shipment <b>{dayOf(order.baseline_ship_h)}</b></span><span>Modeled shipment <b>{dayOf(order.ship_h)}</b></span><span>Delay from plan <b>{daysText(order.ship_delay_h)}</b></span></div>
   <div className="order-example-meta">Order face value: <strong>{money(order.value_usd)}</strong> · not the loss amount{order.penalty_status==='CONDITIONAL_SYNTHETIC_CLAUSE'?' · contractual clause hypothetical':''}</div>
  </article>)}</div>
  {Array.isArray(data.allRows)&&<details className="regulatory-disclosure">
   <summary>All {data.totalOrders} orders in this run</summary>
   <div className="order-register-scroll">
    <table className="order-register">
     <caption>Elapsed hours from incident start</caption>
     <thead><tr>{['Order','Due','Scheduled ship','Modeled ship','Delay','Late days','Status'].map(label=><th key={label} scope="col">{label}</th>)}</tr></thead>
     <tbody>{data.allRows.map((order:any)=><tr key={order.order_id}>
      <th scope="row">{order.order_id}</th><td>{order.due_h}</td><td>{order.baseline_ship_h}</td>
      <td>{order.ship_h??'Not shipped'}</td><td>{order.ship_delay_h??'Not shipped'}</td><td>{order.days_late??'Not shipped'}</td>
      <td>{order.ship_h===null?'Late · no ship date':order.status==='LATE'?'Late':'On time'}</td>
     </tr>)}</tbody>
    </table>
   </div>
  </details>}
  <div className="order-example-evidence"><Info size={15}/><div>These are source-matched order consequences from the selected fictional scenario, not customer orders. The source does not establish which specific machine caused any particular order delay, or how much margin is permanently lost. Do not add order values or conditional penalties to the operating subtotal.</div></div>
  {data.sourceZipSha256
   ? <p className="order-example-source">Source: the fictional V5 reference package.{onShowSource&&<> <button type="button" className="m4-link-button" onClick={onShowSource}>Source package details</button></>}</p>
   : <p className="order-example-source">Source: <code>{data.sourceEntry??'Scenario-matched native V5 order impact rows'}</code>. These are the fictional reference orders supplied through the authenticated Foundry reader, not a manufacturer's actual purchase orders.</p>}
 </section>;
}
