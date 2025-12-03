/* AGM Complaint Hub — advanced static JS (with modal animation and new-card highlight)
   Save as script.js
*/

/* ---------- Utilities ---------- */
const $ = s => document.querySelector(s);
const $$ = s => Array.from(document.querySelectorAll(s));
const STORAGE_KEY = 'agm_complaints_v3';
const LOG_KEY = 'agm_complaints_v3_logs';
const ADMIN_PW = 'agmadmin'; // demo-only

function uid(pref='C'){ return `${pref}-${Math.random().toString(36).slice(2,9)}`; }
function nowISO(){ return new Date().toISOString(); }
function safe(s){ return (s||'').toString().replace(/</g,'&lt;').replace(/>/g,'&gt;'); }
function toast(msg, t=2200){ const el = $('#toast'); el.textContent = msg; el.style.display='block'; setTimeout(()=> el.style.display='none', t); }

/* ---------- Storage ---------- */
let App = { data: [] };
function readStorage(){ try{ return JSON.parse(localStorage.getItem(STORAGE_KEY)) || []; }catch(e){ return []; } }
function writeStorage(){ localStorage.setItem(STORAGE_KEY, JSON.stringify(App.data)); }
function readLogs(){ try{ return JSON.parse(localStorage.getItem(LOG_KEY)) || []; }catch(e){ return []; } }
function writeLog(action, payload){ const logs = readLogs(); logs.unshift({ id: uid('L'), ts: nowISO(), action, payload }); localStorage.setItem(LOG_KEY, JSON.stringify(logs)); }

/* ---------- Seed demo ---------- */
function seedIfEmpty(){
  const d = readStorage();
  if(d.length){ App.data = d; return; }
  App.data = [
    { id: trackIdFrom('seed1'), title:'Library seating shortage', category:'Library', priority:'High', status:'Open', description:'Not enough seats during exams.', attachmentName:'', createdAt: nowISO(), aiSummary:'Not enough seats during exams', aiTags:['library','seating'], audit:[{ts:nowISO(), who:'system', text:'Created'}] },
    { id: trackIdFrom('seed2'), title:'AC not working in lab', category:'Facility', priority:'Medium', status:'Under Review', description:'AC not cooling in lab A1 after 2pm.', attachmentName:'', createdAt: nowISO(), aiSummary:'AC not cooling in lab A1', aiTags:['ac','lab'], audit:[{ts:nowISO(), who:'system', text:'Created'}] }
  ];
  writeStorage();
  writeLog('seed','demo items');
}

/* ---------- Small client-side "AI" helpers ---------- */
function trackIdFrom(seed){
  const h = Math.abs([...seed].reduce((s,c)=> s + c.charCodeAt(0), 0)).toString(36).slice(0,6);
  return `AGM-C-${h}-${Math.random().toString(36).slice(2,4)}`;
}
function simpleSummary(text){
  if(!text) return '';
  const sents = text.match(/[^.!?]+[.!?]?/g) || [text];
  return sents.slice(0,2).join(' ').slice(0,220);
}
function suggestTags(text){
  if(!text) return [];
  const cleaned = text.toLowerCase().replace(/[^\w\s]/g,'');
  const words = cleaned.split(/\s+/).filter(w=> w.length>3);
  const freq = {};
  words.forEach(w=> freq[w] = (freq[w]||0)+1);
  return Object.entries(freq).sort((a,b)=>b[1]-a[1]).slice(0,5).map(x=>x[0]);
}
function suggestCategoryPriority(title, description){
  const txt = (title + ' ' + description).toLowerCase();
  const mapping = [
    { cat:'Library', keys:['library','book','seat','reading','stack'] },
    { cat:'Exam', keys:['exam','timetable','result','paper','assessment','date'] },
    { cat:'Facility', keys:['toilet','washroom','ac','air','light','fan','lab','facility','clean','electric'] },
  ];
  for(const m of mapping){
    if(m.keys.some(k=> txt.includes(k))) {
      const pr = (txt.includes('urgent') || txt.includes('immediately') || txt.includes('soon')) ? 'High' : 'Medium';
      return { category: m.cat, priority: pr };
    }
  }
  if(/urgent|emergency|safety|danger|fire|accident/.test(txt)) return { category:'Other', priority:'High' };
  return { category:'Other', priority:'Low' };
}

