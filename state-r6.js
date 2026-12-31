export const CAPACITY=500;
export const DEFAULTS=Object.freeze({power:'automatic',theme:'light',effects:'full',sound:false,language:'system',coat:'black'});
export const COATS=['black','cream','calico'],POWERS=['automatic','40','60','80','100'],THEMES=['light','dark','system'],EFFECTS=['full','soft','off'],LANGUAGES=['system','zh','en'];
export const SETTINGS_KEY='random.settings.v2',HISTORY_KEY='random.history',BACKUP_KEY='random.history.unreadable.v2';
const options={power:POWERS,theme:THEMES,effects:EFFECTS,language:LANGUAGES,coat:COATS};
export function cleanSettings(input,legacyCoat){
 const out={...DEFAULTS};
 if(COATS.includes(legacyCoat))out.coat=legacyCoat;
 if(input&&typeof input==='object'&&!Array.isArray(input)){
  for(const [name,values] of Object.entries(options)){if(values.includes(input[name]))out[name]=input[name]}
  if(typeof input.sound==='boolean')out.sound=input.sound;
 }
 return out;
}
export function makeStorage(storage){return {read(k){try{return storage?.getItem(k)??null}catch{return null}},write(k,v){try{storage?.setItem(k,v)}catch{}},remove(k){try{if(!storage)return false;storage.removeItem(k);return storage.getItem(k)===null}catch{return false}}}}
const parse=s=>{try{return JSON.parse(s)}catch{return undefined}};
export function loadSettings(storage){return cleanSettings(parse(storage.read(SETTINGS_KEY)),parse(storage.read('random.cat')))}
export function saveSettings(storage,prefs){storage.write(SETTINGS_KEY,JSON.stringify(prefs));storage.write('random.cat',JSON.stringify(prefs.coat))}
export function choosePower(seconds,preset='automatic',rng=Math.random){if(seconds<.22){return POWERS.includes(preset)&&preset!=='automatic'?Number(preset)/100:.4+.2*rng()}return .60+.40*Math.min(1,Math.max(0,(seconds-.22)/1.25))}
export const acceptedFace=n=>n===null||Number.isInteger(n)&&n>=1&&n<=6;
const toId=(r,i)=>typeof r.id==='string'&&r.id?r.id:'legacy-'+r.time+'-'+r.face+'-'+r.power+'-'+i;
export function cleanHistory(input){
 if(!Array.isArray(input))return null;
 const records=[],seen=new Set();
 for(const [i,r] of input.entries()){
  if(!r||!acceptedFace(r.face)||!Number.isFinite(r.time)||!Number.isFinite(r.power)||r.power<.4||r.power>1||!Number.isFinite(new Date(r.time).getTime()))continue;
  const id=toId(r,i);if(seen.has(id))continue;seen.add(id);records.push({id,face:r.face,time:r.time,power:r.power});
  if(records.length===CAPACITY)break;
 }
 return records;
}
export function loadHistory(storage){const raw=storage.read(HISTORY_KEY);if(raw===null)return {records:[],unreadable:null};const records=cleanHistory(parse(raw));return records===null?{records:[],unreadable:raw}:{records,unreadable:null}}
export function persistHistory(storage,history){if(history.unreadable!==null){if(storage.read(BACKUP_KEY)===null)storage.write(BACKUP_KEY,history.unreadable);history.unreadable=null}storage.write(HISTORY_KEY,JSON.stringify(history.records))}
export function record(history,face,power,time=Date.now(),id=globalThis.crypto?.randomUUID?.()??('roll-'+time+'-'+Math.random().toString(36).slice(2))){
 if(!acceptedFace(face)||!Number.isFinite(power)||power<.4||power>1||!Number.isFinite(new Date(time).getTime()))return false;
 history.records.unshift({id,face,power,time});history.records=history.records.slice(0,CAPACITY);return true;
}
export function hasHistoryData(storage,history){
 if(history.records.length||history.unreadable!==null||storage.read(BACKUP_KEY)!==null)return true;
 const raw=storage.read(HISTORY_KEY);if(raw===null)return false;
 const parsed=parse(raw);return !Array.isArray(parsed)||parsed.length>0;
}
export function clearHistory(storage,history){history.records=[];history.unreadable=null;const main=storage.remove(HISTORY_KEY),backup=storage.remove(BACKUP_KEY);return main&&backup}
export const percent=r=>Math.round(r.power*100);
export function filtered(records,filter){return records.filter(r=>filter==='all'||filter==='light'&&percent(r)>=40&&percent(r)<=60||filter==='medium'&&percent(r)>=61&&percent(r)<=99||filter==='full'&&percent(r)===100)}
export function summarize(records){const counts=Array(6).fill(0);for(const r of records){if(r.face!==null)counts[r.face-1]++}const valid=counts.reduce((a,b)=>a+b,0);return {total:records.length,valid,unresolved:records.length-valid,counts}}
export function csv(records){return ['time,face,power_percent,status',...[...records].reverse().map(r=>new Date(r.time).toISOString().replace(/\.\d{3}Z$/,'Z')+','+(r.face??'')+','+percent(r)+','+(r.face===null?'no_result':'valid'))].join('\n')}
export function langFor(language,browserLanguage='en'){return language==='zh'?'zh':language==='en'?'en':/^zh(?:-|$)/i.test(browserLanguage)?'zh':'en'}
