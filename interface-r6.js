import {DEFAULTS,COATS,POWERS,THEMES,EFFECTS,LANGUAGES,makeStorage,loadSettings,saveSettings,loadHistory,persistHistory,record,clearHistory,hasHistoryData,filtered,summarize,csv,percent,langFor} from './state-r6.js';
import {tr} from './i18n-r6.js';
const $=id=>document.getElementById(id);
// A cached previous HTML shell can coexist briefly with the versioned modules.
if(!$('clear-status')){const status=document.createElement('p');status.id='clear-status';status.className='caption';status.setAttribute('role','status');status.hidden=true;status.dataset.i18n='History cleared for this session. Browser storage could not be fully cleared.';status.textContent=status.dataset.i18n;$('history').insertBefore(status,$('manual-copy'))}
const priorVersion=document.querySelector('#about [data-i18n="Web full edition v3 r5"]');if(priorVersion){priorVersion.dataset.i18n='Web full edition v3 r6';priorVersion.textContent=priorVersion.dataset.i18n}

let local;try{local=window.localStorage}catch{}
const storage=makeStorage(local);
export let prefs=loadSettings(storage);
const history=loadHistory(storage);
let filter='all',model=null;
export const language=()=>langFor(prefs.language,navigator.language);
export const t=key=>tr(key,language());
export const coatName=coat=>t(({black:'Black cat',cream:'Cream cat',calico:'Calico cat'})[coat]??'Black cat');
export const historyRecords=()=>history.records.map(r=>({...r}));
export const muted=()=>!prefs.sound;
export const announce=text=>{$('announcement').textContent=text};
export function attachModel(value){model=value;refresh()}
export function setPref(key,value){prefs={...prefs,[key]:value};saveSettings(storage,prefs);refresh();model?.settingsChanged?.(key,value);}
export function setCoat(coat){if(COATS.includes(coat)){prefs={...prefs,coat};saveSettings(storage,prefs);refresh();}}
export function addRecord(face,power){if(record(history,face,power)){persistHistory(storage,history);renderHistory()}}
const groups=[
 ['power','Tap strength',POWERS,x=>x==='automatic'?t('Random'):x+'%'],['theme','Theme',THEMES,x=>t(({light:'Light',dark:'Dark',system:'System'})[x])],
 ['effects','Visual effects',EFFECTS,x=>t(({full:'Full',soft:'Soft',off:'Off'})[x])],['sound','Sound',[false,true],x=>x?t('On'):t('Muted')],
 ['language','Language',LANGUAGES,x=>t(({system:'System',zh:'简体中文',en:'English'})[x])]
];
const notes={power:()=>t(prefs.power==='automatic'?'Tap rolls use 40–60%; holding charges 60–100%.':'Fixed tap strength does not change the 60–100% hold range.'),theme:()=>t('The stage gradient is unchanged.'),effects:()=>t('Soft reduces flash intensity; Off hides all rings and impact effects. Physics is unchanged.')+(matchMedia('(prefers-reduced-motion: reduce)').matches?' '+t('Reduce motion is enabled. Extra effects are temporarily off.'):''),
 sound:()=>t('Muted by default. Sound follows the actual charge, strike and contact.'),
};
export function refresh(){
 const focused=document.activeElement?.dataset?.preferenceKey?{key:document.activeElement.dataset.preferenceKey,value:document.activeElement.dataset.preferenceValue}:null;
 document.documentElement.lang=language()==='zh'?'zh-CN':'en';document.documentElement.dataset.theme=prefs.theme;
 for(const el of document.querySelectorAll('[data-i18n]'))el.textContent=t(el.dataset.i18n);
 for(const el of document.querySelectorAll('[data-i18n-label]')){const text=t(el.dataset.i18nLabel);el.setAttribute('aria-label',text);if(el.hasAttribute('title'))el.title=text}
 for(const [key,title,choices,name] of groups){const section=$('pref-'+key);section?.replaceChildren(...choices.map(choice=>{const b=document.createElement('button');b.type='button';b.dataset.preferenceKey=key;b.dataset.preferenceValue=String(choice);b.textContent=name(choice);b.setAttribute('aria-pressed',String(prefs[key]===choice));b.onclick=()=>setPref(key,choice);return b}));if(notes[key])$('note-'+key).textContent=notes[key]();}
 if(focused){const target=[...document.querySelectorAll('[data-preference-key]')].find(el=>el.dataset.preferenceKey===focused.key&&el.dataset.preferenceValue===focused.value);target?.focus({preventScroll:true})}
 $('restore').disabled=Boolean(model?.busy?.());$('scene-reset').disabled=!model;
 renderHistory();model?.refresh?.();
}
function renderHistory(){
 const list=$('history-list');const selected=filtered(history.records,filter),sum=summarize(selected);list.replaceChildren();
 ['total','valid','unresolved'].forEach(k=>$('stat-'+k).textContent=sum[k]);$('face-counts').replaceChildren(...sum.counts.map((n,i)=>{const el=document.createElement('div'),face=document.createElement('strong'),bar=document.createElement('span'),fill=document.createElement('span'),count=document.createElement('small');face.textContent=i+1;bar.className='frequency-bar';fill.style.width=(n/Math.max(1,sum.valid)*100)+'%';bar.append(fill);count.textContent=n;el.append(face,bar,count);return el}));
 document.querySelectorAll('#history-filter button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.filter===filter)));
 if(!selected.length){const el=document.createElement('li');el.className='empty';el.textContent=t(history.records.length?'No matching rolls':'No rolls yet');list.append(el)}
 else for(const r of selected){const li=document.createElement('li'),face=document.createElement('strong'),stamp=document.createElement('span'),power=document.createElement('span');face.textContent=r.face??'Retry';if(r.face===null)face.title=t('No result');stamp.textContent=new Date(r.time).toLocaleString(language()==='zh'?'zh-CN':'en',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit'});power.textContent=percent(r)+'%';li.append(face,stamp,power);list.append(li);}
 $('clear-history').disabled=!hasHistoryData(storage,history);$('copy-csv').disabled=$('download-csv').disabled=!selected.length;
}
export function openPanel(id){const d=$(id);if(!d||d.open)return;model?.beforePanel?.();if(id==='history'){renderHistory();$('confirm-clear').hidden=true;$('manual-copy').hidden=true}d.showModal();refresh();}
for(const [button,name] of [['history-button','history'],['settings-button','settings'],['about-button','about']])$(button).onclick=()=>openPanel(name);
for(const d of document.querySelectorAll('dialog'))d.addEventListener('close',()=>refresh());
$('scene-reset').onclick=()=>model?.reset?.();
$('restore').onclick=async()=>{if(model?.busy?.())return;const oldCoat=prefs.coat;prefs={...DEFAULTS,coat:oldCoat};saveSettings(storage,prefs);refresh();model?.settingsChanged?.('restore',prefs);if(oldCoat!=='black'){if(model)await model.restoreCat?.();else setCoat('black')}announce(t('Settings restored'))};
for(const b of document.querySelectorAll('#history-filter button'))b.onclick=()=>{filter=b.dataset.filter;renderHistory()};
$('clear-history').onclick=()=>{$('clear-status').hidden=true;$('confirm-clear').hidden=false;$('cancel-clear').focus()};
$('cancel-clear').onclick=()=>{$('confirm-clear').hidden=true;$('clear-history').focus()};
$('confirm-clear-button').onclick=()=>{const cleared=clearHistory(storage,history);$('confirm-clear').hidden=true;$('clear-status').hidden=cleared;if(!cleared)announce(t('History cleared for this session. Browser storage could not be fully cleared.'));renderHistory()};
$('copy-csv').onclick=async()=>{const content=csv(filtered(history.records,filter));try{if(!navigator.clipboard?.writeText)throw Error('clipboard unavailable');await navigator.clipboard.writeText(content);announce(t('Copied CSV'))}catch{$('manual-copy').hidden=false;$('csv-text').value=content;$('csv-text').focus();$('csv-text').select();announce(t('CSV ready to copy manually'))}};
$('download-csv').onclick=()=>{const text=csv(filtered(history.records,filter)),blob=new Blob([text],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='random-history.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1500)};
matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change',()=>refresh());
refresh();
