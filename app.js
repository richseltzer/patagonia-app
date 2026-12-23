'use strict';
// No trip data lives in this code. It is imported on the phone and kept in IndexedDB.
let trip = null;                       // imported trip file
let user = {edits:{}, notes:{}, checks:{}, added:[], extraItems:[], docs:{}};
let tab = 'today', openDay = null, editing = null, testNow = null;

const db = new Promise((ok, no) => {
  const r = indexedDB.open('trip', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kv');
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
async function get(k){const d=await db;return new Promise((ok,no)=>{const r=d.transaction('kv').objectStore('kv').get(k);r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)})}
async function put(k,v){const d=await db;return new Promise((ok,no)=>{const t=d.transaction('kv','readwrite');t.objectStore('kv').put(v,k);t.oncomplete=()=>ok();t.onerror=t.onabort=()=>no(t.error)})}
async function save(){try{await put('user',user)}catch(e){alert('Could not save on this phone: '+e)}}

const $ = s => document.querySelector(s);
function el(tag, props={}, ...kids){
  const e = document.createElement(tag);
  for (const [k,v] of Object.entries(props)) k.startsWith('on') ? e[k]=v : (k in e ? e[k]=v : e.setAttribute(k,v));
  e.append(...kids.flat().filter(x => x!=null && x!==false));
  return e;
}
const btn = (text, onclick, cls='') => el('button',{onclick,className:cls},text);

// All event times are wall-clock time where the event happens (UTC offset is in the trip file).
const off = () => trip.offsetHours;
const toDate = s => new Date(s + ':00' + (off()<0?'-':'+') + String(Math.abs(off())).padStart(2,'0') + ':00');
const local = d => new Date(d.getTime() + off()*3600e3).toISOString().slice(0,16);
const now = () => testNow ? toDate(testNow) : new Date();
const fmtTime = s => new Date(s+':00Z').toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',timeZone:'UTC'});
const fmtDay = s => new Date(s.slice(0,10)+'T12:00:00Z').toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'});

function events(){
  const list = [...trip.events, ...user.added].map(e => ({...e, ...(user.edits[e.id]||{})}));
  // "Start walking by" times are worked out from a fixed departure.
  for (const e of list) if (e.leaveFor){
    const target = list.find(x => x.id===e.leaveFor);
    if (target) e.time = local(new Date(toDate(target.time) - ((target.earlyMin||0) + e.walkHours*60 + e.cushionMin)*60e3));
  }
  return list.sort((a,b) => a.time.localeCompare(b.time));
}
function until(e){
  const m = Math.round((toDate(e.time) - now())/60000);
  if (m <= 0) return 'now';
  const d = Math.floor(m/1440), h = Math.floor(m%1440/60);
  return 'in ' + (d ? d+' d '+h+' h' : h ? h+' h '+(m%60)+' min' : m+' min');
}
function dayWord(e){
  const t = local(now()).slice(0,10), n = local(new Date(now().getTime()+864e5)).slice(0,10), d = e.time.slice(0,10);
  return d===t ? 'Today' : d===n ? 'Tomorrow' : fmtDay(e.time);
}
const whenText = e => e.flex ? e.flex : fmtTime(e.time) + (e.approx ? ' (approx.)' : '');

function docsFor(e){ return [...(e.docs||[]), ...(user.docs[e.id]||[])] }
function docById(id){ return trip.docs[id] || (user.files||{})[id] }
function openDoc(id){
  const d = docById(id); if (!d) return;
  $('#pages').replaceChildren(...d.pages.map(src => el('img',{src,alt:d.name,onclick:ev=>ev.target.classList.toggle('zoom')})));
  $('#viewer').hidden = false; $('#viewer').scrollTo(0,0);
}

function card(e, isNext){
  const c = el('div',{className:'card'+(isNext?' next':'')},
    el('div',{className:'when'}, `${isNext?'NEXT · ':''}${dayWord(e)} · ${whenText(e)}${isNext&&!e.flex?' · '+until(e):''}`),
    el('h3',{},e.title),
    e.where && el('div',{},e.where),
    e.detail && el('div',{className:'when'},e.detail),
    e.earlyMin ? el('div',{}, el('b',{},'Be there by '+fmtTime(local(new Date(toDate(e.time)-e.earlyMin*60e3))))) : null,
    docsFor(e).map(id => docById(id) && btn('Show: '+docById(id).name, ()=>openDoc(id), 'primary')),
    user.notes[e.id] && el('div',{className:'note'},user.notes[e.id]),
    el('div',{className:'row'}, btn(editing===e.id?'Cancel':'Note / change', ()=>{editing = editing===e.id?null:e.id; render()})));
  if (editing===e.id) c.append(editor(e));
  return c;
}
function editor(e){
  const note = el('textarea',{rows:3,value:user.notes[e.id]||''});
  const time = el('input',{type:'datetime-local',value:e.time,disabled:!!e.leaveFor});
  const walk = e.leaveFor && el('input',{type:'number',step:'0.25',min:'0',value:e.walkHours});
  const cush = e.leaveFor && el('input',{type:'number',step:'15',min:'0',value:e.cushionMin});
  const file = el('input',{type:'file',accept:'image/*'});
  return el('div',{},
    el('p',{},'Note', note), el('p',{},'Date and time (local)', time),
    walk && el('p',{},'Walking hours', walk), cush && el('p',{},'Safety cushion (minutes)', cush),
    el('p',{},'Attach a photo or screenshot', el('br'), file),
    btn('Save', async () => {
      user.notes[e.id] = note.value.trim();
      const ch = {...(user.edits[e.id]||{})};
      if (walk){ ch.walkHours = +walk.value; ch.cushionMin = +cush.value }
      else if (time.value && time.value!==e.time){ ch.time = time.value; ch.flex = ''; ch.approx = false }
      user.edits[e.id] = ch;
      if (file.files[0]){
        const data = await new Promise(ok => {const r=new FileReader(); r.onload=()=>ok(r.result); r.readAsDataURL(file.files[0])});
        const id = 'u'+Date.now();
        (user.files ||= {})[id] = {name:file.files[0].name, pages:[data]};
        (user.docs[e.id] ||= []).push(id);
      }
      editing = null; await save(); render();
    }, 'primary'));
}

const views = {
  today(){
    const all = events(), t = now();
    const upcoming = all.filter(e => toDate(e.time) > t - 15*60e3);
    const next = upcoming[0];
    const out = [];
    for (const e of upcoming.filter(x => x.leaveFor && toDate(x.time) - t < 36*3600e3)){
      const target = all.find(x => x.id===e.leaveFor);
      out.push(el('div',{className:'alert'}, `${dayWord(e)}: be walking by ${fmtTime(e.time)} to make the ${fmtTime(target.time)} ${target.short||target.title}.`));
    }
    if (!next) return [el('div',{className:'card'},'The trip is over. Welcome back.')];
    const past = all.filter(e => toDate(e.time) <= t - 15*60e3);
    const current = past[past.length-1];
    out.push(card(next, true));
    if (current && current.time.slice(0,10)===local(t).slice(0,10)) out.push(el('h2',{},'Most recent'), card(current));
    const rest = upcoming.slice(1,4);
    if (rest.length) out.push(el('h2',{},'Coming up'), ...rest.map(e=>card(e)));
    return out;
  },
  days(){
    const all = events(), days = [...new Set(all.map(e=>e.time.slice(0,10)))];
    if (!days.includes(openDay)) openDay = days.find(d => d >= local(now()).slice(0,10)) || days[0];
    const title = el('input',{type:'text',placeholder:'Add an event'});
    const time = el('input',{type:'time',value:'12:00'});
    return [
      el('div',{className:'row'}, days.map(d => btn(fmtDay(d), ()=>{openDay=d; render()}, d===openDay?'primary':''))),
      el('h2',{},fmtDay(openDay)),
      ...all.filter(e=>e.time.slice(0,10)===openDay).map(e=>card(e)),
      el('div',{className:'card'}, title, time, btn('Add to this day', async()=>{
        if (!title.value.trim()) return;
        user.added.push({id:'a'+Date.now(), title:title.value.trim(), time:openDay+'T'+(time.value||'12:00')});
        await save(); render();
      }, 'primary'))];
  },
  docs(){
    const mine = Object.entries(user.files||{});
    return [...Object.entries(trip.docs), ...mine].map(([id,d]) =>
      el('div',{className:'card'}, btn(d.name, ()=>openDoc(id), 'primary')));
  },
  pack(){
    const groups = [...trip.lists, {name:'Added by me', items:user.extraItems}];
    const add = el('input',{type:'text',placeholder:'Add an item'});
    return [...groups.filter(g=>g.items.length).map(g => el('div',{className:'card'},
      el('h3',{}, `${g.name} (${g.items.filter(i=>user.checks[i]).length}/${g.items.length})`),
      g.items.map(i => el('label',{className:'check'},
        el('input',{type:'checkbox',checked:!!user.checks[i],onchange:async ev=>{user.checks[i]=ev.target.checked; await save(); render()}}),
        el('span',{className:user.checks[i]?'done':''},i))))),
      el('div',{className:'card'}, add, btn('Add', async()=>{
        const v = add.value.trim(); if (!v) return;
        user.extraItems.push(v); await save(); render();
      }, 'primary'))];
  },
  more(){
    const test = el('input',{type:'datetime-local',value:testNow||''});
    return [
      el('div',{className:'card'}, el('h3',{},'Preview another date'),
        'See what the Today screen will show at a given local time.', test,
        btn('Preview', ()=>{testNow=test.value||null; tab='today'; render()}, 'primary'),
        btn('Back to real time', ()=>{testNow=null; tab='today'; render()}, 'primary')),
      el('div',{className:'card'}, el('h3',{},'Backup'),
        'Saves your notes, changes, ticks and added photos. Keep it in the Files app.',
        btn('Export backup', exportBackup, 'primary'), el('p',{},'Restore a backup', el('br'), picker(restore))),
      el('div',{className:'card'}, el('h3',{},'Replace trip file'), 'Your notes and ticks are kept.', el('br'), picker(importTrip))];
  }
};
function picker(fn){
  return el('input',{type:'file',accept:'.json,application/json',onchange:async ev=>{
    const f = ev.target.files[0]; if (!f) return;
    try { await fn(JSON.parse(await f.text())) } catch(e){ alert('Could not read that file: '+e.message) }
  }});
}
async function importTrip(data){
  if (data.kind!=='trip' || !Array.isArray(data.events) || !data.docs) throw new Error('This is not a trip file.');
  await put('trip', data); trip = data; tab='today'; render();
}
async function restore(data){
  if (data.kind!=='backup') throw new Error('This is not a backup file.');
  if (!confirm('Replace your current notes and changes with this backup?')) return;
  user = data.user; await save(); tab='today'; render();
}
async function exportBackup(){
  const file = new File([JSON.stringify({kind:'backup',user})], 'trip-backup-'+local(new Date()).slice(0,10)+'.json', {type:'application/json'});
  if (navigator.canShare && navigator.canShare({files:[file]})){ try { await navigator.share({files:[file]}) } catch(e){} return }
  const a = el('a',{href:URL.createObjectURL(file),download:file.name}); a.click();
}
function render(){
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.tab===tab));
  if (!trip){
    $('#main').replaceChildren(el('div',{className:'card'}, el('h3',{},'Import your trip file'),
      el('p',{},'Choose the trip file saved on this phone. It stays on this device.'), picker(importTrip)));
    return;
  }
  $('#title').textContent = trip.name;
  $('#clock').textContent = (testNow?'PREVIEW · ':'') + 'Trip time: ' + fmtDay(local(now())) + ', ' + fmtTime(local(now()));
  $('#main').replaceChildren(...views[tab]());
}
document.querySelectorAll('nav button').forEach(b => b.onclick = () => {tab=b.dataset.tab; editing=null; render(); scrollTo(0,0)});
$('#close').onclick = () => $('#viewer').hidden = true;
document.addEventListener('visibilitychange', () => {if (!document.hidden && !editing) { if (tab==='today') render() }});
(async () => {
  trip = await get('trip') || null;
  user = Object.assign(user, await get('user') || {});
  render();
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
})();