/* ---------- Render ---------- */
function renderCards(filter = {}){
  const container = $('#cardsContainer');
  const q = (filter.q !== undefined) ? filter.q : ($('#searchInput').value || '').trim().toLowerCase();
  let list = App.data.slice();
  if(filter.category) list = list.filter(c=>c.category === filter.category);
  if(filter.status) list = list.filter(c=>c.status === filter.status);
  if(q) list = list.filter(c => (c.title + ' ' + c.description + ' ' + (c.aiTags||[]).join(' ')).toLowerCase().includes(q));
  const sort = $('#sortSelect').value;
  if(sort === 'priority') list.sort((a,b)=> priorityVal(b.priority) - priorityVal(a.priority));
  else if(sort === 'old') list.sort((a,b)=> new Date(a.createdAt) - new Date(b.createdAt));
  else list.sort((a,b)=> new Date(b.createdAt) - new Date(a.createdAt));

  container.innerHTML = '';
  if(!list.length){ $('#emptyState').hidden = false; return; } else { $('#emptyState').hidden = true; }

  for(const it of list){
    const card = document.createElement('article'); card.className = 'card-item';
    const badgeClass = it.status === 'Resolved' ? 'badge resolved' : it.status === 'Under Review' ? 'badge review' : 'badge open';
    card.innerHTML = `
      <div class="card-title">${safe(it.title)}</div>
      <div class="card-meta">${safe(it.category)} • ${safe(it.priority)} • ${new Date(it.createdAt).toLocaleDateString()}</div>
      <div class="card-desc">${safe(truncate(it.description, 220))}</div>
      <div class="card-footer">
        <div class="small">ID: <code>${it.id}</code></div>
        <div>
          <span class="${badgeClass}">${it.status}</span>
          <button class="btn ghost view" data-id="${it.id}">View</button>
        </div>
      </div>
    `;
    container.appendChild(card);
  }

  $$('.view').forEach(b => b.onclick = e => openDetail(e.currentTarget.dataset.id));
  updateStats();
  drawStatusChart();
}

function truncate(s,n){ return s.length>n ? s.slice(0,n)+'…' : s; }
function priorityVal(p){ return p==='High'?3:p==='Medium'?2:1; }

/* ---------- Stats & Chart ---------- */
function updateStats(){
  const total = App.data.length;
  const open = App.data.filter(x=>x.status==='Open').length;
  const review = App.data.filter(x=>x.status==='Under Review').length;
  const resolved = App.data.filter(x=>x.status==='Resolved').length;
  $('#statTotal').textContent = total;
  $('#statOpen').textContent = open;
  $('#statReview').textContent = review;
  $('#statResolved').textContent = resolved;
}

function drawStatusChart(){
  const canvas = $('#statusChart');
  if(!canvas) return;
  const ctx = canvas.getContext('2d');
  const total = App.data.length || 1;
  const open = App.data.filter(x=>x.status==='Open').length;
  const review = App.data.filter(x=>x.status==='Under Review').length;
  const resolved = App.data.filter(x=>x.status==='Resolved').length;
  const values = [open, review, resolved];
  const colors = ['#ffb86b','#ffd36c','#7bd389'];
  const sum = values.reduce((s,v)=>s+v,0) || 1;

  ctx.clearRect(0,0,canvas.width,canvas.height);
  const cx = canvas.width/2, cy = canvas.height/2, r = Math.min(cx,cy)-6;
  let start = -Math.PI/2;
  values.forEach((v,i) => {
    const angle = (v / sum) * Math.PI * 2;
    ctx.beginPath(); ctx.moveTo(cx,cy);
    ctx.arc(cx,cy,r,start,start+angle);
    ctx.closePath(); ctx.fillStyle = colors[i]; ctx.fill();
    start += angle;
  });
  ctx.beginPath(); ctx.fillStyle = 'rgba(2,6,12,0.8)'; ctx.arc(cx,cy,r*0.6,0,Math.PI*2); ctx.fill();
  ctx.fillStyle = '#e9f6ff'; ctx.font = '12px system-ui'; ctx.textAlign='center'; ctx.fillText(App.data.length, cx, cy+4);
}

/* ---------- Modal & details ---------- */
const modal = $('#modal');
const form = $('#modalForm');
const viewArea = $('#viewArea');

