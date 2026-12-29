/* Runs the app in Chrome at phone size, with made-up OpenAlex and Google replies.
   Needs Node and Playwright:  node tests/test.js [folder for screenshots] */
const http=require('http'),fs=require('fs'),path=require('path'),vm=require('vm');
let pw;try{pw=require('playwright');}catch(e){pw=require(process.env.PLAYWRIGHT||'/opt/npm-tools/node_modules/playwright');}
const ROOT=path.join(__dirname,'..'),SHOTS=process.argv[2];
let n=0,bad=0;const ok=(c,m)=>{n++;if(!c)bad++;console.log((c?'ok    ':'FAIL  ')+m);};
const day=o=>{const d=new Date();d.setDate(d.getDate()+o);return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2);};
const toList=pg=>pg.evaluate(()=>{A.forEach(a=>{delete a.pass;});render();return putArticles([...A.values()]);});   // for the tests only: everything back in the List
const work=(id,title,date,x={})=>Object.assign({id:'https://openalex.org/W'+id,doi:'https://doi.org/10.1234/test.'+id,display_name:title,publication_date:date,publication_year:+date.slice(0,4),type:'article',language:'en',
  authorships:[{author:{display_name:'Alex Example'},raw_author_name:'Alex Example'}],primary_location:{landing_page_url:'https://example.org/'+id,raw_source_name:'Journal of Test Records',source:{display_name:'Journal of Test Records',type:'journal',issn_l:'1234-5678',host_organization_name:'Test Press'}},
  biblio:{volume:'12',issue:'3',first_page:'101',last_page:'119'},abstract_inverted_index:{This:[0],record:[1],is:[2],invented:[3]}},x);
const names=(...l)=>l.map(a=>({author:{display_name:a[0]},raw_author_name:a[1]||a[0]}));
let works=[
  work(1,'The day before set-up',day(-1)),
  work(2,'Principal wellbeing in <i>small</i> schools: a three-year study &amp; review',day(0),{authorships:names(['Zoë Example'],['Ana García López'],['Pieter van der Berg'],['John Q. Smith'],['Wei Chen','Chen, Wei'],['میلاد دارابی','Milad Darabi'])}),
  work(3,'Burnout among school leaders ≥ 50',day(1),{type:'review',abstract_inverted_index:{'Łódź':[0],'®HK1':[1],'α':[2],'%0':[3],'50%':[4],'Глава':[5]}}),
  work(4,'A chapter on leading with hope',day(0),{type:'book-chapter',primary_location:{raw_source_name:'Leading with Hope',source:{display_name:'Studies in Tests',type:'book series',host_organization_name:'Test Press'}}}),
  work(5,'A chapter whose book is unknown',day(0),{type:'book-chapter',doi:null,primary_location:{raw_source_name:'Studies in Tests',source:{display_name:'Studies in Tests',type:'book series'}}})];
let mode='',asked=[],mail=[],cache={},scriptMode='',big=0;
const reply=(r,status,o,h={})=>r.fulfill({status,contentType:'application/json',headers:Object.assign({'access-control-allow-origin':'*','access-control-expose-headers':'X-RateLimit-Remaining, X-RateLimit-Remaining-USD, X-RateLimit-Reset, Retry-After'},h),body:JSON.stringify(o)});
let rateHits=0;
async function openalex(r){
  const u=new URL(r.request().url()),q=u.searchParams;let p={oql:q.get('oql'),page:+q.get('page')};
  if(r.request().method()==='POST')p=JSON.parse(r.request().postData());
  asked.push({url:u.href,method:r.request().method(),p,validate:u.pathname.startsWith('/query/oql/')});
  if(mode==='down')return r.abort('connectionreset');
  if(mode==='spent')return reply(r,429,{error:'Rate limit exceeded',message:'Insufficient budget. This request costs $0.001 but you only have $0 remaining.'},{'X-RateLimit-Remaining-USD':'0','X-RateLimit-Reset':'3600'});
  if(mode==='rate'&&rateHits++<1)return reply(r,429,{error:'Too many requests',message:'Slow down'},{'Retry-After':'1','X-RateLimit-Remaining-USD':'0.9'});
  if(mode==='key')return reply(r,401,{error:'Invalid or missing API key',message:'API key not found.'});
  if(u.pathname.startsWith('/query/oql/')){return /badword/.test(decodeURIComponent(u.pathname))?reply(r,400,{validation:{valid:false,errors:[{message:'Failed to parse OQL: something odd  Fix: write it differently'}]}}):reply(r,200,{oql:'x'});}
  if(big)return p.page===3&&mode==='breaks'?reply(r,429,{error:'x',message:'daily budget'},{}):reply(r,200,{meta:{count:big},results:Array.from({length:Math.min(100,big-(p.page-1)*100)},(_,i)=>work(9000+(p.page-1)*100+i,'Bulk '+((p.page-1)*100+i),day(0)))});
  reply(r,200,{meta:{count:works.length},results:p.page>1?[]:works});
}
const props={OAM_TO:'someone@example.org',OAM_PASSPHRASE:'correct horse battery'};
const gs={console,PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k]||null})},LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})},CacheService:{getScriptCache:()=>({get:k=>cache[k]||null,put:(k,v)=>{cache[k]=v;}})},
  MailApp:{getRemainingDailyQuota:()=>9,sendEmail:m=>mail.push(m)},Utilities:{base64Decode:s=>Buffer.from(s,'base64'),newBlob:(bytes,type,name)=>({bytes,type,name})},ContentService:{MimeType:{},createTextOutput:t=>({t,setMimeType(){return this;}})}};
vm.createContext(gs);vm.runInContext(fs.readFileSync(ROOT+'/apps-script/Code.gs','utf8'),gs);
async function google(r){
  if(scriptMode==='old')return reply(r,200,{ok:false,error:'bad-request'});
  const t=gs.doPost({postData:{contents:r.request().postData()}}).t;
  if(scriptMode==='lost')return r.abort('connectionreset');
  if(scriptMode==='html')return r.fulfill({status:200,contentType:'text/html',headers:{'access-control-allow-origin':'*'},body:'<html>Sign in</html>'});
  reply(r,200,JSON.parse(t));
}
let served=null;
const srv=http.createServer((q,s)=>{let f=q.url.split('?')[0];if(f==='/')f='/index.html';let b;try{b=fs.readFileSync(ROOT+f);}catch(e){s.writeHead(404);return s.end();}
  if(served&&/(index\.html|sw\.js)$/.test(f))b=Buffer.from(b.toString().replace(/APP_VERSION='[\d.]+'/,"APP_VERSION='9.9.9'").replace(/'v[\d.]+'/,"'v9.9.9'"));
  s.setHeader('content-type',{html:'text/html',js:'text/javascript',png:'image/png',webmanifest:'application/manifest+json'}[f.split('.').pop()]||'text/plain');s.end(b);});
