// Reads private calendar links from repository secrets, keeps only what the board needs,
// and writes it encrypted to data.json. Never logs event names or links: these logs are public.
import ICAL from 'ical.js';
import {writeFileSync} from 'node:fs';
import {webcrypto as c} from 'node:crypto';
const {CALENDARS='',BOARD_CODE='',NAMES='',TITLE='',CAT=''}=process.env;
const CODEWORDS=BOARD_CODE.trim().toLowerCase().replace(/\s+/g,' ');
if(!CALENDARS.trim()||!BOARD_CODE.trim()){console.log('No calendars connected. Publishing jokes only.');process.exit(0)}
if(CODEWORDS.length<16){console.error('BOARD_CODE must be at least 16 characters. Use four or five random words.');process.exit(1)}
const NEVER=/\b(bill|autopay|direct debit|heads-up|statement|payment|invoice|ssn|tax|password|claim forms?)\b/i;
const HIGH=/flight|✈|🚄|train|eurostar|→|reservation|table (at|for)|theatre|tickets?|pickle|padel|tennis|golf|match|\bgame\b|concert|under \d+|grand prix|party|birthday/iu;
const CODE=/\b(BA|AA|AF|UA|FR|U2|DL|VS|LH|KL|IB|EI|B6|LX|OS)\s?(\d{2,4})\b/;
const rules=NAMES.split('\n').map(l=>l.split('=').map(s=>s.trim())).filter(a=>a.length>1&&a[0]);
const DAY=864e5,now=Date.now(),end=now+30*DAY;
function shape(t,D,loc,s,n,all,mode){
  t=(t||'').trim();D=D||'';if(!t||NEVER.test(t)||(mode=='highlights'&&!HIGH.test(t)))return;
  for(const[a,b]of rules){const i=t.toLowerCase().indexOf(a.toLowerCase());if(i>=0)t=t.slice(0,i)+b+t.slice(i+a.length)}
  const bare=t.replace(/[^\p{L}\p{N}\p{P}\p{Zs}→+]/gu,'').trim(),travel=!all&&(/flight|→|✈|🚄|\btrain\b|eurostar|airport/iu.test(t)||CODE.test(t));
  let what=bare,where=(loc||'').split(',')[0],kind='event';if(/^https?:/.test(where))where='';
  if(travel){kind='travel';const who=(bare.match(/^(\p{Lu}\p{L}+)\s*(?::|\s[–—-])\s/u)||[])[1],k=bare.match(CODE)||D.match(CODE);
    const to=(D.match(/\blands\s+([A-Z][A-Za-z. ]+?)\s+\d/)||D.match(/\bto\s+([A-Z][\w ]+?)\s+\d{1,2}:\d\d/)||bare.match(/→\s*([^(,]+)/)||bare.match(/.*\bto\s+([A-Z][^(,]*)/)||[])[1];
    if(to){const d=to.trim().replace(/ Gare du Nord/i,'').replace(/^London (?=\w)/,'');what=who?who+' > '+d:d}
    where=k?k[1]+' '+k[2]:/eurostar/i.test(t+D)?'Eurostar':where}
  else if(/^reservation at /i.test(bare)){what=bare.slice(15);where=+new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London',hour:'2-digit',hourCycle:'h23'}).format(s)<16?'Lunch':'Dinner'}
  return{s,n,all,kind,what,where}}
const found=new Map();let bad=0;const lines=CALENDARS.split('\n').map(l=>l.trim()).filter(Boolean);
for(const[i,line]of lines.entries()){
  const m=line.match(/^(?:(everything|highlights)\s+)?(?:https|webcal):\/\/(\S+)$/i);
  if(!m){console.error(`Calendar ${i+1}: line not understood`);bad++;continue}
  const mode=(m[1]||'highlights').toLowerCase();
  try{const r=await fetch('https://'+m[2],{signal:AbortSignal.timeout(30000)});if(!r.ok)throw 0;
    const root=new ICAL.Component(ICAL.parse(await r.text()));
    root.getAllSubcomponents('vtimezone').forEach(z=>ICAL.TimezoneService.register(z));
    const all=root.getAllSubcomponents('vevent').map(v=>new ICAL.Event(v)),base=new Map();
    all.filter(e=>!e.isRecurrenceException()).forEach(e=>base.set(e.uid,e));
    all.filter(e=>e.isRecurrenceException()).forEach(e=>{const b=base.get(e.uid);if(b)b.relateException(e);else base.set(e.uid+e.recurrenceId,e)});
    const add=(e,a,b)=>{if(e.component.getFirstPropertyValue('status')=='CANCELLED')return;
      const s=a.toJSDate().getTime(),n=b?b.toJSDate().getTime():s+36e5;if(n<now||s>end)return;
      const x=shape(e.summary,e.description,e.location,s,n,a.isDate,mode);if(!x)return;
      const k=s+(x.kind=='travel'?x.where:x.what),o=found.get(k);if(!o||x.what.length>o.what.length)found.set(k,x)};
    for(const e of base.values()){try{if(!e.isRecurring()){add(e,e.startDate,e.endDate);continue}
      const it=e.iterator();let t,g=0;while((t=it.next())&&g++<8000){if(t.toJSDate().getTime()>end)break;if(t.toJSDate().getTime()<now-2*DAY)continue;const d=e.getOccurrenceDetails(t);add(d.item,d.startDate,d.endDate)}}catch{}}
  }catch{console.error(`Calendar ${i+1}: could not be read`);bad++}}
if(bad==lines.length){console.error('No calendar could be read. Keeping the last published board.');process.exit(1)}
const seen=new Set(),events=[...found.values()].sort((a,b)=>a.s-b.s).filter(e=>e.kind=='travel'||(!seen.has(e.what)&&seen.add(e.what))).slice(0,60),salt=c.getRandomValues(new Uint8Array(16)),iv=c.getRandomValues(new Uint8Array(12)),it=600000,b=x=>Buffer.from(x).toString('base64');
const k=await c.subtle.importKey('raw',new TextEncoder().encode(CODEWORDS),'PBKDF2',false,['deriveKey']),key=await c.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:it},k,{name:'AES-GCM',length:256},false,['encrypt']);
const plain=JSON.stringify({...JSON.parse(process.env.EXTRA||'{}'),at:now,title:TITLE.trim(),cat:CAT.trim(),events});
const ct=await c.subtle.encrypt({name:'AES-GCM',iv},key,new TextEncoder().encode(plain+' '.repeat(Math.max(0,16384-Buffer.byteLength(plain)))));
writeFileSync('data.json',JSON.stringify({it,salt:b(salt),iv:b(iv),ct:b(ct)}));console.log('Calendars encrypted.');
