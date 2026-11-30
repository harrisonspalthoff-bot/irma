import './OrderExamples.css';
/** Package identity for the order examples, shown in the Evidence drawer rather than in step 5. */
export function OrderSourceDetails({data}:{data:any}){
 if(!data?.sourceZipSha256)return <p className="m4-step-note">No source package is recorded for the order examples of this run.</p>;
 return <section aria-label="Order example source package">
  <h3>Order examples: source package</h3>
  <p className="order-example-source">Backend ZIP SHA-256: <code>{data.sourceZipSha256}</code></p>
  <p className="order-example-source">Entry: <code>{data.sourceEntry}</code></p>
 </section>;
}
