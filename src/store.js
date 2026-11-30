const DB_NAME='takes-credit-v1';
const STORES=['products','khata_customers','bills','bill_items','audit_logs','meta'];
let dbPromise;
export function openDB(){
 if(!('indexedDB' in globalThis)) return Promise.resolve(null);
 if(dbPromise) return dbPromise;
 dbPromise=new Promise((resolve,reject)=>{
  const req=indexedDB.open(DB_NAME,1);
  req.onupgradeneeded=()=>{const db=req.result; for(const name of STORES) if(!db.objectStoreNames.contains(name)) db.createObjectStore(name,{keyPath:'id'});};
  req.onsuccess=()=>resolve(req.result); req.onerror=()=>reject(req.error);
 });
 return dbPromise;
}
export async function all(store){const db=await openDB(); if(!db)return JSON.parse(localStorage.getItem(`tc:${store}`)||'[]'); return new Promise((resolve,reject)=>{const r=db.transaction(store).objectStore(store).getAll();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
export async function put(store,value){const db=await openDB(); if(!db){const rows=await all(store),i=rows.findIndex(x=>x.id===value.id); if(i>=0)rows[i]=value;else rows.push(value);localStorage.setItem(`tc:${store}`,JSON.stringify(rows));return value;} return new Promise((resolve,reject)=>{const tx=db.transaction(store,'readwrite');tx.objectStore(store).put(value);tx.oncomplete=()=>resolve(value);tx.onerror=()=>reject(tx.error);});}
export async function remove(store,id){const db=await openDB();if(!db){localStorage.setItem(`tc:${store}`,JSON.stringify((await all(store)).filter(x=>x.id!==id)));return;}return new Promise((resolve,reject)=>{const tx=db.transaction(store,'readwrite');tx.objectStore(store).delete(id);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});}
export const uuid=()=>crypto.randomUUID?.()||`${Date.now()}-${Math.random().toString(16).slice(2)}`;

// Queue is intentionally adapter-agnostic so it is testable without a network or browser.
export class OfflineSyncQueue{
 constructor({send,online=()=>true,onSynced=()=>{}}){this.send=send;this.online=online;this.onSynced=onSynced;this.items=[];}
 enqueue(record){this.items.push({...record,sync_status:'PENDING'});return this.items.at(-1);}
 async flush(){if(!this.online())return {synced:0,pending:this.items.length};let synced=0;for(let i=0;i<this.items.length;){const item=this.items[i];try{await this.send(item);item.sync_status='SYNCED';await this.onSynced(item);this.items.splice(i,1);synced++;}catch{item.sync_status='PENDING';i++;}}return {synced,pending:this.items.length};}
}

export async function queueRecord(record){const queue=(await all('meta')).find(x=>x.id==='sync-queue')?.items||[];const queued={...record,id:record.id||uuid(),sync_status:'PENDING',queued_at:new Date().toISOString()};queue.push(queued);await put('meta',{id:'sync-queue',items:queue});return queued;}
export async function syncPending(){
 const row=(await all('meta')).find(x=>x.id==='sync-queue')||{id:'sync-queue',items:[]};
 if(!navigator.onLine)return {synced:0,pending:row.items.length};
 let synced=0;const remain=[];
 for(const item of row.items){try{await syncToSupabase(item);item.sync_status='SYNCED';synced++;}catch{remain.push(item);}}
 await put('meta',{id:'sync-queue',items:remain});return {synced,pending:remain.length};
}
async function syncToSupabase(item){
 // Hosts may supply a local SQLite/API bridge; Supabase REST is the alternate adapter.
 const {table,queued_at,...body}=item;
 if(table==='bills')delete body.customer_name;
 if(table!=='bills')delete body.sync_status;
 if(table==='bill_items'){delete body.product_name;delete body.unit;}

 if(globalThis.takesCreditSync?.send){await globalThis.takesCreditSync.send({table,...body});return;}
 const url=import.meta.env?.VITE_SUPABASE_URL, key=import.meta.env?.VITE_SUPABASE_ANON_KEY;
 if(!url||!key) throw new Error('No SQLite or Supabase sync adapter is configured');
 const res=await fetch(`${url}/rest/v1/${table}`,{method:'POST',headers:{apikey:key,Authorization:`Bearer ${key}`,'Content-Type':'application/json',Prefer:'resolution=merge-duplicates'},body:JSON.stringify(body)});
 if(!res.ok)throw new Error(`Sync failed: ${res.status}`);
}
