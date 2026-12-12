/* Standalone backend: stores admin edits in this browser and loads published content from content.json */
(()=>{
let state=null,subs={};
const open=()=>new Promise((ok,no)=>{const r=indexedDB.open("match-site",1);r.onupgradeneeded=()=>r.result.createObjectStore("kv");r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const idb=(mode,fn)=>open().then(d=>new Promise((ok,no)=>{const t=d.transaction("kv",mode),q=fn(t.objectStore("kv"));t.oncomplete=()=>ok(q&&q.result);t.onerror=()=>no(t.error)}));
const persist=()=>idb("readwrite",s=>s.put(state,"state")).catch(()=>{});
let ready;
const init=()=>ready||(ready=(async()=>{
  try{state=await idb("readonly",s=>s.get("state"))}catch(e){}
  if(!state){try{const r=await fetch("content.json",{cache:"no-store"});state=r.ok?await r.json():null}catch(e){}}
  state=state||{docs:{},files:{}};state.docs=state.docs||{};state.files=state.files||{};
})());
window.blobUrl=id=>(state&&state.files[id])||"";
const snap=p=>({exists:p in state.docs,data:()=>JSON.parse(JSON.stringify(state.docs[p])),metadata:{fromCache:false}});
const db={doc:p=>({
  get:async()=>snap(p),
  set:async d=>{state.docs[p]=JSON.parse(JSON.stringify(d));await persist();(subs[p]||[]).forEach(f=>f(snap(p)))},
  delete:async()=>{delete state.docs[p];await persist();(subs[p]||[]).forEach(f=>f(snap(p)))},
  onSnapshot:f=>{(subs[p]=subs[p]||[]).push(f);setTimeout(()=>f(snap(p)),0)}
})};
const assets={
  upload:f=>new Promise((ok,no)=>{const r=new FileReader();r.onload=async()=>{const id=crypto.randomUUID().replace(/-/g,"");state.files[id]=r.result;await persist();ok({id})};r.onerror=no;r.readAsDataURL(f)}),
  delete:async id=>{delete state.files[id];await persist()}
};
window.claude={use:async n=>{await init();return n==="db"?db:n==="assets"?assets:n==="user"?{canEdit:async()=>true}:null}};
addEventListener("DOMContentLoaded",()=>{
  const a=document.getElementById("admin"),box=document.createElement("div");
  box.innerHTML='<h2>Publish your changes</h2><p>Your edits are saved in this browser. To make them live, download content.json and replace the one in your website folder, then upload the folder again.</p><button id="exp">Download content.json</button> <button id="wipe">Discard edits in this browser</button>';
  a.append(box);
  box.querySelector("#exp").onclick=()=>{const docs={...state.docs};delete docs["private/login"];
    const u=URL.createObjectURL(new Blob([JSON.stringify({docs,files:state.files})],{type:"application/json"}));
    const l=document.createElement("a");l.href=u;l.download="content.json";l.click();URL.revokeObjectURL(u)};
  box.querySelector("#wipe").onclick=async()=>{if(confirm("Discard all edits made in this browser?")){await idb("readwrite",s=>s.delete("state"));location.reload()}};
});
})();