(async()=>{
  await new Promise(r=>srv.listen(0,'127.0.0.1',r));const URL0='http://127.0.0.1:'+srv.address().port+'/';
  const b=await pw.chromium.launch(),c=await b.newContext({viewport:{width:412,height:915},hasTouch:true,isMobile:true,deviceScaleFactor:2,acceptDownloads:true});
  await c.route('https://api.openalex.org/**',openalex);await c.route('https://script.google.com/**',google);
  const p=await c.newPage();p.on('pageerror',e=>ok(false,'page error: '+e.message));
  p.on('console',m=>{if(/Content Security/.test(m.text()))ok(false,m.text());});
  const T=s=>p.innerText(s||'#app'),tap=(d,x='')=>p.tap(`[data-do="${d}"]${x}`),shot=async f=>{if(SHOTS){await p.waitForTimeout(150);await p.screenshot({path:SHOTS+'/'+f+'.png'});}};
  const settled=()=>p.waitForFunction(()=>!checking&&!ui.busy&&!sending);
  const titles=()=>p.$$eval('.card b',e=>e.map(x=>x.innerText.trim()));
  const side=async w=>ok(await p.evaluate(()=>document.documentElement.scrollWidth<=412&&document.querySelector('main').scrollWidth<=412),'no sideways scroll: '+w);
  await p.goto(URL0);await p.waitForSelector('main');await p.evaluate(()=>{localStorage.setItem('bay13','keep me');return caches.open('bay13-v51');});
  await shot('1-first-open');ok(/No searches yet/.test(await T()),'first open');
  // adding a search
  await tap('add');const save=async w=>{await p.fill('#swords',w);await tap('savesearch');await settled();return T('main');};
  for(const [w,re] of [['',/Type the words/],['(a OR b',/closing bracket is missing/],['a) OR (b',/no opening bracket/],['"school leader',/quotation mark/],['pr* AND x',/three letters/],['*ship',/cannot start/],['leader AND AND well',/side by side/],['leader OR',/nothing after OR/],['AND leader',/nothing before AND/],['leader, well',/not commas/],['()',/empty pair/]])ok(re.test(await save(w)),'bad search caught here: '+(w||'(blank)'));
  ok(!asked.length,'none of those were sent to OpenAlex');
  ok(/something odd.*suggests: write it differently/.test(await save('badword')),'OpenAlex\'s own fix is shown');await shot('2b-bad-search');
  await p.fill('#sname','School leaders and wellbeing');mode='down';ok(/could not be reached/.test(await save('leader')),'no connection while saving');ok(await p.inputValue('#sname')==='School leaders and wellbeing','typed name survives an error');mode='';
  await p.fill('#swords','(“school leadership” OR principal*) AND (wellbeing OR burnout) NOT hospital*');await p.evaluate(()=>{ui.err='';render();document.activeElement.blur();});await shot('2-new-search');await side('edit');ok(await p.inputValue('#ssince')===day(0),'a new search starts from today unless changed');
  asked=[];await tap('savesearch');await p.waitForSelector('.card');await settled();
  const q=asked.find(a=>!a.validate);ok(asked[0].validate,'checked for free first');
  ok(q.p.oql===`get works since ${day(0)} about (("school leadership" OR principal*) AND (wellbeing OR burnout) NOT hospital*) where language is en and type is (article or review or book-chapter), newest first`,'query as specified');
  ok(new URL(q.url).pathname==='/'&&/per_page=100/.test(q.url)&&!/api_key|created/.test(q.url),'root address, 100 a page');
  let t=await titles();ok(!t.some(x=>/day before/.test(x)),'dated the day before set-up: left out');ok(t.some(x=>/small schools: a three-year study & review/.test(x)),'dated the same day: kept, title tidied');ok(t.length===4,'four kept');ok(/Leading with Hope ·/.test(await T('main')),'list shows the book, not the series');
  await shot('3-articles');await side('list');
  // the information page
  const bar=()=>p.$$eval('.bar button',e=>e.map(x=>x.dataset.do).join());ok(await bar()==='about,settings','information button in the bar');
  await tap('about');ok(/What it does[\s\S]*export it to a \.enw bibliography file\.[\s\S]*How it works/.test(await T('main')),'it opens the page about the app');await shot('3c-about');await side('about');
  ok(await p.evaluate(()=>document.querySelector('main').lastElementChild.getBoundingClientRect().bottom<=840),'the page fits one phone screen');await p.goBack();await p.waitForSelector('.card');
  // late arrival; tags survive
  await p.tap('.card .open');await p.fill('#newtag','to read; chapter 2');await tap('newtag');await shot('4-article');await side('article');await p.goBack();await p.waitForSelector('.card');
  works.push(work(6,'A late arrival',day(0)));await tap('check');await settled();
  ok((await p.$$eval('.card',e=>e.filter(x=>/late arrival/.test(x.innerText)&&/NEW/.test(x.innerText)).length))===1,'late arrival shows as new');ok((await titles()).length===5,'no duplicates');
  ok((await p.$$('.card.seen')).length===1&&(await p.$$('.card .tag')).length===2,'seen and tags kept after a check');
  await p.selectOption('[data-set=tag]','to read');ok((await titles()).length===1,'filter by tag');ok(/Export all 1/.test(await T('.foot')),'export all with a tag');await p.selectOption('[data-set=tag]','');
  await p.selectOption('[data-set=show]','new');ok((await titles()).length===4,'filter by new');await p.selectOption('[data-set=show]','all');
  // swiping
  // The touch session is closed after each swipe: left open, it breaks Playwright's offline mode.
  const swipe=async(id,dx,dy=0,end='touchEnd',during,rest=350,pg=p)=>{const cdp=await pg.context().newCDPSession(pg);const at=pg.locator(`[data-card=${id}]`);await at.evaluate(e=>{const r=e.getBoundingClientRect(),m=document.querySelector('main').getBoundingClientRect(),y=r.top+r.height/2;if(y<m.top||y>m.bottom)e.scrollIntoView({block:'center'});});const r=await at.boundingBox(),x=dx<0?340:100,y=r.y+r.height/2,ev=(type,i)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:i===null?[]:[{x:x+dx*i/10,y:y+dy*i/10}]});
    await ev('touchStart',0);for(let i=1;i<=10;i++){await ev('touchMove',i);await p.waitForTimeout(12);}if(during)await during();await ev(end,null);await p.waitForTimeout(rest);await cdp.detach();};
  const has=id=>p.evaluate(i=>A.has(i),id),onPhone=()=>p.evaluate(async()=>({ids:await tx('articles','readonly',s=>s.getAllKeys()),gone:await tx('meta','readonly',s=>s.get('deleted'))}));
  await swipe('W6',-60);ok(await has('W6')&&await p.evaluate(()=>!document.querySelector('.going')&&ui.view==='list'),'short swipe: card springs back, nothing opens');
  await swipe('W6',60);ok(await p.evaluate(()=>!A.get('W6').pass&&!document.querySelector('.going,.right')&&ui.view==='list'),'short swipe right: card springs back');await swipe('W6',-30,-200);ok(await has('W6'),'scrolling does nothing');
  await swipe('W6',-260,0,'touchCancel');ok(await has('W6'),'interrupted swipe deletes nothing');
  await swipe('W6',-260,0,'touchEnd',()=>p.evaluate(()=>render()));ok(await has('W6'),'list redrawn mid-swipe: nothing deleted');
  const newBefore=await p.evaluate(()=>countNew());await p.check('[data-tick=W6]');await swipe('W6',-260,0,'touchEnd',()=>shot('3b-swipe'));
  ok(!(await has('W6'))&&(await titles()).length===4&&await p.evaluate(()=>ui.view==='list'&&!ticks.size),'swipe left deletes, and unticks');ok(await p.evaluate(()=>countNew())===newBefore-1,'no longer counted as new');
  let ph=await onPhone();ok(!ph.ids.includes('W6')&&ph.gone.join()==='W6','deleted from the phone\'s storage');
  await p.evaluate(()=>{note=null;render();});await tap('check');await settled();ok(/Nothing new/.test(await T('main'))&&!(await has('W6')),'does not come back at the next check');
  await p.reload();await p.waitForSelector('.card');await settled();ok(!(await has('W6'))&&(await titles()).length===4,'nor after a reload');
  await p.evaluate(()=>putArticles([{id:'W6'}]));ok(!(await onPhone()).ids.includes('W6'),'a late save cannot bring it back');
  works.push(work(7,'Another late arrival',day(0)));await tap('check');await settled();ok(await has('W7'),'other new articles still arrive');
  await swipe('W7',-260,0,'touchEnd',null,150);await tap('searches');await tap('expandall');await p.waitForTimeout(300);ok(await p.evaluate(()=>ui.view)==='searches'&&!(await has('W7')),'a tap straight after a swipe works');await p.goBack();
  works.push(work(8,'One more arrival',day(0)));await tap('check');await settled();
  // undo
  works.push(work(10,'Undo A',day(0)),work(11,'Undo B',day(0)),work(12,'Undo C',day(0)),work(13,'Undo D',day(0)));await tap('check');await settled();
  await p.evaluate(()=>{const a=A.get('W13');a.tags=['kept tag'];a.seen=true;putArticles([a]);});const undos=()=>p.locator('[data-do=undo]').count();
  const count=()=>p.locator('.msg').last().innerText(),cards=()=>p.locator('.card').count(),said=async()=>await count()===(await cards()===1?'1 article.':await cards()+' articles.');
  ok(await said()&&await cards()===9,'counter is the number of cards');
  const seen=[];for(const i of [10,11,12,13]){await swipe('W'+i,-260);seen.push(await count());}ok(seen.join('|')==='8 articles.|7 articles.|6 articles.|5 articles.','counter falls with each deletion');
  await p.selectOption('[data-set=tag]','chapter 2');ok(await cards()===1&&await said(),'counter follows a filter');await p.selectOption('[data-set=tag]','');
  ok(await undos()===1&&(await p.innerText('[data-do=undo]')).trim()==='','undo button shows, symbol only');await shot('3c-undo');await side('list with undo');
  ok(await bar()==='about,undo,settings','information button sits between the heading and undo');
  await p.setViewportSize({width:360,height:800});if(SHOTS)await shot('3d-narrow');ok(await p.evaluate(()=>[...document.querySelectorAll('.bar button')].every(b=>b.getBoundingClientRect().right<=360)),'all three fit a narrower phone');await p.setViewportSize({width:412,height:915});
  const gap=await p.evaluate(()=>document.querySelector('.bar h1').getBoundingClientRect().height);ok(gap<50,'title still fits on one line');
  await tap('undo');ok(await count()==='6 articles.','and rises with an undo');ok(await p.evaluate(()=>A.has('W13')&&A.get('W13').tags.join()==='kept tag'&&A.get('W13').seen&&!A.has('W12')),'undo brings back the newest first, tags and all');
  await onPhone();   // lets the write finish
  await p.reload();await p.waitForSelector('.card');await settled();ok(await undos()===1&&await has('W13'),'undo still there after a reload; restored article saved');
  await tap('undo');await tap('undo');ok(await has('W12')&&await has('W11')&&await p.evaluate(()=>!A.get('W12').seen),'three undone, still NEW if it was');ok(await undos()===0&&!(await has('W10')),'the fourth cannot be undone; button gone');
  await tap('check');await settled();ph=await onPhone();ok(/Nothing new/.test(await T('main'))&&!ph.ids.includes('W10')&&['W11','W12','W13'].every(i=>ph.ids.includes(i))&&ph.gone.join()==='W6,W7,W10','next check changes none of that');
  await swipe('W11',-260);await p.evaluate(()=>{A.get('W12').searches=['other'];});await swipe('W12',-260);await swipe('W13',-260);
  await p.evaluate(()=>{const real=S[0];S.push({id:'other',name:'Other',words:'x',lang:'en',types:['article'],since:real.since});});await tap('searches');await tap('expandall');await tap('delete','[data-id=other]');await tap('deleteall');await p.waitForSelector('[data-do=add]');await p.goBack();await p.waitForSelector('.card');
  ok(await p.evaluate(()=>UNDO.map(a=>a.id).join())==='W11,W13','deleting a search clears its articles from undo');
  await p.evaluate(()=>{UNDO=[];return putMeta('undo',UNDO);});await p.evaluate(()=>render());works=works.filter(w=>!/Undo/.test(w.display_name));
  // tag several, export
  for(const i of [2,3,4,5])await p.check(`[data-tick=W${i}]`);await shot('5-ticked');await tap('tagticked');await tap('tag','[data-tag="to read"]');ok(await p.evaluate(()=>['W2','W3','W4','W5'].every(i=>A.get(i).tags.includes('to read'))),'tag several at once');await shot('5b-tag-several');await p.goBack();
  await tap('export');await tap('send');await settled();ok(/Add the script address/.test(await T('main'))&&!mail.length,'email needs settings first');await p.goBack();
  await tap('settings');const how=p.locator('main a',{hasText:'How to set up your Google script'}),href=await how.getAttribute('href');
  ok(href.startsWith('https://github.com/adamjohntaylor/OpenAlexMonitor/blob/main/')&&fs.existsSync(path.join(ROOT,href.split('/blob/main/')[1])),'Settings links to the script instructions, and the file is there');
  await c.route('https://github.com/**',r=>r.fulfill({status:200,contentType:'text/html',body:'steps'}));await p.fill('#p','half typed');
  const [tab]=await Promise.all([c.waitForEvent('page'),how.tap()]);await tab.waitForLoadState();ok(tab.url()===href,'the link opens the instructions');await tab.close();ok(await p.inputValue('#p')==='half typed','what was being typed in Settings is still there');await p.fill('#p','');
  await p.fill('#u','https://example.com');await tap('saveset');ok(/Nothing was saved/.test(await T('main')),'wrong script address caught');
  await p.fill('#k','test-key');await p.fill('#u','https://script.google.com/macros/s/TEST/exec');await p.fill('#p','wrong');await tap('testlink');await settled();ok(/does not match/.test(await T('main')),'wrong passphrase');
  await p.fill('#p',props.OAM_PASSPHRASE);scriptMode='old';await tap('testlink');await settled();ok(/older version/.test(await T('main')),'old script noticed');scriptMode='';
  await tap('testlink');await settled();ok(/link works/.test(await T('main'))&&!mail.length,'link check sends nothing');await p.evaluate(()=>document.getElementById('toast').classList.remove('on'));await shot('7-settings');await side('settings');
  const eye=()=>p.evaluate(()=>{const i=document.querySelector('#p'),b=document.querySelector('.eye'),r=i.getBoundingClientRect(),e=b.getBoundingClientRect();return {type:i.type,value:i.value,label:b.getAttribute('aria-label'),open:!!b.querySelector('circle'),inside:e.left>r.left+r.width/2&&e.right<=r.right&&e.top>=r.top&&e.bottom<=r.bottom,focus:document.activeElement===i};});
  let ey=await eye();ok(ey.type==='password'&&!ey.open&&ey.label==='Show passphrase'&&ey.inside,'passphrase hidden, closed eye at the right inside the box');
  await p.fill('#p',props.OAM_PASSPHRASE+' more');await p.focus('#p');await tap('eye');ey=await eye();ok(ey.type==='text'&&ey.open&&ey.label==='Hide passphrase'&&ey.value===props.OAM_PASSPHRASE+' more'&&ey.focus,'eye opens and shows what is typed; the box stays in use');await shot('7b-eye-open');await side('passphrase on show');
  await p.evaluate(()=>render());ey=await eye();ok(ey.type==='text'&&ey.open&&/ more$/.test(ey.value),'still on show if the page is redrawn');
  await tap('eye');ey=await eye();ok(ey.type==='password'&&!ey.open&&/ more$/.test(ey.value),'second tap hides it again');
  await tap('eye');await p.goBack();await tap('settings');ey=await eye();ok(ey.type==='password'&&!ey.open&&ey.value===props.OAM_PASSPHRASE,'hidden again after leaving Settings; nothing saved by the eye');await p.goBack();
  await tap('export');await shot('6-export');await side('export');const ex=await T('main');
  ok(/García López|Berg/.test(ex)&&!/Smith, John/.test(ex)&&!/Chen/.test(ex),'unsure names flagged, sure ones not');ok(/only the series, Studies in Tests/.test(ex),'missing book title flagged');ok(/Ł became L/.test(ex)&&/α became alpha/.test(ex),'changed letters listed');ok(/cannot store[\s\S]*Глава/.test(ex)&&!/دارابی/.test(ex),'lost words listed; Latin spelling of a name preferred');
  scriptMode='lost';await tap('send');await settled();ok(/could be read/.test(await T('main'))&&!(await p.evaluate(()=>!!A.get('W2').sent)),'lost reply: not called sent');
  scriptMode='html';await tap('send');await settled();ok(/web page/.test(await T('main')),'sign-in page explained');
  await p.reload();await settled();for(const i of [2,3,4,5])await p.check(`[data-tick=W${i}]`);await tap('export');
  scriptMode='';await tap('send');await settled();ok(/not sent again/.test(await T('main'))&&mail.length===1,'retry, even after a reload, does not send twice');await shot('6b-sent');
  const at=mail[0].attachments[0],txt=at.bytes.toString('latin1');if(SHOTS)fs.writeFileSync(SHOTS+'/export.enw',at.bytes);
  ok(mail[0].to===props.OAM_TO&&/^oam-[\d-]+\.enw$/.test(at.name),'right address and file name');
  ok(txt.startsWith('%0 ')&&!/[^\r]\n/.test(txt)&&txt.endsWith('%U https://eof.invalid/\r\n\r\n')&&txt.split('%U').length===2,'CRLF and the throwaway last line');
  ok(at.bytes.includes(Buffer.from([0x5a,0x6f,0xeb]))&&!/[\xae\xaf]/.test(txt)&&/%P 101\x96119/.test(txt),'Windows-1252 letters, en dash, no Nota Bene code marks');
  ok(/%A van der Berg, Pieter/.test(txt)&&/%A Chen, Wei/.test(txt)&&/%A Smith, John Q\./.test(txt),'names turned round');
  ok(/%0 Book Section[\s\S]*?%B Leading with Hope\r\n/.test(txt)&&!/%B Studies in Tests/.test(txt),'book title, never the series');ok(/%K to read/.test(txt)&&/%R 10\.1234\/test\.2\r\n/.test(txt),'tags as keywords, bare DOI');
  await tap('back');
  const menu=()=>p.$$eval('[data-set=search] option',e=>e.map(x=>x.innerText)),AR='School leaders and wellbeing (Archive)';
  await p.waitForSelector('[data-set=search]');ok((await titles()).length===1&&await count()==='Nothing new. 1 article.','emailed articles leave the list');ok((await menu()).join('|')==='All searches|School leaders and wellbeing|'+AR,'archive listed under its search');
  await p.selectOption('[data-set=search]',{label:'School leaders and wellbeing'});ok((await titles()).length===1,'and leave the search\'s own list');
  await p.selectOption('[data-set=search]',{label:AR});ok((await p.$$('.sent')).length===4&&await count()==='Nothing new. 4 articles in '+AR+'.','archive holds them, marked as sent');await shot('14-archive');await side('archive');
  await p.selectOption('[data-set=tag]','to read');ok(/to read \(4\)/.test(await T('[data-set=tag]'))&&(await titles()).length===4,'tags work in the archive');await p.selectOption('[data-set=tag]','');
  await p.selectOption('[data-set=search]','');ok(!/to read/.test(await T('[data-set=tag]')),'list\'s tag menu ignores the archive');
  await tap('check');await settled();ok((await titles()).length===1,'archived articles do not come back at a check');
  await tap('searches');await tap('expandall');ok(/1 article and 4 in the archive/.test(await T('main')),'Searches page counts both');await p.goBack();await p.waitForSelector('.card');
  await p.check('[data-tick=W8]');await tap('export');const [dl]=await Promise.all([p.waitForEvent('download'),tap('savefile')]);ok(/^oam-.*\.enw$/.test(dl.suggestedFilename())&&fs.readFileSync(await dl.path()).toString().startsWith('%0 '),'Save file');await p.waitForSelector('.msg.good');ok(/The article is now in the archive/.test(await T('main')),'says where it went');await tap('back');
  ok(/no articles left here/.test(await T('main'))&&await p.isEnabled('[data-do=check]'),'saved to a file: archived too, list empty');
  await p.reload();await p.waitForSelector('[data-set=search]');await settled();await p.selectOption('[data-set=search]',{label:AR});ok((await titles()).length===5,'archive grows, and survives a reload');
  await swipe('W8',-260);ok((await titles()).length===4,'can be deleted from the archive');await tap('undo');ok((await titles()).length===5,'and put back');
  await p.evaluate(()=>{A.forEach(a=>{a.sent=null;});ui.search='';render();return putArticles([...A.values()]);});   // back in the list for the rest of the tests
  // key is sent, reload, offline
  asked=[];await tap('check');await settled();ok(/api_key=test-key/.test(asked[0].url),'API key sent in the address');
  await p.waitForFunction(()=>navigator.serviceWorker.controller);await c.setOffline(true);await p.reload();await p.waitForSelector('.card');ok((await titles()).length===5&&(await p.$$('.card .tag')).length>4,'offline after a reload: articles and tags there');
  await p.tap('[data-id=W8]');await p.fill('#newtag','offline tag');await tap('newtag');await p.goBack();await tap('check');ok(/No connection/.test(await T('main')),'offline check explained');await shot('8-offline');await p.reload();await p.waitForSelector('.card');ok(/offline tag/.test(await T('main')),'tag added offline is kept');await c.setOffline(false);
  // allowance, rate limit, key
  for(const [m,re] of [['spent',/allowance is used up.*renews at about/],['key',/does not recognise your API key/],['down',/could not be reached/]]){mode=m;await tap('check');await settled();ok(re.test(await T('main')),'OpenAlex trouble: '+m);if(m==='spent')await shot('9-spent');}
  mode='rate';rateHits=0;await tap('check');await settled();ok(/Nothing new/.test(await T('main'))&&rateHits===2,'rate limit: waits and retries');mode='';
  // editing keeps the date; long search is posted
  const since=await p.evaluate(()=>{S[0].since='2026-01-05';putMeta('searches',S);return S[0].since;});await tap('searches');await tap('expandall');await shot('10-searches');ok(await p.evaluate(()=>document.querySelector('main').firstElementChild.dataset.do==='add'&&document.querySelectorAll('[data-do=add]').length===1),'Add a search is at the top of Searches');await side('searches');await tap('edit');asked=[];
  await p.fill('#swords',Array.from({length:700},(_,i)=>'wellbeing'+i).join(' OR '));await tap('savesearch');await p.waitForSelector('.card');await settled();
  ok(await p.evaluate(()=>S.length===1&&S[0].since)===since,'editing the words keeps the start date');const lq=asked.filter(a=>!a.validate).pop();ok(lq.method==='POST'&&lq.p.per_page===100,'long search sent as a post');ok(asked.every(a=>a.url.length<8190||a.validate),'no search address over the limit');
  // many pages, and a check that stops half way
  await p.evaluate(()=>{S[0].words='principal';});big=250;mode='breaks';await tap('check');await settled();ok(/did not finish.*200 new/.test(await T('main')),'stopped half way: keeps what came');mode='';await tap('check');await settled();ok(await p.evaluate(()=>[...A.values()].filter(a=>/^Bulk/.test(a.title)).length)===250,'next check picks up the rest');ok(await cards()===80&&await count()===await p.evaluate(()=>visible().length)+' articles.','counter includes cards behind Show more');await tap('more');ok((await titles()).length===160,'long list opens in parts');big=0;
  // deleting
  await tap('searches');await tap('expandall');await tap('delete');ok(await p.evaluate(()=>S.length)===1,'one tap does not delete');await tap('deletekeep');await p.waitForSelector('[data-do=add]');ok(await p.evaluate(()=>S.length===0&&A.size===5&&[...A.values()].every(a=>a.tags.length)),'deleting keeps tagged articles');await p.goBack();
  await c.setOffline(true);await swipe('W2',-260);await c.setOffline(false);ok(!(await has('W2'))&&(await onPhone()).gone.join()==='W6,W7,W10,W11,W12,W13,W2','a tagged article can be swiped away, offline too');
  // reset, in its own window
  {const keep=works;works=[work(21,'One',day(0)),work(22,'Two',day(0))];
  const c2=await b.newContext({viewport:{width:412,height:915},hasTouch:true,isMobile:true,deviceScaleFactor:2,serviceWorkers:'block'});await c2.route('https://api.openalex.org/**',openalex);
  const o=await c2.newPage();o.on('pageerror',e=>ok(false,'page error: '+e.message));await o.goto(URL0);await o.waitForSelector('main');
  const T2=()=>o.innerText('#app'),tp=(d,x='')=>o.tap(`[data-do="${d}"]${x}`),calm=()=>o.waitForFunction(()=>!checking&&!ui.busy&&!resetting),
    look=()=>o.evaluate(()=>JSON.stringify([[...A.values()].map(a=>[a.id,a.tags,a.seen,!!a.sent]).sort(),[...GONE].sort(),UNDO.map(a=>a.id),S.map(s=>s.name)])),
    saved=()=>o.evaluate(async()=>{const m=k=>tx('meta','readonly',s=>s.get(k));return JSON.stringify([(await tx('articles','readonly',s=>s.getAll())).map(a=>[a.id,a.tags,a.seen,!!a.sent]).sort(),(await m('deleted')).sort(),(await m('undo')).map(a=>a.id),(await m('searches')).map(s=>s.name)]);}),
    reset=async()=>{await tp('settings');await tp('reset');ok(await o.evaluate(()=>ui.view==='settings'),'one tap does not reset');if(SHOTS){await o.locator('[data-do=reset]').scrollIntoViewIfNeeded();await o.screenshot({path:SHOTS+'/11-reset.png'});}await tp('reset');await o.waitForFunction(()=>ui.view==='list'&&!resetting);ok(await o.locator('[data-do=check]').isEnabled(),'Check now is there after a reset');if(SHOTS)await o.screenshot({path:SHOTS+'/12-after-reset.png'});},
    add=async(n,w)=>{await tp('add');await o.fill('#sname',n);await o.fill('#swords',w);await tp('savesearch');await o.waitForSelector('.card');await calm();};
  await add('First','principal');await o.evaluate(()=>{setTag([A.get('W21')],'early',true);return deleteArticle('W22');});await reset();
  ok(await look()===JSON.stringify([[['W21',[],false,false],['W22',[],false,false]],[],[],['First']]),'before any Check now: decisions go, articles and search stay');
  // decisions made before the tap survive; those after it do not
  await o.evaluate(()=>{setTag([A.get('W21')],'early',true);return deleteArticle('W22');});works.push(work(23,'Three',day(0)));await tp('check');await calm();
  const at=JSON.stringify([[['W21',['early'],false,false],['W23',[],false,false]],['W22'],['W22'],['First']]);ok(await look()===at,'Check now keeps earlier decisions');
  const act=()=>o.evaluate(async()=>{await setTag([...A.values()],'late',true);await markSent([A.get('W21')],'file');await deleteArticle('W21');await deleteArticle('W23');});
  await act();await reset();ok(await look()===at&&await saved()===at&&/has been undone/.test(await T2()),'reset: exactly as it was at Check now, and saved');
  const note=()=>o.locator('[data-card=note]').count();await swipe('note',-60,0,'touchEnd',null,350,o);ok(await note()===1,'short swipe leaves the reset message');
  await swipe('note',-260,0,'touchEnd',async()=>{if(SHOTS)await o.screenshot({path:SHOTS+'/13-message.png'});},350,o);ok(await note()===0&&!/has been undone/.test(await T2())&&/2 articles\./.test(await T2()),'swipe removes the reset message, not the count');
  ok(await look()===at&&await saved()===at,'and touches no article');
  // opening the app checks by itself: that must not move the point, nor lose what it finds
  await act();works.push(work(24,'Four',day(0)));await o.reload();await o.waitForSelector('.card');await calm();await o.evaluate(()=>deleteArticle('W24'));await reset();
  const at4=at.replace("['W23',","").replace('["W23",[],false,false]','["W23",[],false,false],["W24",[],false,false]');ok(await look()===at4&&await saved()===at4,'reopening the app does not move the point; what it found is kept as new');
  await o.evaluate(()=>undoDelete());await reset();ok(await look()===at4,'an undo is reset too');
  // a failed Check now leaves the point alone
  await act();mode='down';await tp('check');await calm();mode='';await reset();ok(await look()===at4,'a Check now that failed does not move the point');
  // searches
  await tp('searches');await tp('expandall');await tp('delete');await tp('deletekeep');await o.waitForSelector('[data-do=add]');await o.goBack();ok(await o.evaluate(()=>!S.length),'search deleted');await o.evaluate(()=>render());await reset();ok(await look()===at4,'reset brings back a deleted search and its articles');
  await tp('searches');await tp('expandall');await add('Second','leader');await reset();ok(await o.evaluate(()=>S.map(s=>s.name).join())==='First,Second','a new search is not lost');
  await tp('check');await calm();ok(await o.evaluate(()=>S.map(s=>[...A.values()].filter(a=>a.searches.join()===s.id).length).join())==='3,4','and checking again works: the second has its own copies, and the one swiped away in the first');
  await o.evaluate(async()=>{S[1].since=POINT.searches[1].since='2999-01-01';await dropBefore(S[1]);await putMeta('searches',S);await putMeta('point',POINT);render();});   // from here on it finds nothing
  // First pass
  {const btn=()=>o.locator('[data-stage=first]'),shown=()=>o.$$eval('.card',e=>e.map(x=>x.dataset.card).sort().join()),snap=async f=>{if(SHOTS)await o.screenshot({path:SHOTS+'/'+f+'.png'});};
  const all=await shown(),before=await look(),news=await o.evaluate(()=>countNew());ok(await btn().count()===0,'no First pass button while it is empty');
  await swipe('W21',260,0,'touchCancel',null,350,o);ok(await shown()===all,'interrupted swipe right moves nothing');
  await o.evaluate(()=>setTag([A.get('W21')],'fp',true));await o.evaluate(()=>render());await o.check('[data-tick=W21]');
  await swipe('W21',260,0,'touchEnd',async()=>{ok(await o.evaluate(()=>{const s=document.querySelector('.swipe.right.far'),a=getComputedStyle(s,'::after');return a.content==='"First pass"'&&getComputedStyle(s).backgroundColor==='rgb(27, 110, 62)';}),'green First pass message');await snap('18-first-pass');},350,o);
  ok(await shown()==='W23,W24'&&await o.evaluate(()=>!ticks.size)&&await btn().innerText()==='First pass (1)','swipe right: out of the list, unticked, button appears');
  ok(!/fp/.test(await o.innerText('[data-set=tag]'))&&await o.evaluate(()=>countNew())===news-1,'not in the counts or the tag menu');
  await swipe('W23',260,0,'touchEnd',null,350,o);ok(await btn().innerText()==='First pass (2)'&&await shown()==='W24','a second joins it');await snap('19-first-pass-button');
  await o.reload();await o.waitForSelector('.card');await calm();await tp('check');await calm();ok(await shown()==='W24'&&await btn().innerText()==='First pass (2)','kept after a reload and a check');
  await tp('searches');await tp('expandall');ok(/1 article and 2 in First pass/.test(await T2()),'Searches page counts it');await o.goBack();await o.waitForSelector('.card');
  await swipe('W24',260,0,'touchEnd',null,350,o);ok(await o.locator('.card').count()===0&&await btn().count()===1,'button still there with an empty list');
  await o.selectOption('[data-set=show]','new');await o.selectOption('[data-set=search]','');await o.evaluate(()=>{A.get('W21').searches=[S[0].id];A.get('W23').seen=true;});
  const head=()=>o.innerText('.bar'),inside=()=>o.evaluate(()=>ui.view),where=i=>o.evaluate(i=>A.has(i)?A.get(i).pass:'gone',i),filt=()=>o.evaluate(()=>[ui.search,ui.show,ui.tag].join()),before2=await filt();
  await tp('stage','[data-stage=first]');ok(await shown()===all&&/^←?\s*First pass/.test(await head())&&/3 articles in First pass/.test(await T2()),'button opens the First pass list, past the filters, and says so');
  ok(await o.evaluate(()=>getComputedStyle(document.querySelector('.bar')).backgroundColor)==='rgb(27, 110, 62)'&&await o.innerText('.foot')==='Back to the List'&&!await o.$('[data-do=check]'),'green bar, and one clear way back');await snap('24-first-pass-list');
  await tp('back','.main');await o.waitForSelector('[data-do=check]');ok(await o.locator('.card').count()===0&&await filt()===before2&&/Open Alex Monitor/.test(await head()),'Back to the List: List as it was, filters too');
  await tp('stage','[data-stage=first]');await o.goBack();await o.waitForSelector('[data-do=check]');ok(await o.evaluate(()=>!ui.stage&&!stack.length),'the phone\'s Back button leaves it too');
  // inside a card
  await tp('stage','[data-stage=first]');await tp('open','[data-id=W21]');ok(/Article\s*First pass/.test(await head())&&/Swipe left to delete, right for Second pass\./.test(await T2()),'article page says what swiping does');
  await swipe('W21',60,0,'touchEnd',null,350,o);ok(await inside()==='article'&&await where('W21')===true&&!await o.$('.going'),'short swipe: page springs back');await swipe('W21',-20,-200,'touchEnd',null,350,o);ok(await inside()==='article','scrolling the page does nothing');
  await swipe('W21',260,0,'touchEnd',async()=>{ok(await o.evaluate(()=>{const s=document.querySelector('.swipe.right.far');return getComputedStyle(s,'::after').content==='"Second pass"'&&getComputedStyle(s).backgroundColor==='rgb(27, 110, 62)';}),'page swiped right: green, Second pass');await snap('25-page-right');},350,o);
  await o.waitForSelector('.card');ok(await inside()==='list'&&await where('W21')===2&&await shown()==='W23,W24','moved to Second pass, back at the First pass list');
  await tp('open','[data-id=W23]');await swipe('W23',-260,0,'touchEnd',async()=>{ok(await o.evaluate(()=>{const s=document.querySelector('.swipe.far');return !s.classList.contains('right')&&getComputedStyle(s,'::after').content==='"Delete"'&&getComputedStyle(s).backgroundColor==='rgb(179, 38, 30)';}),'page swiped left: red, Delete');await snap('26-page-left');},350,o);
  await o.waitForSelector('.card');ok(await where('W23')==='gone'&&await shown()==='W24','deleted');await tp('undo');ok(await where('W23')===true&&await shown()==='W23,W24','undo puts it back in First pass');
  await swipe('W23',260,0,'touchEnd',null,350,o);ok(await where('W23')===2&&await shown()==='W24','a card in the First pass list swipes on to Second pass too');
  await swipe('W24',-260,0,'touchEnd',null,350,o);ok(/First pass is empty/.test(await T2()),'empty First pass says so');await tp('undo');await tp('back','.main');await o.waitForSelector('[data-stage=second]');
  ok(await o.innerText('[data-stage=second]')==='Second pass (2)'&&await btn().innerText()==='First pass (1)','both buttons on the List');await snap('27-both-buttons');
  await tp('stage','[data-stage=second]');ok(await shown()==='W21,W23'&&/^←?\s*Second pass/.test(await head()),'Second pass list');ok(/Swipe right for Retain, left to delete/.test(await head()),'and it says what swiping does');
  await swipe('W21',260,0,'touchEnd',async()=>ok(await o.evaluate(()=>getComputedStyle(document.querySelector('.swipe.right.far'),'::after').content)==='"Retain"','card swiped right: green, Retain'),350,o);ok(await where('W21')===3&&await shown()==='W23','a Second pass card goes to Retain');
  await tp('open','[data-id=W23]');ok(/Swipe left to delete, right for Retain\./.test(await T2()),'its article page says so');await swipe('W23',260,0,'touchEnd',null,350,o);await o.waitForSelector('.empty');ok(await where('W23')===3&&/Second pass is empty/.test(await T2())&&/Moved to Retain/.test(await o.innerText('#toast')),'the article page swipes to Retain too');
  await tp('back','.main');await o.waitForSelector('[data-stage=retain]');ok(await o.innerText('[data-stage=retain]')==='Retain (2)'&&!await o.$('[data-stage=second]'),'Retain button on the List');
  await o.reload();await o.waitForSelector('[data-stage=retain]');await calm();await tp('stage','[data-stage=retain]');ok(await shown()==='W21,W23'&&/^←?\s*Retain\s+Swipe left to delete/.test(await head()),'Retain list, kept after a reload');await snap('29-retain');
  await swipe('W21',260,0,'touchEnd',null,350,o);ok(await shown()==='W21,W23','nothing to the right of Retain');await tp('open','[data-id=W21]');ok(/Swipe left to delete\./.test(await T2()),'article page in Retain only goes left');await swipe('W21',-260,0,'touchEnd',null,350,o);await o.waitForSelector('.card');ok(await shown()==='W23','left deletes it');
  await tp('undo');ok(await where('W21')===3&&await shown()==='W21,W23','undo puts it back in Retain');await tp('back','.main');await o.waitForSelector('[data-stage=retain]');
  await tp('searches');await tp('expandall');ok(/2 in Retain/.test(await T2()),'Searches page counts Retain');await o.goBack();await o.waitForSelector('[data-stage=retain]');
  await o.evaluate(()=>{A.get('W24').pass=2;A.get('W23').pass=true;render();});await snap('30-all-stores');ok(await o.evaluate(()=>[...document.querySelectorAll('.foot button')].every(b=>b.getBoundingClientRect().right<=412)&&document.querySelector('.foot').getBoundingClientRect().bottom<=915),'all the buttons fit');
  await o.evaluate(()=>{A.get('W24').pass=true;A.get('W21').pass=A.get('W23').pass=2;render();return putArticles([...A.values()]);});await tp('stage','[data-stage=second]');ok(await shown()==='W21,W23','back in Second pass for the rest');
  await o.tap('[data-tick=W21]');ok(/Clear[\s\S]*Tag[\s\S]*Export 1/.test(await o.innerText('.foot')),'can be tagged and exported from there');await tp('untick','.foot [data-do]').catch(()=>o.tap('.foot [data-do=untick]'));await o.reload();await o.waitForSelector('[data-stage=second]');await calm();ok(await o.innerText('[data-stage=second]')==='Second pass (2)','kept after a reload');
  await o.evaluate(()=>deleteArticle('W23'));await o.evaluate(()=>render());await tp('undo');ok(/Put back in Second pass/.test(await o.innerText('#toast')),'undo says where it went');
  await tp('searches');await tp('expandall');ok(/0 articles, 1 in First pass and 2 in Second pass/.test(await T2()),'Searches page counts both');await o.goBack();await o.waitForSelector('[data-stage=second]');
  await o.evaluate(()=>{ui.stage='';});await toList(o);await tp('open','[data-id=W21]');ok(!await o.$('main [data-card]')&&!/Swipe left/.test(await T2()),'opened from the List, the page does not swipe');await o.goBack();await o.waitForSelector('.card');
  // reset: that Check now was tapped with two in First pass
  await reset();ok(await btn().innerText()==='First pass (2)'&&await shown()==='W24'&&!await o.$('[data-stage=second]'),'reset puts both passes back to how they were at Check now');await toList(o);await tp('check');await calm();
  await swipe('W23',260,0,'touchEnd',null,350,o);await reset();ok(await shown()===all&&await btn().count()===0,'and undoes later swipes');
  // archived cards, sending, tagged button row, deleted search
  await o.evaluate(async()=>{await passArticle('W21');await markSent([A.get('W21')],'file');ui.search='archive:'+S[0].id;render();});ok(await shown()==='W21'&&await btn().count()===0,'an article that is sent is only in the archive');
  await swipe('W21',260,0,'touchEnd',null,350,o);ok(await shown()==='W21'&&await btn().count()===0,'archived cards do not swipe right');await reset();
  await o.evaluate(()=>{passArticle('W23');ui.tag='fp';render();});await snap('20-four-buttons');ok(await o.evaluate(()=>{const f=document.querySelector('.foot');return f.children.length===4&&f.scrollWidth<=412&&f.getBoundingClientRect().bottom<=915;}),'four buttons fit');await o.evaluate(()=>{ui.tag='';render();});
  await tp('searches');await tp('expandall');for(let i=0;i<2;i++){await o.locator('[data-do=delete]').first().tap();await o.locator('[data-do=deletekeep],[data-do=deleteall]').last().tap();await o.waitForSelector('[data-do=add]');}await o.goBack();await o.waitForSelector('[data-stage=first]');await toList(o);ok(/W23/.test(await shown()),'deleting its search keeps a First pass card');await reset();
  await o.evaluate(async()=>{await setTag([A.get('W21')],'fp',false);A.get('W23').seen=false;await putArticles([...A.values()]);});await tp('check');await calm();ok(await shown()===all,'all back in the list');}
  // the archive, a reset and a deleted search
  await o.evaluate(async()=>{await markSent([A.get('W21')],'file');render();});ok(await o.locator('.card').count()===2,'one archived');await reset();ok(await o.locator('.card').count()===3,'reset brings it back to the list');
  await o.evaluate(async()=>{await setTag([A.get('W21')],'early',false);await markSent([A.get('W21')],'file');});await tp('searches');await tp('expandall');for(let i=0;i<2;i++){await o.locator('[data-do=delete]').first().tap();await o.locator('[data-do=deletekeep],[data-do=deleteall]').last().tap();await o.waitForSelector('[data-do=add]');}await o.goBack();
  await o.waitForSelector('[data-set=search]');await o.selectOption('[data-set=search]',{label:'Deleted searches (Archive)'});ok(await o.locator('.card').count()===1&&await o.evaluate(()=>A.size===1),'deleting a search keeps its archive');await reset();ok(await o.evaluate(()=>S.length===2&&A.size===3),'and a reset restores the search');
  // collapsing, with two searches
  await tp('searches');const opened=()=>o.locator('.item .q').count(),pic=async n=>{if(SHOTS)await o.screenshot({path:SHOTS+'/'+n+'.png'});};await pic('15-collapsed');
  ok(await o.locator('.item').count()===3&&!await o.locator('.nums').count()&&await opened()===0&&!await o.locator('[data-do=edit]').count(),'searches start collapsed');ok((await o.innerText('.links')).replace(/\s+/g,' ')==='Collapse all | Expand all','links under Add a search');
  await o.locator('.fold').nth(1).tap();ok(await opened()===1&&await o.locator('.item').nth(1).locator('.q').count()===1,'tapping a name opens that one');await pic('16-one-open');
  await tp('expandall');ok(await opened()===2,'Expand all');await o.locator('.fold').first().tap();ok(await opened()===1,'tapping again closes it');await tp('collapseall');ok(await opened()===0,'Collapse all');
  await tp('expandall');await o.locator('[data-do=edit]').first().tap();await o.goBack();await o.waitForSelector('.links');ok(await opened()===2,'coming back from Edit keeps them open');
  await o.goBack();await o.waitForSelector('[data-set=search]');await tp('searches');ok(await opened()===0,'collapsed again next time');await o.goBack();await o.waitForSelector('.card');
  // changing a start date
  works.push(work(26,'Five days old',day(-5)),work(27,'Ten days old',day(-10)));
  const edit=async()=>{await tp('searches');await tp('expandall');await o.locator('[data-do=edit]').first().tap();},since=async d=>{await edit();await o.fill('#ssince',d);asked=[];await tp('savesearch');await calm();await o.waitForFunction(()=>ui.view==='list'||ui.err);await calm();},ids=()=>o.evaluate(()=>[...A.keys()].sort().join());
  const first=await ids();await edit();ok(await o.inputValue('#ssince')===day(0),'Edit shows the start date');await o.locator('#ssince').scrollIntoViewIfNeeded();await pic('17-start-date');ok(await o.evaluate(()=>document.querySelector('main').scrollWidth<=412),'no sideways scroll: start date');await o.goBack();await o.goBack();await o.waitForSelector('[data-set=search]');
  await since(day(1));ok(/cannot be in the future/.test(await T2())&&!asked.length,'future date refused');await o.goBack();await o.goBack();await o.waitForSelector('[data-set=search]');
  await since('');ok(/Choose a start date/.test(await T2()),'blank date refused');await o.goBack();await o.goBack();await o.waitForSelector('[data-set=search]');ok(await o.evaluate(()=>S[0].since)===day(0),'refused dates change nothing');
  await since(day(-5));ok(await ids()===first+',W26'&&asked.some(a=>!a.validate&&a.p.oql.startsWith('get works since '+day(-5))),'earlier date: finds that day, not the days before');
  ok(await o.evaluate(()=>S[1].since)==='2999-01-01','the other search keeps its date');
  await since(day(0));ok(await ids()===first&&await o.evaluate(async()=>!(await tx('articles','readonly',s=>s.getAllKeys())).includes('W26')&&!GONE.has('W26')),'later date: older article taken out, not marked deleted');
  await reset();ok(await ids()===first,'a reset does not bring it back');
  await since(day(-5));await o.evaluate(()=>setTag([A.get('W26')],'keep me',true));await since(day(0));ok(await ids()===first+',W26'&&await o.evaluate(()=>A.get('W26').searches.length===1),'a tagged one stays');
  await o.reload();await o.waitForSelector('.card');await calm();ok(await o.evaluate(()=>S[0].since)===day(0)&&await ids()===first+',W26','and all of it is saved');
  // choosing the start date of a new search
  const n0=await o.evaluate(()=>S.length);await tp('searches');await tp('add');await o.fill('#sname','From earlier');await o.fill('#swords','leader');
  const put=async d=>{await o.fill('#ssince',d);asked=[];await tp('savesearch');await calm();await o.waitForFunction(()=>ui.view==='list'||ui.err);await calm();};
  await put(day(1));ok(/cannot be in the future/.test(await T2())&&!asked.length&&await o.inputValue('#sname')==='From earlier','new search: future date refused, the rest kept');
  await put('');ok(/Choose a start date/.test(await T2())&&await o.evaluate(()=>S.length)===n0,'new search: blank date refused');
  await o.fill('#ssince',day(-10));await o.locator('#ssince').scrollIntoViewIfNeeded();await pic('17b-new-start-date');await put(day(-10));
  ok(asked.some(a=>!a.validate&&a.p.oql.startsWith('get works since '+day(-10)))&&await o.evaluate(d=>S.length&&S[S.length-1].since===d&&POINT.searches[POINT.searches.length-1].since===d&&A.has('W26')&&A.has('W27'),day(-10)),'new search with an earlier date: saved, and finds articles from that day on');
  await o.reload();await o.waitForSelector('.card');await calm();ok(await o.evaluate(()=>S[S.length-1].since)===day(-10),'and the date is still there after a reload');
  await o.evaluate(async()=>{await deleteSearch(S[S.length-1],true);ui.search='';render();});
  // update from 1.2.0
  await o.evaluate(()=>tx('meta','readwrite',s=>{s.delete('point');s.put('2026-12-27','day');s.put({articles:[]},'dayStart');}));const was=await look();await o.reload();await o.waitForSelector('.card');await calm();
  ok(await look()===was&&await o.evaluate(async()=>{const k=await tx('meta','readonly',s=>s.getAllKeys());return k.includes('point')&&!k.includes('day')&&!k.includes('dayStart');}),'update from 1.2.0 loses nothing');
  await c2.close();works=keep;}
  // finding words in the list, against PDFSearch's own answers
  {const cases=JSON.parse(fs.readFileSync(path.join(__dirname,'pdfsearch-cases.json'),'utf8'));
  const wrong=await p.evaluate(c=>{const w=[];
    for(const [x,y] of Object.entries(c.stems))if(wordsOf(x,false).map(z=>z.t).join()!==y)w.push(x);
    for(const q of c.cases){let ast=null;try{ast=readQuery(q.q);}catch(e){if(!(e instanceof QueryError))throw e;}
      if(!ast!==!!q.err){w.push(q.q);continue;}if(ast)for(const m of ['stem','exact'])if(c.docs.map((d,i)=>evaluate(ast,[wordsOf(d,m==='exact')],m==='exact')?i:-1).filter(i=>i>=0).join()!==q[m].join())w.push(m+' '+q.q);}
    return w;},cases);
  ok(cases.cases.length>200&&!wrong.length,'find gives PDFSearch\'s answers to '+cases.cases.length+' queries and '+Object.keys(cases.stems).length+' stems '+wrong.slice(0,5).join(' | '));
  const c4=await b.newContext({viewport:{width:412,height:915},hasTouch:true,isMobile:true,deviceScaleFactor:2,serviceWorkers:'block'});await c4.route('https://api.openalex.org/**',openalex);const o=await c4.newPage();o.on('pageerror',e=>ok(false,'page error: '+e.message));
  const keep=works,ab=t=>{const x={};t.split(' ').forEach((w,i)=>{(x[w]=x[w]||[]).push(i);});return {abstract_inverted_index:x};},pad='Many words come first here so that the useful part of this abstract sits a long way down and the card has to show a piece of it rather than the beginning of it. ';
  works=[work(41,'Pastoral care in schools',day(0),ab(pad+'We trace how power, once called pastoral, moves through Pédagogie & mentoring <b>today</b>.')),work(42,'Mentors and power',day(0),ab('Teachers were mentored. Nothing pastoral was seen in the many long years that followed.')),work(43,'Coaching internships',day(0),ab('A study of coaching.'))];
  await o.goto(URL0);await o.waitForSelector('main');await o.tap('[data-do=add]');await o.fill('#swords','principal');await o.tap('[data-do=savesearch]');await o.waitForSelector('.card');await o.waitForFunction(()=>!checking);
  const ids=()=>o.$$eval('.card',l=>l.map(x=>x.dataset.card).sort().join()),find=async q=>{await o.fill('#find',q);await o.press('#find','Enter');return ids();},text=()=>o.innerText('main'),marks=()=>o.$$eval('mark',l=>l.map(x=>x.innerText).join('|')),pic=async n=>{if(SHOTS)await o.screenshot({path:SHOTS+'/'+n+'.png'});};
  await pic('18-find-empty');ok(!await o.isVisible('.finder .x')&&await ids()==='W41,W42,W43','find box empty: all cards');
  ok(await find('pastoral w/5 power')==='W41'&&await marks()==='power|pastoral','near: right card, only the near words marked');ok(/1 article matching pastoral w\/5 power\./.test(await text()),'counter follows find');ok(/^… .*power, once called pastoral.* …?/m.test(await o.innerText('.snip')),'card shows the piece of the abstract');await pic('19-find-near');
  ok(await o.evaluate(()=>document.activeElement.id!=='find'),'keyboard put away');ok(await o.evaluate(()=>document.documentElement.scrollWidth<=412&&document.querySelector('main').scrollWidth<=412),'no sideways scroll: find');
  await o.tap('[data-do=open]');ok(await marks()==='power|pastoral'&&!await o.$('.abs b'),'article page marks them, text kept as text');await o.goBack();await o.waitForSelector('.card');ok(await o.inputValue('#find')==='pastoral w/5 power'&&await ids()==='W41','still there after reading one');
  ok(await find('pastoral pre/5 power')==='','order respected');ok(/No cards here match/.test(await text()),'says when nothing matches');ok(await find('“pastoral care”')==='W41','phrase, with curly quotes from the phone');
  ok(await find('pastoral pedagogie')==='W41','accents ignored');ok(await find('mentor')==='W41,W42','stemming');await o.tap('[data-exact="1"]');ok(await ids()==='','exact');await o.tap('[data-exact="0"]');ok(await ids()==='W41,W42','and back');
  ok(await find('mentor NOT teacher')==='W41'&&await find('intern* OR care')==='W41,W43','NOT, OR and *');ok(await find('example')==='W41,W42,W43','finds authors');
  ok(await find('pastoral w/5')===''&&/ends with w\/5/.test(await text())&&!/Nothing to show/.test(await text()),'a slip is explained');await pic('20-find-error');
  await find('coaching');await o.tap('.card input');ok(/Export 1/.test(await o.innerText('.foot')),'found cards can be ticked');await o.tap('[data-do=findclear]');ok(await ids()==='W41,W42,W43'&&!await o.isVisible('.finder .x'),'x clears it');
  await o.evaluate(()=>{setTag([A.get('W43')],'to read',true);render();});ok(await find('"to read"')==='W43'&&await marks()==='to read','finds tags');await o.tap('[data-do=findclear]');
  await o.locator('#find').focus();await o.keyboard.type('pasto');await o.evaluate(()=>render());await o.keyboard.type('ral');ok(await o.inputValue('#find')==='pastoral','typing survives the list being redrawn');await o.tap('.finder [type=submit]');ok(await ids()==='W41,W42','the Find button works');
  await find('coaching');await o.evaluate(()=>passArticle('W42'));await o.evaluate(()=>render());await o.tap('[data-stage=first]');ok(await ids()==='W42'&&await o.inputValue('#find')==='','First pass opens without the find words');await o.goBack();await o.waitForSelector('[data-do=check]');ok(await ids()==='W43'&&await o.inputValue('#find')==='coaching','and leaving brings them back');await toList(o);await o.tap('[data-do=findclear]');
  await o.tap('[data-do=tickall]');ok(await o.locator('.card.on').count()===3&&/Export 3/.test(await o.innerText('.foot')),'Select all');await o.tap('main [data-do=untick]');ok(!await o.locator('.card.on').count()&&/Check now/.test(await o.innerText('.foot')),'Unselect all');
  await find('coaching');await o.tap('[data-do=tickall]');ok(await o.evaluate(()=>[...ticks].join())==='W43','Select all takes only the cards on show');await pic('22-select-all');await o.tap('[data-do=findclear]');ok(await o.evaluate(()=>!ticks.size),'and a new view starts unselected');
  const K=()=>o.evaluate(()=>new TextDecoder('windows-1252').decode(buildFile([A.get('W43')]).bytes).split('\r\n').filter(l=>/^%K/.test(l)).join('|'));
  await o.evaluate(()=>{S[0].name='My search';});ok(await K()==='%K My search|%K to read','the search\'s name is a keyword, with the tags');
  await o.evaluate(()=>{S.push({id:'two',name:'One; two',words:'x',lang:'en',types:['article'],since:S[0].since});A.get('W43').searches.push('two');setTag([A.get('W43')],'my search',true);});ok(await K()==='%K My search|%K One, two|%K to read','two searches: both names; no repeats, no semicolon');
  await o.evaluate(()=>{S.pop();A.get('W43').searches.pop();setTag([A.get('W43')],'my search',false);});
  const inBox=()=>o.evaluate(()=>document.activeElement.id==='find'),box=()=>o.locator('#find').focus();
  await box();await swipe('W43',-60,0,'touchEnd',null,350,o);ok(!await inBox(),'a short swipe leaves the find box');
  await box();await swipe('W43',-260,0,'touchEnd',null,350,o);ok(await ids()==='W41,W42'&&!await inBox(),'swipe left: no keyboard');await box();await o.tap('[data-do=undo]');ok(await ids()==='W41,W42,W43'&&!await inBox(),'undo: no keyboard');
  await box();await swipe('W43',260,0,'touchEnd',null,350,o);ok(await ids()==='W41,W42'&&!await inBox(),'swipe right: no keyboard');await box();await o.tap('[data-stage=first]');ok(!await inBox(),'First pass: no keyboard');await o.goBack();await o.waitForSelector('[data-do=check]');await toList(o);
  await box();await o.tap('[data-tick=W41]');ok(await o.locator('.card.on').count()===1&&!await inBox(),'tick: no keyboard');await o.tap('main [data-do=untick]');
  await o.evaluate(()=>{window.__h=915;Object.defineProperty(VisualViewport.prototype,'height',{configurable:true,get(){return window.__h;}});});await box();
  await o.evaluate(()=>{window.__h=560;fitApp();});ok(await inBox(),'keyboard opening keeps the box');await o.evaluate(()=>{window.__h=915;fitApp();});ok(!await inBox(),'putting the keyboard away leaves the box');await o.evaluate(()=>render());ok(!await inBox(),'so a later redraw does not bring it back');
  await o.tap('[data-do=findhelp]');ok(/pastoral pre\/5 power/.test(await text())&&await o.evaluate(()=>document.querySelector('main').scrollWidth<=412),'help page');await pic('21-find-help');await o.goBack();
  await o.waitForSelector('.card');const ms=await o.evaluate(()=>{const base=A.get('W41');for(let i=0;i<3000;i++){const a=copy(base);a.id='X'+i;a.title+=' '+i;A.set(a.id,a);}setFind('pastoral w/5 power');const t=performance.now();render();return performance.now()-t;});ok(ms<3000,'3,000 articles in '+Math.round(ms)+' ms');
  await c4.close();works=keep;}
  // the numbers for a systematic review
  {const c5=await b.newContext({viewport:{width:412,height:915},hasTouch:true,isMobile:true,deviceScaleFactor:2,serviceWorkers:'block'});await c5.route('https://api.openalex.org/**',openalex);const o=await c5.newPage();o.on('pageerror',e=>ok(false,'page error: '+e.message));
  const keep=works,calm=()=>o.waitForFunction(()=>!checking&&!ui.busy&&!resetting);works=[1,2,3,4,5,6,7,8].map(i=>work(60+i,'Study '+i,day(0)));
  const add=async(n,w)=>{await o.tap('[data-do=add]');await o.fill('#sname',n);await o.fill('#swords',w);await o.tap('[data-do=savesearch]');await o.waitForSelector('.card');await calm();};
  const nums=(all)=>o.evaluate(all=>{const n=reviewNumbers(all?'':S[0].id);return [n.retrieved,n.waiting,n.excluded,n.retained,n.toread,n.excluded2,n.retained2,n.later,n.exported].join();},all),sums=()=>o.evaluate(()=>{const n=reviewNumbers(S[0].id);return n.retrieved===n.waiting+n.excluded+n.retained&&n.retained===n.toread+n.excluded2+n.retained2&&n.retained2===n.todecide+n.later+n.final;}),end=()=>o.evaluate(()=>{const n=reviewNumbers(S[0].id);return [n.todecide,n.later,n.final].join();}),fresh=async()=>{await o.reload();await o.waitForSelector('[data-set=search]');await calm();};
  await o.goto(URL0);await o.waitForSelector('main');await add('One','principal');ok(await nums()==='8,8,0,0,0,0,0,0,0','all retrieved, none screened');
  await o.evaluate(async()=>{for(const i of [61,62,63])await deleteArticle('W'+i);for(const i of [64,65,66,67])await passArticle('W'+i);});ok(await nums()==='8,1,3,4,4,0,0,0,0','excluded and retained at first pass');
  await o.evaluate(async()=>{await deleteArticle('W64');for(const i of [65,66])await passArticle('W'+i);});ok(await nums()==='8,1,3,4,1,1,2,0,0'&&await sums()&&await end()==='2,0,0','excluded and retained at second pass');
  await o.evaluate(()=>passArticle('W66'));ok(await end()==='1,0,1'&&await sums(),'Retain counts as retained');await o.evaluate(()=>deleteArticle('W66'));ok(await end()==='1,1,0'&&await sums(),'deleted from Retain: excluded later');await o.evaluate(()=>undoDelete());await fresh();ok(await end()==='1,0,1','undone and reloaded: retained again');
  await o.evaluate(async()=>{await resetToPoint();for(const i of [61,62,63,64])await deleteArticle('W'+i);for(const i of [65,66])for(let k=0;k<2;k++)await passArticle('W'+i);await passArticle('W67');});ok(await end()==='2,0,0'&&await nums()==='8,1,4,3,1,0,2,0,0','Reset takes Retain back');
  await o.evaluate(async()=>{while(UNDO.length&&!A.has('W64'))await undoDelete();await passArticle('W64');await deleteArticle('W64');});
  await o.evaluate(()=>markSent([A.get('W65')],'file'));ok(await nums()==='8,1,3,4,1,1,2,0,1','exported');await o.evaluate(()=>deleteArticle('W66'));ok(await nums()==='8,1,3,4,1,1,2,1,1','excluded later');
  await o.evaluate(()=>deleteArticle('W65'));ok(await nums()==='8,1,3,4,1,1,2,1,1','deleting from the archive: still exported');
  await o.evaluate(()=>undoDelete());await o.evaluate(()=>undoDelete());ok(await nums()==='8,1,3,4,1,1,2,0,1','undo corrects them');
  await fresh();ok(await nums()==='8,1,3,4,1,1,2,0,1'&&await sums(),'saved, and unchanged by another check');
  await o.evaluate(()=>markSent([A.get('W68')],'file'));ok(await nums()==='8,0,3,5,1,1,3,0,2'&&await sums(),'exported from the List counts as retained at both');
  works.push(work(69,'Study 9',day(0)));await o.tap('[data-do=check]');await calm();ok(await nums()==='9,1,3,5,1,1,3,0,2','a new arrival is added');
  await o.evaluate(async()=>{await passArticle('W69');await passArticle('W69');await deleteArticle('W67');});ok(await nums()==='9,0,3,6,0,2,4,0,2','more decisions');await o.evaluate(async()=>{await resetToPoint();render();});ok(await nums()==='9,1,3,5,1,1,3,0,2'&&await o.evaluate(()=>A.get('W66').pass===2),'Reset takes them back');
  await o.tap('[data-do=searches]');await add('Two','leader');await o.tap('[data-do=searches]');await o.tap('[data-do=expandall]');const tx1=(await o.innerText('main')).replace(/\s+/g,' ');
  ok(/Retrieved 9 Still to screen 1 Excluded at first pass 3 Retained at first pass 5 Still to read 1 Excluded at second pass 1 Retained at second pass 3 Still to decide 1 Excluded later 0 Retained 2 Exported 2/.test(tx1),'shown on the Searches page');ok(/All searches together Retrieved 9 Found by more than one search 9/.test(tx1)&&await nums(true)==='9,4,0,5,1,1,3,0,2','together: each article counted once, where it got furthest');
  ok(await o.evaluate(()=>document.querySelector('main').scrollWidth<=412),'no sideways scroll: numbers');if(SHOTS)await o.screenshot({path:SHOTS+'/23-numbers.png'});await o.goBack();
  // an update from 2.0.0, which kept no record
  await o.evaluate(()=>tx('meta','readwrite',s=>{s.delete('log');const r=s.get('point');r.onsuccess=()=>{const q=r.result;delete q.flags;s.put(q,'point');};}));await fresh();ok(await nums()==='9,1,3,5,1,1,3,0,2'&&await sums(),'after updating, a check finds the deleted ones again');
  // start date
  works.push(work(70,'Older',day(-3)));await o.evaluate(d=>{S[0].since=d;return check(false);},day(-5));await o.evaluate(()=>deleteArticle('W70'));ok((await nums()).startsWith('10,'),'earlier start date: older one counted');
  await o.evaluate(d=>{S[0].since=d;return dropBefore(S[0]);},day(0));ok((await nums()).startsWith('9,'),'later start date: taken out, though it was deleted');
  await c5.close();works=keep;}
  // downloading and deleting an archive
  {const c6=await b.newContext({viewport:{width:412,height:915},hasTouch:true,isMobile:true,deviceScaleFactor:2,acceptDownloads:true,serviceWorkers:'block'});await c6.route('https://api.openalex.org/**',openalex);const o=await c6.newPage();o.on('pageerror',e=>ok(false,'page error: '+e.message));
  const keep=works,calm=()=>o.waitForFunction(()=>!checking&&!ui.busy&&!resetting),nums=()=>o.evaluate(()=>JSON.stringify(reviewNumbers(S[0].id))),ids=()=>o.evaluate(()=>[...A.keys()].sort().join()),open=l=>o.selectOption('[data-set=search]',{label:l});works=[1,2,3,4,5,6].map(i=>work(80+i,'Kept '+i,day(0)));
  await o.goto(URL0);await o.waitForSelector('main');await o.tap('[data-do=add]');await o.fill('#sname','One');await o.fill('#swords','principal');await o.tap('[data-do=savesearch]');await o.waitForSelector('.card');await calm();
  ok(!await o.locator('.arch').count(),'no archive buttons in the list');await o.tap('[data-do=check]');await calm();
  await o.evaluate(async()=>{await passArticle('W81');await markSent(['W81','W82','W83','W84'].map(i=>A.get(i)),'email');await setTag([A.get('W81')],'mine',true);render();});const was=await nums(),sent=await o.evaluate(()=>JSON.stringify(A.get('W81').sent));
  await open('One (Archive)');await o.selectOption('[data-set=tag]','mine');ok(await o.locator('.card').count()===1&&/Download all 4/.test(await o.innerText('.arch')),'buttons cover the whole archive, not only the cards on show');if(SHOTS)await o.screenshot({path:SHOTS+'/24-archive-buttons.png'});ok(await o.evaluate(()=>document.querySelector('main').scrollWidth<=412),'no sideways scroll: archive buttons');
  const [d]=await Promise.all([o.waitForEvent('download'),o.tap('[data-do=archivefile]')]),f=fs.readFileSync(await d.path()).toString('latin1');ok(/^oam-archive-.*\.enw$/.test(d.suggestedFilename())&&f.match(/^%0 /gm).length===4&&/%K mine/.test(f),'downloads all four');
  ok((await ids()).split(',').length===6&&await o.evaluate(()=>JSON.stringify(A.get('W81').sent))===sent&&await nums()===was,'and changes nothing');
  await o.tap('[data-do=archivedelete]');ok((await ids()).split(',').length===6&&/Deletes 4 articles/.test(await o.innerText('#toast')),'one tap only asks');if(SHOTS)await o.screenshot({path:SHOTS+'/25-archive-delete.png'});
  await o.tap('[data-do=archivedelete]');await o.waitForFunction(()=>/Archive deleted/.test($('toast').innerText));ok(await ids()==='W85,W86'&&await o.locator('.card').count()===2,'second tap deletes the archive only, and shows the list');ok(await nums()===was,'review numbers unchanged');
  ok(!/Archive/.test(await o.innerText('[data-set=search]')),'the archive leaves the menu');
  await o.reload();await o.waitForSelector('.card');await calm();ok(await ids()==='W85,W86'&&await nums()===was,'after a reload and a check: still gone, numbers still there');
  await o.evaluate(async()=>{await resetToPoint();render();});ok((await ids()).split(',').length===6,'Reset brings them back');
  // First and Second pass count the chosen search
  await o.evaluate(async()=>{await resetToPoint();S=[S[0],Object.assign(copy(S[0]),{id:'two',name:'Two'}),Object.assign(copy(S[0]),{id:'three',name:'Three'})];['W83','W84'].forEach(i=>{A.get(i).searches=['two'];});A.get('W85').searches.push('two');for(const i of ['W81','W83','W85','W82','W84'])await passArticle(i);for(const i of ['W82','W84'])await passArticle(i);await markSent([A.get('W84')],'file');ui.search='';render();});
  const passes=()=>o.$$eval('.foot .pass',e=>e.map(x=>x.innerText).join('|')),cards=()=>o.locator('.card').count();ok(await passes()==='First pass (3)|Second pass (1)','all searches: everything is counted');
  await open('One');ok(await passes()==='First pass (2)|Second pass (1)','one search: only its own');if(SHOTS)await o.screenshot({path:SHOTS+'/26-pass-counts.png'});await o.tap('[data-stage=first]');ok(await cards()===2&&await o.inputValue('[data-set=search]')===await o.evaluate(()=>S[0].id),'and the pass opens on that search');await o.goBack();await o.waitForSelector('[data-do=check]');ok(await o.evaluate(()=>ui.search===S[0].id),'Back keeps the search');
  await open('Two');ok(await passes()==='First pass (2)','another search: found by both counts in both, and an empty pass has no button');await open('Two (Archive)');ok(await passes()==='First pass (2)','an archive counts as its search');await o.tap('[data-stage=first]');ok(await cards()===2,'and opens the same');await o.goBack();await o.waitForSelector('[data-do=check]');
  await open('Three');ok(await passes()==='','a search with none in either');
  await c6.close();works=keep;}
  // swiping several at once
  {const c8=await b.newContext({viewport:{width:412,height:915},hasTouch:true,isMobile:true,deviceScaleFactor:2,serviceWorkers:'block'});await c8.route('https://api.openalex.org/**',openalex);const o=await c8.newPage();o.on('pageerror',e=>ok(false,'page error: '+e.message));
  const keep=works,calm=()=>o.waitForFunction(()=>!checking&&!ui.busy&&!resetting),shown=()=>o.$$eval('.card',e=>e.map(x=>x.dataset.card.slice(1)).sort().join()),tick=async l=>{for(const i of l)await o.check(`[data-tick=W${i}]`);},sw=(i,dx,during,end='touchEnd')=>swipe('W'+i,dx,0,end,during,400,o),said=()=>o.evaluate(()=>$('toast').textContent),
    disk=()=>o.evaluate(async()=>JSON.stringify([(await tx('articles','readonly',s=>s.getAll())).map(a=>[a.id,a.pass||0,'batch' in a]).sort(),(await tx('meta','readonly',s=>s.get('deleted'))).sort()])),
    label=()=>o.evaluate(()=>[...document.querySelectorAll('.swipe.far')].map(s=>getComputedStyle(s,'::after').content).join('|'));
  works=[...Array(8)].map((_,i)=>work(701+i,'Several '+(i+1),day(0)));
  await o.goto(URL0);await o.waitForSelector('main');await o.tap('[data-do=add]');await o.fill('#swords','principal');await o.tap('[data-do=savesearch]');await o.waitForSelector('.card');await calm();
  await tick([701,702,703]);await sw(702,-60);ok(await o.locator('.card').count()===8&&await o.evaluate(()=>ticks.size===3&&!document.querySelector('.going,.many,.far')&&[...document.querySelectorAll('.card')].every(c=>!c.style.transform)),'short swipe: all spring back, still ticked');
  await sw(702,-260,null,'touchCancel');ok(await o.locator('.card').count()===8,'interrupted: nothing deleted');
  await sw(702,-260,async()=>{ok(await label()==='"Delete (3)"|"Delete (3)"|"Delete (3)"','all three slide, and say how many');if(SHOTS)await o.screenshot({path:SHOTS+'/28-swipe-many.png'});});
  ok(await shown()==='704,705,706,707,708'&&await said()==='Deleted 3 articles'&&await o.evaluate(()=>!ticks.size&&GONE.size===3),'left on one ticked card deletes every ticked card');
  await o.reload();await o.waitForSelector('.card');await calm();ok(await shown()==='704,705,706,707,708','and they stay deleted');
  await o.tap('[data-do=undo]');ok((await shown()).split(',').length===8&&await said()==='Put back 3 articles in the List'&&!await o.locator('[data-do=undo]').count(),'one undo puts all three back');ok(!/true/.test(await disk())&&/,\[\]\]$/.test(await disk()),'saved as they were');
  await tick([701,702]);await sw(705,-260);ok(!/705/.test(await shown())&&(await shown()).split(',').length===7&&await o.evaluate(()=>ticks.size===2),'a card that is not ticked goes alone, and the ticks stay');
  await sw(701,260,async()=>ok(await label()==='"First pass (2)"|"First pass (2)"','right: says First pass and how many'));ok(await said()==='Moved 2 articles to First pass'&&await shown()==='703,704,706,707,708'&&await o.evaluate(()=>['W701','W702'].every(i=>A.get(i).pass===true&&LOG.get(i).p)),'right moves every ticked card to First pass');
  await o.evaluate(()=>{ui.limit=2;render();});await o.tap('[data-do=tickall]');await sw(await o.evaluate(()=>+document.querySelector('.card').dataset.card.slice(1)),-260);ok(await said()==='Deleted 5 articles'&&await o.locator('.card').count()===0,'Select all, then left: those behind Show more too');
  await o.tap('[data-stage=first]');await tick([701,702]);await sw(701,260);ok(await said()==='Moved 2 articles to Second pass'&&await o.evaluate(()=>inStage('second').length===2&&LOG.get('W702').q),'First pass to Second pass');
  await o.evaluate(()=>{ui.stage='second';render();});await tick([701,702]);await sw(701,260);ok(await said()==='Moved 2 articles to Retain'&&await o.evaluate(()=>inStage('retain').length===2&&LOG.get('W702').r),'Second pass to Retain');
  await o.evaluate(()=>{ui.stage='retain';render();});await tick([701,702]);await sw(701,260);ok(await o.locator('.card').count()===2,'nothing further right');await sw(701,-260);ok(await o.locator('.card').count()===0,'left from Retain');
  await o.evaluate(()=>{for(const i of ['a','b'])UNDO.push({id:i,searches:[],tags:[],authors:[],title:i,date:'2026-01-01'});return deleteArticles([]);});ok(await o.evaluate(()=>UNDO.length===10),'(two old single entries added)');
  await o.evaluate(()=>{A.set('c',{id:'c',searches:[],tags:[],authors:[],title:'c',date:'2026-01-01'});return deleteArticle('c');});ok(await o.evaluate(()=>UNDO.map(a=>a.id).join()==='a,b,c'),'only the last three deletions are kept, however many were in each');
  await c8.close();works=keep;}
  // each search keeps its own decisions; an update from 2.11.0, where searches shared them
  {const c9=await b.newContext({viewport:{width:412,height:915},hasTouch:true,isMobile:true,deviceScaleFactor:2,serviceWorkers:'block'});await c9.route('https://api.openalex.org/**',openalex);const o=await c9.newPage();o.on('pageerror',e=>ok(false,'page error: '+e.message));
  const keep=works,calm=()=>o.waitForFunction(()=>!checking&&!ui.busy&&!resetting),nums=id=>o.evaluate(i=>{const n=reviewNumbers(i);return [n.retrieved,n.waiting,n.excluded,n.retained,n.exported,n.shared].join();},id||''),
    look=()=>o.evaluate(()=>JSON.stringify([...A.values()].map(a=>[a.id,a.searches.join(),a.tags.join(),a.pass||0,!!a.sent]).sort())),pick=n=>o.evaluate(n=>{ui.search=n?S.find(s=>s.name===n).id:'';render();},n),cards=()=>o.locator('.card').count(),
    start=async()=>{await o.reload();await o.waitForSelector('.filters');await calm();};
  works=[1,2,3,4,5].map(i=>work(500+i,'Both '+i,day(0)));
  await o.goto(URL0);await o.waitForSelector('main');await o.tap('[data-do=add]');await o.fill('#sname','Wide');await o.fill('#swords','principal');await o.tap('[data-do=savesearch]');await o.waitForSelector('.card');await calm();
  // as 2.11.0 left it: W501 swiped away, W502 in First pass and tagged, W503 archived, W504 swiped away and in undo, W505 in the List, all found by both
  await o.evaluate(async()=>{await deleteArticle('W501');await setTag([A.get('W502')],'mine',true);await passArticle('W502');await markSent([A.get('W503')],'file');await deleteArticle('W504');
    S.push(Object.assign(copy(S[0]),{id:'narrow',name:'Narrow'}));LOG.forEach(e=>e.s.push('narrow'));A.forEach(a=>a.searches.push('narrow'));UNDO.forEach(a=>a.searches.push('narrow'));POINT=makePoint();
    await saveDeleted((s,m)=>{A.forEach(a=>s.put(a));m.put(S,'searches');m.put(LOG,'log');m.put(POINT,'point');m.put(1,'format');});});
  mode='down';await start();ok(await o.evaluate(()=>A.size===6&&[...A.values()].every(a=>a.searches.length===1)&&A.get('W502').pass===true&&A.get('W502').tags.join()==='mine'&&!!A.get('W503').sent&&GONE.has('W501')&&GONE.has('W504')),'update, offline: every decision is still there, under the first search');
  mode='';await start();await pick('Narrow');ok(await cards()===5&&await nums('narrow')==='5,5,0,0,0,0','the second search lists all it finds, those swiped away in the first too');if(SHOTS)await o.screenshot({path:SHOTS+'/31-own-decisions.png'});
  await pick('Wide');ok(await cards()===1&&await nums(await o.evaluate(()=>S[0].id))==='5,1,2,2,1,0','and the first is as it was');ok(await nums()==='5,3,0,2,1,5','together, each article is counted once');
  const now=await look();await start();ok(await look()===now,'another start changes nothing');
  await o.evaluate(async()=>{await undoDelete();render();});ok(await o.evaluate(()=>A.get('W504').searches.length===1&&A.has('W504~narrow')),'undo puts it back in its own search only');
  await pick('');ok(await cards()===7&&/Found by Narrow/.test(await o.innerText('main'))&&/Found by Wide/.test(await o.innerText('main')),'with all searches on show, an article found by two says which card is whose');if(SHOTS)await o.screenshot({path:SHOTS+'/32-found-by.png'});ok(await o.evaluate(()=>document.querySelector('main').scrollWidth<=412),'no sideways scroll: found by');
  await o.evaluate(async()=>{await deleteArticle('W505~narrow');await setTag([A.get('W502~narrow')],'theirs',true);});await start();ok(await o.evaluate(()=>A.has('W505')&&!A.has('W505~narrow')&&A.get('W502').tags.join()==='mine'),'a decision in the second leaves the first alone, and lasts');
  ok(await o.evaluate(()=>{const f=new TextDecoder('windows-1252').decode(buildFile([A.get('W502'),A.get('W502~narrow')]).bytes);return (f.match(/^%0/gm)||[]).length===1&&/%K Wide\r\n%K Narrow\r\n%K mine\r\n%K theirs/.test(f);}),'both copies exported together make one record');
  await o.evaluate(async()=>{await resetToPoint();render();});ok(await o.evaluate(()=>[...A.values()].every(a=>a.searches.length===1)&&A.has('W505~narrow')&&A.get('W502').pass===true&&!A.get('W502~narrow').pass&&GONE.has('W504')),'a reset to before the update still works');await start();ok(await look()===now,'and the next check fills in the rest');
  await o.evaluate(async()=>{await deleteSearch(S[1],true);render();});ok(await o.evaluate(()=>[...A.keys()].sort().join()==='W502,W503,W505'),'deleting the second search leaves the first');
  // found first by one search, added later: the case he reported
  await o.evaluate(async()=>{for(const i of [...A.keys()])await deleteArticle(i);});await o.tap('[data-do=searches]');await o.tap('[data-do=add]');await o.fill('#sname','Reviews');await o.fill('#swords','principal');await o.tap('[data-do=savesearch]');await o.waitForSelector('.card');await calm();ok(await cards()===5,'a new search shows what was swiped away in another');
  await c9.close();works=keep;}
  // deleting a whole search
  {const c7=await b.newContext({viewport:{width:412,height:915},hasTouch:true,isMobile:true,deviceScaleFactor:2,serviceWorkers:'block'});await c7.route('https://api.openalex.org/**',openalex);const o=await c7.newPage();o.on('pageerror',e=>ok(false,'page error: '+e.message));
  const keep=works,calm=()=>o.waitForFunction(()=>!checking&&!ui.busy&&!resetting),T7=()=>o.innerText('main'),nums=id=>o.evaluate(i=>{const n=reviewNumbers(i);return [n.retrieved,n.waiting,n.excluded,n.retained,n.exported].join();},id||''),
    look=()=>o.evaluate(()=>JSON.stringify([[...A.values()].map(a=>[a.id,[...a.searches].sort(),a.tags,a.pass||0,!!a.sent]).sort(),S.map(s=>s.name),[...GONE].sort(),reviewNumbers('')])),
    disk=()=>o.evaluate(async()=>JSON.stringify([(await tx('articles','readonly',s=>s.getAllKeys())).sort(),(await tx('meta','readonly',s=>s.get('searches'))).map(s=>s.name)])),
    open=async()=>{await o.tap('[data-do=searches]');await o.tap('[data-do=expandall]');await o.locator('[data-do=delete]').first().tap();await o.waitForSelector('[data-do=deleteall]');};
  works=[1,2,3,4,5,6,7,8].map(i=>work(90+i,'Whole '+i,day(0)));
  await o.goto(URL0);await o.waitForSelector('main');await o.tap('[data-do=add]');await o.fill('#sname','One <b>');await o.fill('#swords','principal');await o.tap('[data-do=savesearch]');await o.waitForSelector('.card');await calm();
  // W91 List, W92 List and tagged, W93 First pass, W94 Second pass, W95 archive, W96 swiped away, W97 and W98 also in Two
  await o.evaluate(async()=>{S.push(Object.assign(copy(S[0]),{id:'two',name:'Two'}));for(const i of ['W97~two','W98~two']){A.set(i,Object.assign(copy(A.get(baseId(i))),{id:i,searches:['two']}));Object.assign(logOf(i),{s:['two'],d:A.get(i).date});}await setTag([A.get('W92'),A.get('W98~two')],'mine',true);for(const i of ['W93','W94','W94','W97~two'])await passArticle(i);await markSent([A.get('W95')],'file');await deleteArticle('W96');POINT=makePoint();await putArticles([...A.values()]);await putMeta('searches',S);await putMeta('point',POINT);render();});
  const was=await look();
  await open();const t=await T7();ok(/Delete “One <b>”\?/.test(t)&&/4 articles in the List/.test(t)&&/1 article in First pass/.test(t)&&/1 article in Second pass/.test(t)&&/1 article in the archive/.test(t)&&/1 of these articles has tags/.test(t)&&/2 articles also found by another search will stay in that search/.test(t)&&/Keeps the 4 articles/.test(t)&&/The other 3 go/.test(t),'the page says what will go and what will stay');
  if(SHOTS)await o.screenshot({path:SHOTS+'/27-delete-search.png'});ok(await o.evaluate(()=>{const m=document.querySelector('main');return m.scrollHeight<=m.clientHeight&&m.scrollWidth<=m.clientWidth;}),'and fits on the screen');
  await o.evaluate(()=>{A.get('W94').pass=3;render();});const rt=await T7();ok(/1 article in Retain/.test(rt)&&!/article in Second pass/.test(rt)&&/1 article in the archive/.test(rt)&&/Keeps the 4 articles/.test(rt)&&await o.evaluate(()=>searchContents(S[0]).keep.some(a=>a.id==='W94')),'Retain is listed, and kept with the screened articles');await o.evaluate(()=>{A.get('W94').pass=2;render();});
  await o.locator('main [data-do=back]').tap();await o.waitForSelector('[data-do=add]');ok(await look()===was,'Cancel changes nothing');await o.locator('[data-do=delete]').first().tap();
  await o.evaluate(()=>{sending=true;render();});ok(await o.locator('[data-do=deleteall]').isDisabled()&&await o.locator('[data-do=deletekeep]').isDisabled(),'off while an email is being sent');await o.evaluate(()=>{sending=false;render();});
  await o.tap('[data-do=deleteall]');await o.waitForFunction(()=>/Deleted “One <b>”/.test($('toast').textContent));await o.waitForSelector('[data-do=add]');
  ok(await o.evaluate(()=>[...A.keys()].sort().join()==='W97~two,W98~two'&&[...A.values()].every(a=>a.searches.join()==='two')&&A.get('W97~two').pass===true&&A.get('W98~two').tags.join()==='mine'),'everything only it found is gone; shared articles keep their place and tags');
  ok(await disk()===JSON.stringify([['W97~two','W98~two'],['Two']])&&await o.evaluate(()=>[...GONE].join()==='W96'&&!UNDO.length),'gone from the phone\'s storage, and not marked as deleted one by one');
  ok(await nums()==='2,1,0,1,0'&&!/One/.test(await T7()),'its review numbers are gone, also from the total');
  mode='down';await o.reload();await o.waitForSelector('main');await calm();ok(await o.evaluate(()=>A.size===2&&S.length===1),'still gone after a restart');mode='';
  await o.evaluate(async()=>{await resetToPoint();render();});ok(await o.evaluate(()=>S.length===2&&A.get('W93').pass===true&&A.get('W94').pass===2&&!!A.get('W95').sent&&A.get('W92').tags.join()==='mine'&&GONE.has('W96')),'Reset brings it all back, even after a restart');
  // made again, it starts fresh
  await o.evaluate(async()=>{S.splice(1,1);await dropArticles(['W97~two','W98~two']);A.delete('W97~two');A.delete('W98~two');await putArticles([...A.values()]);render();});await open();await o.tap('[data-do=deleteall]');await o.waitForSelector('[data-do=add]');ok(await o.evaluate(()=>!A.size&&!S.length),'last search deleted');await o.tap('[data-do=add]');await o.fill('#sname','Again');await o.fill('#swords','principal');await o.tap('[data-do=savesearch]');await o.waitForSelector('.card');await calm();
  ok(await o.locator('.card').count()===7&&await nums()==='8,7,1,0,0','the same search made again starts unscreened, without the one swiped away');
  // an empty search
  works=[];await o.evaluate(async()=>{const s=Object.assign(copy(S[0]),{id:'none',name:'None'});S.unshift(s);render();});await open();ok(await o.innerText('[data-do=deleteall]')==='Delete search'&&!await o.locator('[data-do=deletekeep]').count(),'an empty search has one plain button');
  await c7.close();works=keep;}
  // a phone that shows less of the page than it reports
  {const c3=await b.newContext({viewport:{width:412,height:915},hasTouch:true,isMobile:true,serviceWorkers:'block'});await c3.route('https://api.openalex.org/**',openalex);const o=await c3.newPage();o.on('pageerror',e=>ok(false,'page error: '+e.message));
  await o.addInitScript(()=>{window.__h=840;Object.defineProperty(VisualViewport.prototype,'height',{get(){return window.__h;}});});
  await o.goto(URL0);await o.waitForSelector('main');await o.tap('[data-do=add]');await o.fill('#swords','principal');await o.tap('[data-do=savesearch]');await o.waitForSelector('.card');await o.waitForFunction(()=>!checking);
  const foot=()=>o.evaluate(()=>{const r=document.querySelector('.foot').getBoundingClientRect();return [r.top,r.bottom];}),resize=h=>o.evaluate(h=>{window.__h=h;visualViewport.dispatchEvent(new Event('resize'));},h);
  ok((await foot())[1]===840,'bottom bar sits inside the part on show');
  await o.tap('.card input');ok((await foot())[1]===840&&/Clear[\s\S]*Tag[\s\S]*Export 1/.test(await o.innerText('.foot')),'Clear, Tag and Export too');
  await o.tap('[data-do=settings]');await o.locator('#p').focus();await resize(480);ok(await o.evaluate(()=>document.querySelector('#p').getBoundingClientRect().bottom<=480),'the box being typed in stays above the keyboard');
  await resize(840);await o.goBack();await o.waitForSelector('.card');ok((await foot())[1]===840,'bar back in place after the keyboard closes');
  await o.evaluate(()=>{window.__h=420;Object.defineProperty(VisualViewport.prototype,'scale',{configurable:true,get(){return 2;}});visualViewport.dispatchEvent(new Event('resize'));});ok((await foot())[1]===840,'pinch zoom does not squash the page');
  await c3.close();}
  // update, and neighbours left alone
  served=true;await p.waitForTimeout(300);await tap('settings');ok(await p.evaluate(()=>document.querySelector('main button').dataset.do==='update'),'Check for update is at the top of Settings');await tap('update');await p.waitForFunction(()=>typeof APP_VERSION!=='undefined'&&APP_VERSION==='9.9.9',null,{timeout:15000}).catch(()=>{});ok(await p.evaluate(()=>APP_VERSION)==='9.9.9','Check for update brings the new version');
  await p.waitForTimeout(500);ok(await p.evaluate(async()=>A.size===4&&GONE.size===7&&UNDO.length===1&&localStorage.getItem('bay13')==='keep me'&&await caches.has('bay13-v51')&&(await caches.keys()).filter(k=>/^oam-/.test(k)).length===1&&(await indexedDB.databases()).every(d=>/^oam-/.test(d.name))),'articles and deletions kept through the update; Bay13\'s storage untouched');
  console.log((n-bad)+' of '+n+' passed');await b.close();srv.close();process.exit(bad?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
