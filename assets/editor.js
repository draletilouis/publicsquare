const $ = selector => document.querySelector(selector);
const form = $("#composer"), fields = form.elements;
const dialog = $("#preview-dialog"), live = $("#live"), note = $("#message");
let editions=[], current=null, createId=null, dirty=false, busy=false;
const label = d => d.type==="article" ? "Article" : "Weekly air bulletin";
function state(r) {
  if (!r) return "New draft";
  if (!r.live) return "Draft";
  return JSON.stringify(r.draft)===JSON.stringify(r.live) ? "Published" : "Unpublished changes";
}
function say(text,error=false) {
  note.textContent=text;
  note.parentElement.dataset.error=String(error);
}
function drawList() {
  $("#count").textContent=editions.length;
  $("#empty").hidden=editions.length>0;
  $("#items").replaceChildren(...editions.map(r=>{
    const b=document.createElement("button"), title=document.createElement("strong"), meta=document.createElement("small");
    b.type="button"; b.className="edition-row"; b.setAttribute("aria-current",String(r.id===current?.id));
    title.textContent=r.draft.title||"Untitled draft"; meta.textContent=label(r.draft)+" · "+state(r);
    b.append(title,meta); b.onclick=()=>{if(!busy && canSwitch()) openEdition(r);}; return b;
  }));
}
function canSwitch(){return !dirty || window.confirm("Discard unsaved changes to this draft?");}
function updateType() {
  const air=fields.type.value==="bulletin";
  $("#form-heading").textContent=air?"Write a weekly air bulletin":"Write an article";
  $("#air-fields").hidden=!air;
  $("#source-label span").textContent=air?"Data source":"Source name (optional)";
}
function openEdition(r) {
  current=r;createId=r ? null : crypto.randomUUID();form.reset();
  const localDate=new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Nairobi",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
  fields.date.value=localDate;
  if(r) for(const [k,v] of Object.entries(r.draft)) fields[k].value=v;
  form.querySelectorAll('[name=type]').forEach(b=>b.disabled=!!r);
  dirty=false;$("#state").textContent=state(r);live.hidden=!r?.live;
  if(r?.live)live.href="/pages/"+r.live.type+"-"+r.id+".html";
  say("");updateType();drawList();
}
function data(){
  const d={};
  for(const k of ["type","title","author","date","summary","body","source","url","start","end","average"]) d[k]=fields[k].value;
  return d;
}
async function post(path,payload) {
 const response=await fetch(path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
 const result=await response.json();
 if(!response.ok) throw Error(result.error||"The request failed. Try again.");return result;
}
async function run(action) {
 if(busy)return;
 const draft=data();
 busy=true;form.inert=true;$("#new").disabled=true;
 try {
   if(action==="preview") {
     const result=await post("/api/editorial/preview",{draft});
     dialog.querySelector("iframe").srcdoc=result.html;dialog.showModal();return;
   }
   const result=await post("/api/editorial",{action,id:current?.id,createId,version:current?.version,draft});
   editions=[result,...editions.filter(r=>r.id!==result.id)];openEdition(result);
   say(action==="publish"?"Published to the local site.":"Draft saved.");
 }catch(error){say(error.message||"Could not reach the local server.",true);note.scrollIntoView({block:"nearest"});}
 finally{busy=false;form.inert=false;$("#new").disabled=false;}
}
form.addEventListener("input",()=>{dirty=true;$("#state").textContent="Unsaved changes";say("");updateType();});
form.onsubmit=e=>{e.preventDefault();run(e.submitter?.value||"save");};
$("#preview").onclick=()=>run("preview");$("#close-preview").onclick=()=>dialog.close();
dialog.addEventListener("close",()=>$("#preview").focus());
$("#new").onclick=()=>{if(canSwitch()){openEdition(null);fields.title.focus();}};
window.addEventListener("beforeunload",e=>{if(dirty){e.preventDefault();e.returnValue="";}});
(async()=>{openEdition(null);try{const response=await fetch("/api/editorial");if(!response.ok)throw Error();editions=(await response.json()).sort((a,b)=>b.updated.localeCompare(a.updated));drawList();}
 catch{say("Could not load saved editions. Refresh to try again.",true);}})();