function showModal(mode='new', item=null){
  modal.setAttribute('aria-hidden','false');
  document.body.classList.add('modal-open');

  if(mode === 'new'){
    $('#modalTitle').textContent = 'New complaint';
    $('#modalSub').textContent = 'You will receive a tracking ID after submission.';
    form.hidden = false; viewArea.hidden = true;
    form.reset(); $('#attachmentPreview').hidden = true;
    updateAiHints();
    setTimeout(()=> {
      const first = $('#newTitle') || modal.querySelector('input,textarea,select');
      if(first){ first.focus(); first.select && first.select(); }
    }, 140);
  } else {
    form.hidden = true; viewArea.hidden = false;
    $('#modalTitle').textContent = 'Complaint details';
    $('#modalSub').textContent = 'View, comment and update status';
    viewArea.innerHTML = renderViewHtml(item);
    $('#saveDetail') && ($('#saveDetail').onclick = ()=>{
      const st = $('#detailStatus').value;
      const assignee = $('#detailAssign').value;
      item.status = st; item.assignedTo = assignee; writeStorage(); renderCards(); writeLog('update_status', {id:item.id, status:st}); toast('Saved'); closeModal();
    });
    $('#addComment') && ($('#addComment').onclick = ()=>{
      const txt = $('#commentText').value.trim();
      if(!txt) return;
      item.audit = item.audit || [];
      item.audit.unshift({ ts: nowISO(), who: 'admin', text: txt });
      writeStorage(); renderCards(); writeLog('comment', {id:item.id, text:txt}); $('#commentText').value=''; toast('Comment added'); showModal('view', item);
    });
    $('#deleteBtn') && ($('#deleteBtn').onclick = ()=>{
      if(!confirm('Permanently delete this complaint?')) return;
      App.data = App.data.filter(x=>x.id !== item.id); writeStorage(); writeLog('delete', {id:item.id}); closeModal(); renderCards(); toast('Deleted');
    });
  }

  setTimeout(()=> {
    document.addEventListener('keydown', onKey);
    modal.querySelectorAll('[data-close="true"]').forEach(n=> n.addEventListener('click', closeModal));
    $('#modalClose').addEventListener('click', closeModal);
  }, 1);
}

function renderViewHtml(item){
  const auditHtml = (item.audit || []).map(a=> `<div class="small muted">${new Date(a.ts).toLocaleString()} — ${safe(a.who)}: ${safe(a.text)}</div>`).join('');
  return `
    <h3>${safe(item.title)}</h3>
    <div class="small muted">${safe(item.category)} • ${safe(item.priority)} • ${new Date(item.createdAt).toLocaleString()}</div>
    <p style="margin-top:10px">${safe(item.description)}</p>
    ${item.attachmentName ? (isImageName(item.attachmentName) ? `<div style="margin-top:8px"><img src="${item.attachmentData||''}" alt="${safe(item.attachmentName)}" style="max-width:220px;border-radius:8px;border:1px solid rgba(255,255,255,0.03)"></div>` : `<div class="small muted">Attachment: ${safe(item.attachmentName)}</div>`) : ''}
    <div style="margin-top:12px">
      <label>Status
        <select id="detailStatus">
          <option${item.status==='Open'?' selected':''}>Open</option>
          <option${item.status==='Under Review'?' selected':''}>Under Review</option>
          <option${item.status==='Resolved'?' selected':''}>Resolved</option>
          <option${item.status==='Closed'?' selected':''}>Closed</option>
        </select>
      </label>
      <label>Assign to <input id="detailAssign" placeholder="Department or person" value="${safe(item.assignedTo||'')}" /></label>
      <div style="margin-top:8px;text-align:right">
        <button id="saveDetail" class="btn primary">Save</button>
        <button id="deleteBtn" class="btn ghost" style="margin-left:8px">Delete</button>
      </div>
    </div>
    <div style="margin-top:12px">
      <h4>Audit</h4>
      <div id="auditArea">${auditHtml || '<div class="small muted">No events yet</div>'}</div>
      <textarea id="commentText" rows="3" placeholder="Add an admin comment..." style="width:100%;margin-top:8px;padding:8px;border-radius:8px;border:1px solid rgba(255,255,255,0.03);background:transparent;color:inherit"></textarea>
      <div style="text-align:right;margin-top:8px"><button id="addComment" class="btn primary">Add Comment</button></div>
    </div>
  `;
}

function closeModal(){ modal.setAttribute('aria-hidden','true'); document.body.classList.remove('modal-open'); document.removeEventListener('keydown', onKey); }
function onKey(e){ if(e.key === 'Escape') closeModal(); }

