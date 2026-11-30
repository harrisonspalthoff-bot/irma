/**
 * Browser acceptance for the SYNTHETIC React build only (simplified answer page).
 * This does NOT certify Foundry auth, SDK reads or production data.
 * Run only after building with VITE_IRMA_SOURCE=synthetic and starting `vite preview`.
 * Screenshots go to smoke-artifacts/.
 */
import {chromium} from 'playwright';
import {mkdirSync} from 'node:fs';
import {plantProfiles} from '../src/v5/plantProfiles.js';
const PRESET=Object.fromEntries(Object.entries(plantProfiles).map(([k,v])=>[k,v.label]));

const ORIGIN=process.env.IRMA_SMOKE_ORIGIN||'http://127.0.0.1:4173';
// Reading words outside the floor map (equipment names and state tags are map labels, counted separately).
const WORD_LIMIT=260;
mkdirSync('smoke-artifacts',{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.IRMA_CHROMIUM_PATH||undefined,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const errors=[];
const fail=(name,msg)=>{throw new Error(name+': '+msg);};
const esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');

async function checkViewport(viewport,name){
 const page=await browser.newPage({viewport,deviceScaleFactor:1});
 page.on('pageerror',e=>errors.push(name+' page error: '+e.message));
 page.on('console',m=>{if(m.type()==='error')errors.push(name+' console error: '+m.text());});
 const shot=async(label,full=false)=>page.screenshot({path:`smoke-artifacts/${name}-${label}.png`,fullPage:full,animations:'disabled'});
 await page.goto(ORIGIN,{waitUntil:'networkidle',timeout:60000});
 await page.getByRole('heading',{name:'What a cyber incident does to the plant'}).waitFor({state:'attached',timeout:60000});
 const mobile=viewport.width<861;
 const answer=page.getByTestId('answer');
 const hero=page.getByTestId('true-cost-value');
 const other=page.getByTestId('true-cost-other');
 const factValues=()=>page.locator('.ir-facts [data-kpi] strong').allInnerTexts();
 const kpiValues=async()=>[await hero.innerText(),...await factValues()];
 const waitAnswer=async()=>{await answer.waitFor();if(!(await answer.innerText()).trim())fail(name,'blank answer sentence');};
 // The three choices: the left rail on wide screens, a sheet behind one summary line on phones.
 const choices=async fn=>{
  if(!mobile)return fn();
  await page.locator('.ir-summary').click();
  const sheet=page.getByRole('dialog',{name:'Scenario choices'});
  await sheet.waitFor();
  await fn();
  if(await sheet.count())await sheet.getByRole('button',{name:'Show the answer'}).click();
 };
 const closeTop=async label=>{const d=page.getByRole('dialog',{name:label});await d.getByRole('button',{name:'Close details'}).click();await d.waitFor({state:'detached'});};
 // Breakdown items (unrounded data-amount) sum to the total within $1; idle wages and delayed profit are never items.
 const checkBreakdown=async label=>{
  const bd=page.getByTestId('breakdown');
  const total=Number(await bd.getAttribute('data-total'));
  const items=await bd.locator('[data-item]').evaluateAll(n=>n.map(x=>({id:x.getAttribute('data-item'),amount:x.getAttribute('data-amount')})));
  const sum=items.filter(i=>i.amount!==''&&i.amount!==null).reduce((x,i)=>x+Number(i.amount),0);
  if(Math.abs(sum-total)>1)fail(name,label+': breakdown items sum to '+sum+' not '+total);
  if(items.some(i=>i.id==='idle'||i.id==='delayed'))fail(name,label+': idle wages or delayed profit inside the total');
  if(await bd.locator('.ir-items [data-testid="delayed"]').count())fail(name,label+': delayed profit inside the item list');
  const headline=Number(await hero.getAttribute('data-amount'));
  if(Math.abs(headline-total)>0.005)fail(name,label+': headline differs from breakdown total');
  return {total,items:items.length};
 };
 // Visible text of the main view without chart tick labels (axis numbers are not key numbers).
 // Visible text of the answer (choices rail, chart ticks, and the floor map excluded: axis numbers and map labels are not key numbers).
 const hiddenText=(root,hide)=>page.evaluate(([root,hide])=>{const nodes=[...document.querySelectorAll(hide)];const prior=nodes.map(n=>n.style.display);nodes.forEach(n=>n.style.display='none');const t=document.querySelector(root).innerText;nodes.forEach((n,i)=>n.style.display=prior[i]);return t;},[root,hide]);
 const mainText=()=>hiddenText('.ir-layout','.ir-layout svg, .ir-rail, .m4-floor-view, .ir-summary');
 const checkOnce=async label=>{
  const text=await mainText();
  const keys=[await hero.innerText(),...(await other.count()?[await other.locator('.ir-other-value').innerText()]:[]),...await factValues(),await page.getByTestId('delayed').locator('strong').innerText()];
  if(await page.getByTestId('not-added-idle').count())keys.push(await page.getByTestId('not-added-idle').locator('strong').innerText());
  for(const k of keys){
   const n=(text.match(new RegExp('(?<![\\d,.$])'+esc(k.replace(/^At least\s*/,''))+'(?!\\d|,\\d|\\.\\d)','g'))||[]).length;
   if(n!==1)fail(name,label+': key number '+k+' appears '+n+' times in the main view');
  }
  return keys.length;
 };
 const countWords=t=>t.split(/\s+/).filter(Boolean).length;
 const wordCount=async()=>countWords(await hiddenText('body','.m4-floor-view'));
 const totalWords=async()=>countWords(await page.locator('body').innerText());
 // WCAG contrast of visible text against its nearest opaque background.
 const checkContrast=async label=>{
  const worst=await page.evaluate(()=>{
   const parse=c=>{const m=c.match(/[\d.]+/g);return m?m.map(Number):[0,0,0,0];};
   const lum=([r,g,b])=>{const f=v=>{v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4);};return .2126*f(r)+.7152*f(g)+.0722*f(b);};
   const bgOf=el=>{for(let n=el;n;n=n.parentElement){const c=parse(getComputedStyle(n).backgroundColor);if(c.length<4||c[3]>0.5)return c;}return [255,255,255];};
   const sel='.ir-hero strong,.ir-other,.ir-plain,.ir-alt,.ir-facts dt,.ir-facts dd,.ir-items li,.ir-outside,.ir-tag,.ir-small,.ir-speed-line,.ir-choice h2,.ir-seg button,.ir-timing button,.ir-switch button,.m4-floor-head p,.m4-floor-legend span,.ir-chart-legend span,.ir-chart figcaption,.ir-top h1,.ir-views button,.ir-build';
   let min={ratio:99,text:''};
   for(const el of document.querySelectorAll(sel)){
    if(!el.getClientRects().length||!el.innerText.trim())continue;
    const st=getComputedStyle(el);if(st.visibility==='hidden')continue;
    const a=lum(parse(st.color)),b=lum(bgOf(el));const r=(Math.max(a,b)+.05)/(Math.min(a,b)+.05);
    if(r<min.ratio)min={ratio:Math.round(r*100)/100,text:el.innerText.trim().slice(0,40)};
   }
   return min;
  });
  if(worst.ratio<4.5)fail(name,label+': text contrast '+worst.ratio+' below 4.5 for "'+worst.text+'"');
  console.log('CONTRAST '+JSON.stringify({viewport:name,label,...worst}));
 };

 // 1. First answer: one dominant number, its range, three facts
 await waitAnswer();
 if(await page.locator('.ir-facts [data-kpi]').count()!==3)fail(name,'three facts required');
 if(await page.locator('.ir-context').count())fail(name,'the hero must not restate the choices');
 if(!/^Spent or lost for good/.test(await answer.innerText()))fail(name,'plain sentence missing');
 if(await page.getByRole('navigation',{name:'Scenario steps'}).count())fail(name,'old stepper still rendered');
 for(const [label,loc] of [['true cost',hero],['range (other case)',other]]){
  const box=await loc.boundingBox();
  if(!box||box.y+box.height>viewport.height)fail(name,label+' is below the fold');
  console.log('ABOVE_FOLD '+JSON.stringify({viewport:name,label,bottom:Math.round(box.y+box.height),height:viewport.height}));
 }
 if(await hero.getAttribute('data-case')!=='typical')fail(name,'typical case must be the default');
 // Default scenario: IT to OT; both recovery paths stated (overtime headline, ship-late line).
 await choices(async()=>{if(await page.getByRole('group',{name:'Incident type'}).getByRole('button',{name:'IT to OT',exact:true}).getAttribute('aria-pressed')!=='true')fail(name,'IT to OT must be the default incident');});
 if(!/^Shipping late: \$[\d,]+, \$[\d,]+ (less|more)/.test(await page.getByTestId('ship-late').innerText()))fail(name,'ship-late path missing or without its comparison');
 const words=await wordCount();
 if(words>=WORD_LIMIT)fail(name,'visible reading words before any panel opens (floor map excluded): '+words);
 const allWords=await totalWords();
 // Dark theme: the page background is dark and all checked text meets 4.5:1.
 const bg=await page.evaluate(()=>getComputedStyle(document.querySelector('.ir-app')).backgroundColor);
 if(!/rgb\((\d+), (\d+), (\d+)\)/.test(bg)||bg.match(/\d+/g).slice(0,3).map(Number).some(v=>v>60))fail(name,'page background is not dark: '+bg);
 await checkContrast('default');
 // The factory floor is on the main view and visible on load, without a click.
 const floorTitle=await page.locator('#floor-title').boundingBox();
 if(!floorTitle||floorTitle.y>viewport.height)fail(name,'floor is not visible on load');
 if(await page.getByRole('button',{name:'See what stops on the floor'}).count())fail(name,'floor must not sit behind a button');
 if(!mobile){const fb=await page.locator('.factory-svg-fallback').boundingBox();if(!fb||fb.y>viewport.height-150)fail(name,'isometric floor must start on the first screen');}
 const once=await checkOnce('default');
 const height=await page.evaluate(()=>document.documentElement.scrollHeight);
 console.log('WORDS '+JSON.stringify({viewport:name,words,allWords,keyNumbersOnce:once,pageHeight:height}));
 console.log('BREAKDOWN '+JSON.stringify({viewport:name,...await checkBreakdown('default')}));
 await shot('01-landing');
 await shot('01-landing-full',true);

 // 2. One global case switch changes every number
 const typicalKpis=(await kpiValues()).join('|');
 const typicalHero=await hero.innerText();
 const badHero=await other.locator('.ir-other-value').innerText();
 const typicalDelayed=await page.getByTestId('delayed').locator('strong').innerText();
 await page.getByRole('group',{name:'Case'}).getByRole('button',{name:'Bad case',exact:true}).click();
 if(await hero.innerText()!==badHero)fail(name,'bad case switch did not show the bad-case cost');
 if(await other.locator('.ir-other-value').innerText()!==typicalHero)fail(name,'bad case view must show the typical cost once as the range');
 if((await kpiValues()).join('|')===typicalKpis)fail(name,'bad case did not change the facts');
 if(await page.getByTestId('delayed').locator('strong').innerText()===typicalDelayed)fail(name,'bad case did not change delayed profit');
 await checkBreakdown('bad case');
 await checkOnce('bad case');
 await shot('02-bad-case');
 await page.getByRole('group',{name:'Case'}).getByRole('button',{name:'Typical',exact:true}).click();
 if((await kpiValues()).join('|')!==typicalKpis)fail(name,'typical case not reproducible');

 // 3. Plant presets change numbers; Custom opens the eight primary inputs
 await choices(async()=>{
  const plantGroup=page.getByRole('group',{name:'Plant size'});
  if(await plantGroup.getByRole('button',{name:PRESET.medium,exact:true}).getAttribute('aria-pressed')!=='true')fail(name,'middle preset must be the default');
  await plantGroup.getByRole('button',{name:PRESET.small,exact:true}).click();
 });
 if((await kpiValues()).join('|')===typicalKpis)fail(name,'small preset did not change the numbers');
 await checkBreakdown('small preset');
 await choices(()=>page.getByRole('group',{name:'Plant size'}).getByRole('button',{name:PRESET.large,exact:true}).click());
 await checkBreakdown('large preset');
 await choices(()=>page.getByRole('group',{name:'Plant size'}).getByRole('button',{name:PRESET.medium,exact:true}).click());
 if((await kpiValues()).join('|')!==typicalKpis)fail(name,'medium preset is not reproducible');
 await choices(async()=>{
  await page.getByRole('group',{name:'Plant size'}).getByRole('button',{name:'Custom plant',exact:true}).click();
  const plantDrawer=page.getByRole('dialog',{name:'Configure plant'});
  await plantDrawer.waitFor();
  const form=plantDrawer.getByRole('region',{name:'Configure plant'});
  if(await form.getByRole('combobox').count()!==8)fail(name,'Configure plant must have eight primary inputs');
  await form.getByLabel('Orders accepted per working day').selectOption('50');
  await shot('03-configure-plant');
  await closeTop('Configure plant');
 });
 if((await kpiValues()).join('|')===typicalKpis)fail(name,'custom orders input did not change the numbers');
 await choices(()=>page.getByRole('group',{name:'Plant size'}).getByRole('button',{name:PRESET.medium,exact:true}).click());

 // 4. Incident types give different numbers; the mechanism library is kept
 const byType={};
 for(const label of ['IT only','IT to OT','OT']){
  await choices(()=>page.getByRole('group',{name:'Incident type'}).getByRole('button',{name:label,exact:true}).click());
  await waitAnswer();
  byType[label]=(await kpiValues()).join('|');
 }
 if(new Set(Object.values(byType)).size!==3)fail(name,'incident types must produce different numbers '+JSON.stringify(byType));
 console.log('INCIDENT_KPIS '+JSON.stringify({viewport:name,...byType}));
 if(!(await page.getByTestId('unverified').count()))fail(name,'OT-only numbers must carry the unverified source tag');
 await choices(async()=>{
  const root=page.locator(mobile?'[role="dialog"][aria-label="Scenario choices"]':'.ir-rail');
  await root.getByText('More options',{exact:true}).click();
  if(await page.getByRole('combobox',{name:'Specific incident mechanism'}).locator('option').count()!==9)fail(name,'detailed incident library lost');
  await root.getByText('More options',{exact:true}).click();
  await page.getByRole('group',{name:'Incident type'}).getByRole('button',{name:'IT to OT',exact:true}).click();
 });
 await waitAnswer();
 if(await page.getByTestId('unverified').count())fail(name,'unverified tag shown on an IT path');

 // 5. Detection timing: four different answers for IT to OT; one backlog line per timing
 const byTiming={};
 for(const label of ['Early warning','During disruption','At outage','Later']){
  await choices(()=>page.getByRole('group',{name:'When the incident is detected'}).getByRole('button',{name:new RegExp('^'+label)}).click());
  await waitAnswer();
  byTiming[label]=(await kpiValues()).join('|');
  if(label==='During disruption')await shot('04-during');
 }
 if(new Set(Object.values(byTiming)).size!==4)fail(name,'IT to OT timings must give four different answers '+JSON.stringify(byTiming));
 console.log('TIMING_KPIS '+JSON.stringify({viewport:name,...byTiming}));
 if(await page.locator('.ir-chart path[data-timing]').count()!==4)fail(name,'backlog chart must have one line per timing');
 await choices(()=>page.getByRole('group',{name:'When the incident is detected'}).getByRole('button',{name:/^At outage/}).click());
 await waitAnswer();
 await checkBreakdown('IT to OT at outage');
 await checkOnce('IT to OT at outage');

 // 6. Faster response: presenter scenario, break-even only with an entered cost
 const speed=page.getByTestId('speed');
 await speed.waitFor();
 if(!/Set by the presenter, not a measured product effect/.test(await speed.innerText()))fail(name,'presenter disclosure missing');
 const avoided=()=>speed.locator('[data-speed="avoided"]').innerText();
 await page.getByRole('group',{name:'Case'}).getByRole('button',{name:'Bad case',exact:true}).click();
 const at20=await avoided();
 await speed.getByLabel('Restoration improvement, percent').fill('40');
 if((await avoided())===at20)fail(name,'improvement percent does not change the avoided cost');
 if(!/Above the reduction reported in published surveys/.test(await speed.innerText()))fail(name,'above-survey warning missing at 40%');
 const pct=speed.getByLabel('Restoration improvement, percent');
 await pct.fill('90');
 if((await pct.inputValue())!=='50')fail(name,'percent field must clamp visibly to 50, shows '+(await pct.inputValue()));
 if(!/Capped at 50%/.test(await page.getByTestId('pct-note').innerText()))fail(name,'clamp note missing');
 await pct.fill('20');
 await page.getByRole('group',{name:'Case'}).getByRole('button',{name:'Typical',exact:true}).click();
 // A cut that avoids nothing never leads with $0: the sentence leads with earlier detection instead.
 await choices(()=>page.getByRole('group',{name:'Incident type'}).getByRole('button',{name:'IT only',exact:true}).click());
 await waitAnswer();
 const lead=page.getByTestId('speed-earlier-lead');
 if(!(await lead.count()))fail(name,'IT only typical: expected the earlier-detection lead when the cut avoids nothing');
 if(!/^Detecting .+ would avoid \$[1-9][\d,]* per incident/.test(await lead.innerText()))fail(name,'earlier-detection lead malformed: '+(await lead.innerText()));
 if(/would avoid \$0\b/.test(await speed.innerText()))fail(name,'speed panel leads with $0');
 await choices(()=>page.getByRole('group',{name:'Incident type'}).getByRole('button',{name:'IT to OT',exact:true}).click());
 await waitAnswer();
 await speed.getByText('Details and break-even',{exact:true}).click();
 if(!/Enter an annual cost/.test(await page.getByTestId('break-even').innerText()))fail(name,'break-even must wait for an annual cost');
 await speed.getByLabel('Annual cost, dollars').fill('25000');
 if(!/\$25,000 a year/.test(await page.getByTestId('break-even').innerText()))fail(name,'break-even line missing');
 await speed.getByLabel('Annual cost, dollars').fill('');
 if(/saves|will save/i.test(await speed.innerText()))fail(name,'speed panel uses "saves"');
 await speed.getByText('Details and break-even',{exact:true}).click();

 // 7. Compare drawer and board brief use the same numbers as the page
 const dashboard=await kpiValues();
 const dashBad=await other.locator('.ir-other-value').innerText();
 const dashDelayed=await page.getByTestId('delayed').locator('strong').innerText();
 await page.getByRole('button',{name:'Compare timings'}).click();
 const compare=page.getByRole('dialog',{name:'Compare detection timings'});
 if(await compare.locator('tbody tr').count()!==4)fail(name,'comparison must list four timings');
 const current=[await compare.locator('tr.is-current td[data-col="typical"]').innerText(),await compare.locator('tr.is-current td[data-col="bad"]').innerText()];
 if(current[0]!==dashboard[0]||current[1]!==dashBad)fail(name,'compare drawer disagrees with the true cost '+JSON.stringify({current,dashboard:[dashboard[0],dashBad]}));
 await shot('05-compare');
 await closeTop('Compare detection timings');
 await page.getByRole('button',{name:'Board brief'}).click();
 const brief=page.getByRole('dialog',{name:'Board brief'});
 await brief.waitFor();
 if(await brief.getByTestId('brief-true-cost').locator('strong').innerText()!==dashboard[0])fail(name,'brief true cost differs from the page');
 if(!(await brief.getByTestId('brief-true-cost-bad').innerText()).includes(dashBad))fail(name,'brief bad case differs from the page');
 const briefFacts=await Promise.all(['down','orders','normal'].map(id=>brief.locator(`.brief-metrics [data-kpi="${id}"] strong`).innerText()));
 if(briefFacts.join('|')!==dashboard.slice(1).join('|'))fail(name,'brief facts differ from the page '+JSON.stringify({briefFacts,dashboard}));
 if(!(await brief.getByTestId('brief-delayed').locator('strong').innerText()).startsWith(dashDelayed))fail(name,'brief delayed profit differs from the page');
 if(/v5\||Q_[A-Z]/.test(await brief.innerText()))fail(name,'raw identifiers in brief');
 await shot('06-brief');
 await page.getByRole('button',{name:'Close board brief'}).click();

 // 8. Floor on the main view: isometric on desktop, grid by default on phones; asset profile opens on click
 const floorArea=page.locator('.ir-floor-area');
 const floorGroup=floorArea.getByRole('group',{name:'Floor view'});
 const expected=mobile?'Grid':'Floor';
 if(await floorGroup.getByRole('button',{name:expected,exact:true}).getAttribute('aria-pressed')!=='true')fail(name,expected+' must be the default floor view');
 if(mobile){
  if(await floorArea.locator('.plant-impact-asset').count()!==21)fail(name,'grid must show 21 assets');
  await floorArea.scrollIntoViewIfNeeded();
  await shot('07-floor-grid');
  await floorGroup.getByRole('button',{name:'Floor',exact:true}).click();
 }
 const factory=floorArea.locator('.factory-svg-fallback');
 await factory.waitFor();
 if(await factory.locator('[data-asset-id]').count()!==21)fail(name,'isometric floor must show 21 assets');
 if(await factory.locator('[data-tile-tint="direct"],[data-tile-tint="constrained"]').count()===0)fail(name,'affected assets must be tinted');
 if(!(await floorArea.locator('.m4-floor-legend [data-legend]').count()))fail(name,'floor legend missing');
 const minLabelPx=await factory.evaluate(el=>{const svg=el.querySelector('svg');const scale=svg.getScreenCTM().a;return Math.min(...[...svg.querySelectorAll('[data-asset-id] text')].map(t=>Number(t.getAttribute('font-size'))*scale));});
 const minAllowed=mobile?11:9;
 if(minLabelPx<minAllowed-0.01)fail(name,'equipment labels render below '+minAllowed+' px ('+minLabelPx.toFixed(2)+')');
 const labelBoxes=await factory.locator('[data-isometric-label]').evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().toJSON()));
 for(let i=0;i<labelBoxes.length;i++)for(let j=i+1;j<labelBoxes.length;j++){const a=labelBoxes[i],b=labelBoxes[j];if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1)fail(name,'overlapping equipment labels');}
 console.log('FLOOR '+JSON.stringify({viewport:name,assets:21,minLabelPx:Number(minLabelPx.toFixed(2))}));
 await factory.scrollIntoViewIfNeeded();
 await shot('07-floor');
 await factory.locator('[data-asset-id="HMC1"]').scrollIntoViewIfNeeded();
 await factory.locator('[data-asset-id="HMC1"]').click();
 await page.getByRole('dialog',{name:'Equipment profile'}).waitFor();
 await shot('07b-asset');
 await page.keyboard.press('Escape');
 await page.getByRole('dialog',{name:'Equipment profile'}).waitFor({state:'detached'});
 if(mobile)await floorGroup.getByRole('button',{name:'Grid',exact:true}).click();
 await page.evaluate(()=>window.scrollTo(0,0));

 // 9. Prepared readiness never blanks the page
 const readinessPreset=async preset=>choices(async()=>{
  await page.getByRole('button',{name:/Plant readiness,/}).click();
  const readiness=page.getByRole('dialog',{name:'Plant readiness'});
  if(await readiness.getByRole('button',{name:'Not sure',exact:true}).count()!==9)fail(name,'nine readiness questions required');
  await readiness.getByRole('button',{name:preset,exact:true}).click();
  await closeTop('Plant readiness');
 });
 await readinessPreset('Prepared example');
 for(const label of ['IT only','IT to OT','OT']){
  await choices(()=>page.getByRole('group',{name:'Incident type'}).getByRole('button',{name:label,exact:true}).click());
  await waitAnswer();
  const text=await answer.innerText();
  if(await page.locator('.ir-facts [data-kpi]').count()===0&&!/Plant readiness/.test(text))fail(name,'prepared readiness left '+label+' without numbers or an explanation');
 }
 await choices(()=>page.getByRole('group',{name:'Incident type'}).getByRole('button',{name:'IT only',exact:true}).click());
 await waitAnswer();
 if(await page.locator('.ir-facts [data-kpi]').count()!==3)fail(name,'prepared IT only must still show the facts');
 if(!(await page.getByTestId('true-cost').count()))fail(name,'prepared IT only must still show the true cost');
 await shot('08-prepared');
 await readinessPreset('Unprepared example');

 // 10. Real incidents: chosen in the incident choices; documented outcome beside the modeled estimate
 const facts={'Boston Scientific':'~$150M','Clorox':'~$24M','Norsk Hydro':'~NOK 800M'};
 const downtimes={};
 for(const [company,fact] of Object.entries(facts)){
  await choices(async()=>{await page.getByRole('group',{name:'Real incident'}).getByRole('button',{name:company}).click();});
  const documented=page.getByRole('region',{name:'Documented outcome'});
  await documented.waitFor();
  if(!(await documented.innerText()).includes(fact))fail(name,company+' documented figure missing');
  if(!(await documented.innerText()).includes('Modeled estimate'))fail(name,'modeled estimate label missing');
  if(await page.getByRole('group',{name:'When the incident is detected'}).count())fail(name,'detection choices must be hidden in a documented case');
  await documented.locator('[data-kpi="down"]').waitFor();
  downtimes[company]=await documented.locator('[data-kpi="down"] strong').innerText();
  if((await documented.locator('tbody tr').count())!==5)fail(name,company+': comparison needs five rows');
  if(!(await documented.innerText()).includes('true cost'))fail(name,company+': modeled true cost missing beside the documented cost');
  if(/\d+\.\d+ ?h\b|\d+\.\d+ (scheduled )?hours/.test(await page.locator('.ir-layout').innerText()))fail(name,'unrounded hours visible in case replay');
  if(company==='Boston Scientific'){
   await shot('09-case-boston',true);
   // Running the case on several plants that share business IT raises the modeled cost and late orders.
   const amt=async()=>Number(await documented.getByTestId('true-cost-value').getAttribute('data-amount'));
   const orders=async()=>Number((await documented.locator('[data-kpi="orders"] strong').innerText()).replace(/,/g,''));
   const [c1,o1]=[await amt(),await orders()];
   await documented.getByRole('combobox',{name:'Plants sharing business IT'}).selectOption('3');
   await page.waitForFunction(v=>Number(document.querySelector('.ir-documented [data-testid="true-cost-value"]')?.getAttribute('data-amount'))!==v,c1);
   if(!(await amt()>c1))fail(name,'case cost did not rise with 3 plants sharing business IT');
   if(await orders()!==Math.round(o1*3))fail(name,'case late orders did not scale with 3 plants');
   await documented.getByRole('combobox',{name:'Plants sharing business IT'}).selectOption('1');
  }
 }
 if(new Set(Object.values(downtimes)).size!==3)fail(name,'case replays must differ '+JSON.stringify(downtimes));
 await page.getByRole('button',{name:'Case evidence'}).click();
 const caseDrawer=page.getByRole('dialog',{name:'Case evidence'});
 await caseDrawer.getByText('Compare small, medium and large plants',{exact:true}).click();
 if(await caseDrawer.locator('.historical-size-card').count()!==3)fail(name,'three plant-size cards required');
 await closeTop('Case evidence');
 await page.locator('.ir-banner').getByRole('button',{name:'Back to my scenario'}).click();
 await choices(()=>page.getByRole('group',{name:'When the incident is detected'}).waitFor());

 // 11. One Method and sources panel holds every explanation; no raw identifiers anywhere
 await page.locator('.ir-top').getByRole('button',{name:/^Method/}).click();
 const method=page.getByRole('dialog',{name:'Method and sources'});
 await method.waitFor();
 if(!/Recovery time comes from survey data, not from you/.test(await method.getByTestId('recovery-line').innerText()))fail(name,'derived recovery line missing from the method panel');
 for(const heading of ['How recovery time is set','How each cost is set','What the numbers mean','Benchmarks and the 90-day case',"What is and isn't counted",'Sources and research'])
  if(!(await method.getByRole('heading',{name:new RegExp('^'+esc(heading))}).count()))fail(name,'method section missing: '+heading);
 await page.evaluate(()=>document.querySelectorAll('details').forEach(d=>{d.open=true}));
 await shot('10-method');
 const visible=await page.locator('body').innerText();
 const leak=visible.match(/v5\|[^\s]*|Q_[A-Z]+=?|order equivalents?|qualified capacity|restoreHoursOverride|trueCostUsd|\bBEYOND\b|\bQUARTER\b/);
 if(leak)fail(name,'raw identifier or jargon visible: '+leak[0]);
 await closeTop('Method and sources');

 // 12. Layout and errors
 const geometry=await page.evaluate(()=>({width:document.documentElement.clientWidth,scrollWidth:document.documentElement.scrollWidth}));
 if(geometry.scrollWidth>geometry.width+1)fail(name,'horizontal overflow '+JSON.stringify(geometry));
 if(errors.length)throw new Error('Console or page errors: '+errors.join('; '));
 console.log(JSON.stringify({viewport:name,words,pageHeight:height,incidentTypesDistinct:3,timingsDistinct:4,caseSwitch:true,keyNumbersOnce:true,briefMatches:true,breakdownSums:true,horizontalOverflow:false,consoleErrors:0}));
 await page.close();
}
try{
 await checkViewport({width:1440,height:900},'desktop');
 await checkViewport({width:390,height:844},'mobile');
 await checkViewport({width:1920,height:1080},'presentation');
}finally{await browser.close();}
