import {renderContext} from './webgl.js';
import {t} from './interface-r6.js';
const loading=document.getElementById('loading');
function fail(kind){
 loading.dataset.failure=kind;
 const holder=document.createElement('div');holder.className='load-help';
 const head=document.createElement('strong'),detail=document.createElement('span');
 const title=kind==='webgl'?'3D is not available in this browser.':'Could not load the 3D scene.';
 const text=kind==='webgl'?'Open this link in Safari, Chrome or Edge with hardware acceleration enabled. Some in-app browsers disable WebGL 2.':'Check your connection and reload this page.';
 head.dataset.i18n=title;head.textContent=t(title);detail.dataset.i18n=text;detail.textContent=t(text);holder.append(head,detail);loading.replaceChildren(holder);
}
if(!renderContext){fail('webgl')}else{
 import('./app-r6.js').catch(error=>{fail(loading.dataset.failure==='webgl'?'webgl':'network');console.error(error)});
}