/* ---------- Attachment handling ---------- */
function isImageName(name){ return /\.(jpe?g|png|gif|webp|bmp)$/i.test(name); }
$('#newAttachment').addEventListener('change', (e)=>{
  const f = e.target.files[0];
  if(!f){ $('#attachmentPreview').hidden = true; return; }
  $('#attachmentPreview').hidden = false;
  if(isImageName(f.name)){
    const reader = new FileReader();
    reader.onload = ()=> { $('#attachmentPreview').innerHTML = `<img src="${reader.result}" style="max-width:160px;border-radius:8px;border:1px solid rgba(255,255,255,0.03)"><div class="small muted">${safe(f.name)}</div>`; $('#attachmentPreview').dataset.img = reader.result; };
    reader.readAsDataURL(f);
  } else {
    $('#attachmentPreview').innerHTML = `<div class="small muted">File: ${safe(f.name)}</div>`; $('#attachmentPreview').dataset.img = '';
  }
});

/* ---------- Create complaint (form) ---------- */
form.addEventListener('submit', function(e){
  e.preventDefault();
  const title = $('#newTitle').value.trim();
  const category = $('#newCategory').value;
  const priority = $('#newPriority').value;
  const description = $('#newDescription').value.trim();
  if(!title || !description){ toast('Please add title and description'); return; }

  const auto = suggestCategoryPriority(title, description);
  const finalCategory = category || auto.category;
  const finalPriority = priority || auto.priority;
  const attachment = $('#newAttachment').files[0];
  const attachmentName = attachment ? attachment.name : '';
  const attachmentData = (attachment && isImageName(attachmentName)) ? $('#attachmentPreview').dataset.img || '' : '';

  const id = trackIdFrom(title + Date.now());
  const item = {
    id, title, category: finalCategory, priority: finalPriority, status:'Open', description,
    attachmentName, attachmentData, createdAt: nowISO(),
    aiSummary: simpleSummary(description), aiTags: suggestTags(title + ' ' + description),
    audit: [{ ts: nowISO(), who:'system', text:'Created' }]
  };
  App.data.unshift(item);
  writeStorage();
  writeLog('create', {id: item.id, title: title});
  renderCards();
  closeModal();

  // notify
  toast('Complaint created — ID ' + item.id, 3500);

  // scroll to and highlight newly created card
  setTimeout(()=> {
    const codeEls = Array.from(document.querySelectorAll('article.card-item code'));
    let foundEl = null;
    for(const el of codeEls){
      if(el.textContent.trim() === item.id){
        foundEl = el.closest('article.card-item');
        break;
      }
    }
    if(foundEl){
      foundEl.scrollIntoView({behavior:'smooth', block:'center'});
      foundEl.classList.add('newly-added');
      setTimeout(()=> foundEl.classList.remove('newly-added'), 1500);
    }
  }, 120);
});

/* ---------- Live AI hints ---------- */
$('#newTitle').addEventListener('input', updateAiHints);
$('#newDescription').addEventListener('input', updateAiHints);
function updateAiHints(){
  const title = $('#newTitle').value.trim();
  const desc = $('#newDescription').value.trim();
  const auto = suggestCategoryPriority(title, desc);
  $('#aiCategory').textContent = auto.category;
  $('#aiPriority').textContent = auto.priority;
  $('#aiSummary').textContent = simpleSummary(title + '. ' + desc) || '—';
  const tags = suggestTags(title + ' ' + desc);
  $('#aiTags').textContent = tags.length ? tags.join(', ') : '—';
}

/* ---------- Track by ID ---------- */
$('#trackBtn').addEventListener('click', ()=>{
  const q = ($('#trackId').value || '').trim();
  const el = $('#trackResult');
  if(!q){ toast('Enter a tracking ID'); return; }
  const it = App.data.find(x=> x.id === q);
  if(!it){ el.hidden = false; el.textContent = 'No complaint found for ' + q; setTimeout(()=> el.hidden = true, 4000); return; }
  el.hidden = false;
  el.innerHTML = `${safe(it.title)} — <span class="small muted">${safe(it.status)}</span><div style="margin-top:8px">${safe(it.description)}</div>`;
  setTimeout(()=> el.hidden = true, 9000);
});

