const $ = selector => document.querySelector(selector);
const form = $("#composer"), fields = form.elements;
const dialog = $("#preview-dialog"), live = $("#live"), note = $("#message");
let editions=[], current=null, createId=null, dirty=false, busy=false;
let csrf = "";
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
  $(".queue").hidden=editions.length===0;
  $("#new").hidden=!current && !dirty;
  $("#items").replaceChildren(...editions.map(r=>{
    const b=document.createElement("button"), title=document.createElement("strong"), meta=document.createElement("small");
    b.type="button"; b.className="edition-row"; b.setAttribute("aria-current",String(r.id===current?.id));
    title.textContent=r.draft.title||"Untitled draft"; meta.textContent=label(r.draft)+", "+state(r);
    b.append(title,meta); b.onclick=()=>{if(!busy && canSwitch()) openEdition(r);}; return b;
  }));
}
function canSwitch(){return !dirty || window.confirm("Discard unsaved changes to this draft?");}
function updateType() {
  const air=fields.type.value==="bulletin";
  $("#story-topic").hidden=air;
  $("#form-heading").textContent=current ? label(current.draft) : "New draft";
  $(".type-choice").hidden=!!current;
  $("#body-label").textContent=air?"Bulletin text":"Article text";
  $("#article-source").hidden=air;
  const destination=air?$("#air-fields"):$("#source-home");
  if($("#source-fields").parentElement!==destination)destination.append($("#source-fields"));
  $("#air-fields").hidden=!air;
  $("#source-label span").textContent=air?"Data source":"Source name";
}
function openEdition(r) {
  current=r;createId=r ? null : crypto.randomUUID();form.reset();
  for (const field of form.elements) field.setCustomValidity?.("");
  const localDate=new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Nairobi",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
  fields.date.value=localDate;
  if(r) for(const [k,v] of Object.entries(r.draft)) fields[k].value=v;
  form.querySelectorAll('[name=type]').forEach(b=>b.disabled=!!r);
  dirty=false;$("#state").textContent=r ? state(r) : "";
  $("#article-source").open=!!(r?.draft.source || r?.draft.url);live.hidden=!r?.live;
  if(r?.live)live.href="/pages/"+r.live.type+"-"+r.id+".html";
  say("");updateType();drawList();
}
function data(){
  const d={};
  for(const k of ["type","title","author","date","topic","summary","body","source","url","start","end","average"]) d[k]=fields[k].value;
  return d;
}
async function post(path,payload) {
 const response=await fetch(path,{method:"POST",headers:{"Content-Type":"application/json","X-CSRF-Token":csrf},body:JSON.stringify(payload)});
 const result=await response.json();
 if(!response.ok) throw Object.assign(Error(result.error||"The request failed. Try again."),{field:result.field});return result;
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
 }catch(error){
   say(error.message||"Could not reach the local server.",true);
   const field=fields.namedItem(error.field || "");
   if(field){
     form.inert=false;
     field.setCustomValidity(error.message);
     field.focus();
     field.reportValidity();
   }else note.scrollIntoView({block:"nearest"});
 }
 finally{busy=false;form.inert=false;$("#new").disabled=false;}
}
form.addEventListener("input",event=>{event.target.setCustomValidity?.("");dirty=true;$("#state").textContent="Unsaved changes";say("");$("#new").hidden=false;updateType();});
form.onsubmit=e=>{e.preventDefault();run(e.submitter?.value||"save");};
$("#preview").onclick=()=>run("preview");$("#close-preview").onclick=()=>dialog.close();
dialog.addEventListener("close",()=>$("#preview").focus());
$("#new").onclick=()=>{if(canSwitch()){openEdition(null);fields.title.focus();}};
window.addEventListener("beforeunload",e=>{if(dirty){e.preventDefault();e.returnValue="";}});
(async()=>{openEdition(null);try{const identity=await (await fetch("/api/admin/session")).json();if(!identity.user){location.href="/admin/";return;}csrf=identity.user.csrf;const response=await fetch("/api/editorial");if(!response.ok)throw Error();editions=(await response.json()).sort((a,b)=>b.updated.localeCompare(a.updated));drawList();}
 catch{say("Could not load saved editions. Refresh to try again.",true);}})();

