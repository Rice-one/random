export class TextureCache {
  constructor(load){this.load=load;this.inflight=new Map();this.complete=new Map()}
  get(coat){
    if(this.complete.has(coat))return Promise.resolve(this.complete.get(coat));
    if(this.inflight.has(coat))return this.inflight.get(coat);
    const request=Promise.resolve().then(()=>this.load(coat)).then(texture=>{
      this.complete.set(coat,texture);this.inflight.delete(coat);return texture;
    }).catch(error=>{this.inflight.delete(coat);throw error});
    this.inflight.set(coat,request);return request;
  }
  async preload(coats){
    for(const coat of coats){try{await this.get(coat)}catch{}}
  }
}
export class SelectionGate {
  constructor(){this.pending=null}
  begin(coat){if(this.pending)return null;return this.pending=Object.freeze({coat})}
  isCurrent(request){return this.pending===request}
  cancel(){this.pending=null}
}
