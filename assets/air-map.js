const requestedMapView=new URLSearchParams(location.search).has('lat');let defaultMapView={latitude:.3136,longitude:32.5811,zoom:12};
/* Public map reads only the server's complete published dataset. */
const el=id=>document.getElementById(id),node=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
const map=L.map('map',{zoomControl:false,preferCanvas:true}).setView([0.3136,32.5811],12);
L.control.zoom({position:'topright'}).addTo(map);
const tiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',maxNativeZoom:19,maxZoom:20}).addTo(map);
tiles.on('tileerror',()=>{el('tileStatus').textContent='Some background map tiles could not load. Reading filters and downloads remain available.';});
const points=L.layerGroup().addTo(map),labels=L.layerGroup().addTo(map),pointLimit=6000;
let records=[],snapshot=null,loaded=false,loading=false,initialState=false;
let legendItems=[{minimum:0,label:'0–12.0',color:'#00ff00'},{minimum:12.1,label:'12.1–35.4',color:'#ffff00'},{minimum:35.5,label:'35.5–55.4',color:'#ffa500'},{minimum:55.5,label:'55.5–150.4',color:'#ff0000'},{minimum:150.5,label:'150.5–250.4',color:'#800080'},{minimum:250.5,label:'250.5+',color:'#800000'}],legendSource='';
function color(pm){return [...legendItems].reverse().find(item=>pm>=item.minimum)?.color||'#808080';}
const legend=L.control({position:'bottomleft'});
legend.onAdd=()=>{const div=L.DomUtil.create('div','legend'),details=node('details'),summary=node('summary','PM2.5 legend');details.append(summary,node('b','PM2.5 (µg/m³)'));for(const item of legendItems){const row=node('div'),swatch=node('i');swatch.style.background=item.color;row.append(swatch,document.createTextNode(item.label));details.append(row);}if(legendSource){const link=node('a','Legend source');link.href=legendSource;link.target='_blank';link.rel='noopener';details.append(link);}div.append(details);L.DomEvent.disableClickPropagation(div);return div;};legend.addTo(map);
function toast(text){el('toast').textContent=text;el('toast').style.display='block';clearTimeout(toast.timer);toast.timer=setTimeout(()=>el('toast').style.display='none',2000);}
function state(){const center=map.getCenter();return new URLSearchParams({c:el('selContributor').value,min:el('minPM').value,max:el('maxPM').value,p:el('chkPoints').checked?'1':'0',l:el('chkLabels').checked?'1':'0',z:el('chkAutoZoom').checked?'1':'0',lat:center.lat.toFixed(5),lng:center.lng.toFixed(5),zoom:map.getZoom()});}
function updateURL(){if(window.parent===window&&!new URLSearchParams(location.search).has('preview'))history.replaceState(null,'',location.pathname+'?'+state());}
function applyURL(){const p=new URLSearchParams(location.search);const contributor=p.get('c');if([...el('selContributor').options].some(o=>o.value===contributor))el('selContributor').value=contributor;for(const id of ['minPM','maxPM']){const value=Number(p.get(id==='minPM'?'min':'max'));if(p.has(id==='minPM'?'min':'max')&&Number.isFinite(value)&&value>=0)el(id).value=value;}for(const [key,id]of [['p','chkPoints'],['l','chkLabels'],['z','chkAutoZoom']])if(p.has(key))el(id).checked=p.get(key)==='1';const lat=Number(p.get('lat')),lng=Number(p.get('lng')),zoom=Number(p.get('zoom'));if(p.has('lat')&&p.has('lng')&&Number.isFinite(lat)&&Number.isFinite(lng)&&lat>=-2&&lat<=5&&lng>=29&&lng<=36&&Number.isInteger(zoom)&&zoom>=3&&zoom<=20)map.setView([lat,lng],zoom);}
function render(preserveView=false){
  if(!loaded)return;points.clearLayers();labels.clearLayers();
  const min=Number(el('minPM').value),max=Number(el('maxPM').value),who=el('selContributor').value;
  if(!Number.isFinite(min)||!Number.isFinite(max)||min<0||max<min){el('statNote').textContent='Enter a nonnegative minimum and a maximum at least as large.';for(const id of ['statReadings','statContrib','statAvg','statMax'])el(id).textContent='—';return;}
  const filtered=records.filter(r=>(who==='__ALL__'||r.contributor===who)&&r.pm>=min&&r.pm<=max);
  const groups=new Map();let sum=0,maximum=0;
  for(const r of filtered){sum+=r.pm;maximum=Math.max(maximum,r.pm);if(!groups.has(r.contributor))groups.set(r.contributor,[]);groups.get(r.contributor).push(r);}
  el('statReadings').textContent=filtered.length.toLocaleString();el('statContrib').textContent=groups.size.toLocaleString();el('statAvg').textContent=filtered.length?(sum/filtered.length).toFixed(1):'—';el('statMax').textContent=filtered.length?maximum.toFixed(1):'—';
  const shown=Math.min(pointLimit,filtered.length);
  if(el('chkPoints').checked)for(let i=0;i<shown;i++){const r=filtered[Math.floor(i*filtered.length/shown)],popup=node('div');popup.append(node('strong',r.contributor),node('p',r.pm+' µg/m³'),node('small',r.time?'Recorded local time: '+r.time+' (timezone unconfirmed)':'Recording time unavailable'));L.circleMarker([r.lat,r.lng],{radius:4,fillColor:color(r.pm),color:'transparent',weight:0,fillOpacity:.72}).bindPopup(popup).addTo(points);}
  if(el('chkLabels').checked)for(const [name,list]of groups){const mid=list[Math.floor(list.length/2)],label=node('div',name);label.className='start-label';L.marker([mid.lat,mid.lng],{icon:L.divIcon({className:'',html:label,iconSize:[1,1]}),interactive:false}).addTo(labels);}
  el('statNote').textContent=filtered.length?(el('chkPoints').checked&&shown<filtered.length?'Showing '+shown.toLocaleString()+' sampled points. ':'')+'Statistics include all '+filtered.length.toLocaleString()+' matching readings.':'No published readings match these filters.';
  if(!preserveView&&filtered.length&&el('chkAutoZoom').checked)map.fitBounds(filtered.map(r=>[r.lat,r.lng]),{padding:[35,35],maxZoom:17});updateURL();
}
async function load(){
  if(loading)return;loading=true;el('retryData').hidden=true;
  try{const previewId=new URLSearchParams(location.search).get('preview');const response=await fetch(previewId?'/api/admin/air/preview/'+encodeURIComponent(previewId):'/api/air-map');if(!response.ok)throw Error('Readings unavailable');const data=await response.json();if(data.schema!==1||!Array.isArray(data.collections))throw Error('Invalid dataset');
    const next=[];for(const c of data.collections)for(const r of c.readings){if(!Array.isArray(r)||!r.slice(0,3).every(Number.isFinite)||Math.abs(r[0])>90||Math.abs(r[1])>180||r[2]<0)continue;next.push({lat:r[0],lng:r[1],pm:r[2],time:r[3],contributor:c.contributor});}
    snapshot=data;records=next;loaded=true;el('btnShare').disabled=!!data.preview||!!document.getElementById('mapDraftSettings');const selected=el('selContributor').value;
    el('selContributor').replaceChildren(new Option('All contributors','__ALL__'),...[...new Set(data.collections.map(c=>c.contributor))].map(name=>new Option(name+(data.collections.some(c=>c.contributor===name&&c.readings.length)?'':' (under review)'),name)));el('selContributor').value=[...el('selContributor').options].some(o=>o.value===selected)?selected:'__ALL__';
    if(!initialState){applyURL();initialState=true;}
    el('lastUpdated').textContent=(data.preview?'PRIVATE DRAFT PREVIEW · ':'Published community monitoring · ')+records.length.toLocaleString()+' validated readings. Recorded times have no confirmed timezone.';
    el('dataQuality').textContent=Number(data.quality.invalidCoordinates||0).toLocaleString()+' archived source rows with invalid coordinates are withheld pending review. Recent-time filters are unavailable until recording timezones are confirmed. The default maximum filter is 500; raise it to include higher readings.';
    el('downloadLinks').replaceChildren(...data.collections.map(c=>{const li=node('li');if(c.readings.length){const a=node('a',(c.title||c.file)+' · '+c.contributor+' — '+c.readings.length.toLocaleString()+' readings');if(data.preview)li.append(document.createTextNode(a.textContent+' (downloads available after publishing)'));else{a.href='/api/air-map/download/'+encodeURIComponent(c.file);li.append(a);}}else li.textContent=c.contributor+' — withheld for coordinate review';return li;}));render(requestedMapView);
  }catch(error){el('lastUpdated').textContent=loaded?'Could not refresh readings. Showing the last successfully loaded dataset.':'Map readings are unavailable. Please retry shortly.';el('retryData').hidden=false;}
  finally{loading=false;}
}
for(const id of ['selContributor','minPM','maxPM','chkPoints','chkLabels','chkAutoZoom'])el(id).addEventListener('change',()=>render());
let rangeTimer;for(const id of ['minPM','maxPM'])el(id).addEventListener('input',()=>{clearTimeout(rangeTimer);rangeTimer=setTimeout(render,150);});
el('btnReset').onclick=()=>{el('selContributor').value='__ALL__';el('minPM').value=0;el('maxPM').value=500;el('chkPoints').checked=true;el('chkLabels').checked=false;el('chkAutoZoom').checked=false;map.setView([defaultMapView.latitude,defaultMapView.longitude],defaultMapView.zoom);render();};
// Reuse the same view action outside the collapsed phone filter panel.
const shareView=el('btnShare');
const desktopShareRow=shareView.parentElement;
const compactMap=matchMedia('(max-width:700px)');
function placeShareView(){
  if(compactMap.matches)el('filterSwitch').after(shareView);
  else desktopShareRow.append(shareView);
}
compactMap.addEventListener('change',placeShareView);
placeShareView();
shareView.disabled=true;
el('btnShare').onclick=async()=>{const url=new URL('/map/index.html',location.origin);url.search=state().toString();try{await navigator.clipboard.writeText(url.href);toast('Map link copied');}catch{prompt('Copy this map link:',url.href);}};
el('btnDownloadList').onclick=()=>el('downloads').showModal();el('closeDownloads').onclick=()=>el('downloads').close();
el('btnCopyMethods').onclick=async()=>{const text=el('methodText').textContent;try{await navigator.clipboard.writeText(text);toast('Methodology copied');}catch{prompt('Copy methodology:',text);}};
el('filterSwitch').onclick=()=>{const open=document.body.classList.toggle('filters-open');el('filterSwitch').setAttribute('aria-expanded',String(open));el('filterSwitch').querySelector('span').textContent=open?'Return to map':'Filters and readings';requestAnimationFrame(()=>map.invalidateSize());};
el('retryData').onclick=load;map.on('moveend',()=>{if(loaded)updateURL();});load();
setInterval(()=>{if(!document.hidden)load();},300000);

(document.getElementById('mapDraftSettings')?Promise.resolve(JSON.parse(document.getElementById('mapDraftSettings').textContent)):fetch('/api/map-settings').then(r=>r.ok?r.json():{})).then(settings=>{if(settings.legend?.length){legendItems=settings.legend;legendSource=settings.legendSource||'';legend.remove();legend.addTo(map);render(requestedMapView);}if(settings.title)document.title=settings.title;if(settings.intro)el('mapIntro').textContent=settings.intro;if(settings.methodology)el('methodText').textContent=settings.methodology;if(settings.guidance)el('guidanceText').textContent=settings.guidance;if(Number.isFinite(settings.latitude)&&Number.isFinite(settings.longitude)&&Number.isFinite(settings.zoom)){defaultMapView=settings;if(!requestedMapView)map.setView([settings.latitude,settings.longitude],settings.zoom);}}).catch(()=>{});