/* ---------- CSV / JSON import & export ---------- */
function toCSV(list){
  const hdr = ['id','title','category','priority','status','description','createdAt','attachmentName','aiSummary','aiTags'];
  const rows = list.map(r => hdr.map(h => `"${((r[h]||'') + '').replace(/"/g,'""')}"`).join(','));
  return hdr.join(',') + '\n' + rows.join('\n');
}
$('#exportCsv').onclick = ()=> {
  const blob = new Blob([toCSV(App.data)], {type:'text/csv'});
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'agm_complaints.csv'; a.click(); a.remove();
};
$('#exportJSON').onclick = ()=> {
  const blob = new Blob([JSON.stringify(App.data, null, 2)], {type:'application/json'});
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'agm_complaints.json'; a.click(); a.remove();
};
$('#importCsvBtn').onclick = ()=> $('#csvInput').click();
$('#csvInput').onchange = (e)=>{
  const f = e.target.files[0]; if(!f) return;
  const r = new FileReader(); r.onload = ()=>{
    try {
      const txt = r.result; const lines = txt.split(/\r?\n/).filter(Boolean);
      const hdr = lines.shift().split(',').map(h=>h.replace(/(^"|"$)/g,'').trim());
      const items = lines.map(l=>{
        const parts = l.match(/("([^"]|"")*"|[^,]*)(?:,|$)/g).map(p=>p.replace(/(^,|,$)/g,''));
        const obj = {}; for(let i=0;i<hdr.length;i++){ const k = hdr[i]; let v = (parts[i]||'').trim(); v = v.replace(/^"|"$/g,'').replace(/""/g,'"'); obj[k]=v; }
        if(!obj.id) obj.id = trackIdFrom(Math.random().toString(36));
        if(!obj.createdAt) obj.createdAt = nowISO();
        if(obj.aiTags && typeof obj.aiTags === 'string') obj.aiTags = obj.aiTags.split(';').map(x=>x.trim());
        return obj;
      });
      const map = new Map(App.data.map(x=>[x.id,x]));
      for(const it of items) map.set(it.id, it);
      App.data = Array.from(map.values()).sort((a,b)=> new Date(b.createdAt)-new Date(a.createdAt));
      writeStorage(); renderCards(); toast('CSV imported');
    } catch(err){ toast('Import failed'); }
  };
  r.readAsText(f); e.target.value='';
};

/* ---------- Admin demo ---------- */
let adminMode = false;
$('#adminUnlock').onclick = ()=>{
  const p = $('#adminPass').value;
  if(p === ADMIN_PW){
    adminMode = true; $('#adminPass').value=''; $('#adminUnlock').style.display='none'; $('#adminLock').style.display='inline-block';
    toast('Admin unlocked (demo)'); renderAdminUI();
  } else toast('Incorrect admin password (demo)');
};
$('#adminLock').onclick = ()=>{
  adminMode = false; $('#adminUnlock').style.display='inline-block'; $('#adminLock').style.display='none';
  renderCards(); toast('Admin locked');
};
function renderAdminUI(){ $$('.view').forEach(b => b.onclick = e => openDetailAdmin(e.currentTarget.dataset.id)); }
function openDetailAdmin(id){ const it = App.data.find(x=>x.id===id); if(!it) return; showModal('view', it); }

/* ---------- Clear all ---------- */
$('#clearAll').onclick = ()=>{
  if(!confirm('Clear all complaints from this browser? This cannot be undone.')) return;
  App.data = []; writeStorage(); writeLog('clear_all', {}); renderCards(); toast('Cleared');
};

/* ---------- Misc controls ---------- */
$('#addBtn').onclick = ()=> {
  // quick pulse feedback
  $('#addBtn').animate([{ transform: 'scale(1)' }, { transform: 'scale(1.04)' }, { transform: 'scale(1)' }], { duration: 260, easing: 'ease-out' });
  showModal('new');
};
$('#modalClose').onclick = closeModal;
modal.addEventListener('click', (e)=> { if(e.target.dataset.close === "true") closeModal(); });
$('#searchInput').addEventListener('input', ()=> renderCards());
$('#sortSelect').addEventListener('change', ()=> renderCards());
$('#categoryFilter').addEventListener('change', ()=> renderCards({ category: $('#categoryFilter').value || undefined }));
$('#statusFilter').addEventListener('change', ()=> renderCards({ status: $('#statusFilter').value || undefined }));

/* ---------- Init ---------- */
function init(){
  seedIfEmpty();
  App.data = readStorage();
  renderCards();
  updateStats();
  drawStatusChart();
  document.addEventListener('keydown', (e)=> { if((e.ctrlKey||e.metaKey) && e.key.toLowerCase()==='n'){ showModal('new'); } });
}
window.addEventListener('DOMContentLoaded', init);
