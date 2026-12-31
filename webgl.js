export const renderCanvas=document.createElement('canvas');
const attributes={alpha:true,antialias:true,powerPreference:'default'};
let context=null;
try{context=renderCanvas.getContext('webgl2',attributes)}catch{}
export const renderContext=context;
