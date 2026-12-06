import { createClient } from '@supabase/supabase-js';
import './style.css';

const env = import.meta.env;
const SUPABASE_URL = env.VITE_SUPABASE_URL;
const SUPABASE_KEY = env.VITE_SUPABASE_ANON_KEY;
const configured = Boolean(SUPABASE_URL && SUPABASE_KEY &&
  !SUPABASE_URL.includes('YOUR-PROJECT') && !SUPABASE_KEY.includes('YOUR_SUPABASE'));
const supabase = configured ? createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
}) : null;

const app = document.querySelector('#app');
let session = null, profile = null, notes = [], tasks = [], view = 'notes', syncChannel = null;
let category = 'All', editingNote = null, busy = false;
const categories = ['Personal','Work','Ideas','Study'];
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date = value => new Date(value).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'});
const dateOnly = value => value ? String(value).slice(0,10) : '';
const dueLabel = value => value ? new Date(`${dateOnly(value)}T12:00:00`).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'}) : 'Set due date';
const toast = message => {
  let el = document.querySelector('.toast');
  if (!el) { el=document.createElement('div'); el.className='toast'; document.body.append(el); }
  el.textContent=message; el.classList.add('show');
  clearTimeout(toast.timer); toast.timer=setTimeout(()=>el.classList.remove('show'),2400);
};
const initials = name => (name || 'Memo User').trim().split(/\s+/).slice(0,2).map(x=>x[0]?.toUpperCase()).join('') || 'M';

function authScreen(mode='login', message='') {
  const signup = mode==='signup';
  app.innerHTML = `<main class="auth-shell"><section class="auth-art"><div class="brand light"><b class="brand-mark">✎</b> memo<span>.</span></div><div class="art-copy"><p class="eyebrow">A LITTLE MORE ORGANIZED</p><h1>Your thoughts.<br>Your plans.<br><em>All in one place.</em></h1><p>Keep your notes and daily tasks together, and pick up where you left off on any device.</p></div><div class="art-foot">Simple space. Clear mind.</div></section>
  <section class="auth-side"><div class="auth-card"><div class="brand"><b class="brand-mark">✎</b> memo<span>.</span></div>
  <p class="eyebrow">${signup?'GET STARTED':'WELCOME BACK'}</p><h2>${signup?'Create your account':'Sign in to Memo'}</h2><p class="muted">${signup?'Create an account to keep your notes synced.':'Your workspace is waiting for you.'}</p>
  ${message?`<div class="notice">${esc(message)}</div>`:''}
  <form id="authForm">
    ${signup?`<label>Display name<input name="name" autocomplete="name" maxlength="60" placeholder="Your name" required></label>`:''}
    <label>Email address<input name="email" type="email" autocomplete="email" placeholder="you@example.com" required></label>
    <label>Password<input name="password" type="password" minlength="8" autocomplete="${signup?'new-password':'current-password'}" placeholder="At least 8 characters" required></label>
    <button class="btn primary full" ${busy?'disabled':''}>${signup?'Create account':'Sign in'}</button>
  </form>
  <p class="switch-auth">${signup?'Already have an account?':'New to Memo?'} <button class="link" id="switchAuth">${signup?'Sign in':'Create an account'}</button></p>
  <p class="tiny muted center">Your data is private to your account. Use a unique password.</p>
  </div></section></main>`;
  document.querySelector('#switchAuth').onclick=()=>authScreen(signup?'login':'signup');
  document.querySelector('#authForm').onsubmit=async e=>{
    e.preventDefault(); const data=Object.fromEntries(new FormData(e.currentTarget));
    const button=e.currentTarget.querySelector('button'); button.disabled=true;button.textContent='Please wait…';
    try{
      if(signup){
        const {data:result,error}=await supabase.auth.signUp({email:data.email,password:data.password,options:{data:{display_name:data.name}}});
        if(error) throw error;
        if(!result.session){authScreen('login','Account created. Check your email to confirm your address, then sign in.');return;}
      }else{
        const {error}=await supabase.auth.signInWithPassword({email:data.email,password:data.password});
        if(error) throw error;
      }
      await getSessionAndRender();
    }catch(err){authScreen(mode,err.message || 'Unable to authenticate. Please try again.');}
  };
}
function shell() {
 app.innerHTML=`<div class="layout"><aside class="sidebar" id="sidebar"><div class="brand"><b class="brand-mark">✎</b> memo<span>.</span></div>
 <div class="side-label">WORKSPACE</div><button class="nav active" data-view="notes">▤ <span>All notes</span><b id="notesCount">0</b></button><button class="nav" data-view="tasks">☑ <span>Checklist</span><b id="tasksCount">0</b></button>
 <div class="side-label category-label">CATEGORIES</div>${categories.map(c=>`<button class="nav cat-nav" data-category="${c}">◦ <span>${c}</span></button>`).join('')}
 <div class="side-bottom"><div class="side-tip"><b>Your space, your thoughts.</b><small>Your notes are saved securely to your account and synced online.</small></div><button class="nav" id="themeToggle">☾ <span>Dark mode</span></button></div></aside>
 <main class="main"><header class="topbar"><div class="heading-wrap"><button class="icon mobile-menu" id="menu">☰</button><div><p class="eyebrow" id="today"></p><h1 id="pageTitle">All notes</h1></div></div><div class="top-actions"><button class="icon" id="newBtn">＋ <span>New note</span></button><button class="profile-chip" id="profileBtn"><i>${esc(initials(profile?.display_name || profile?.email))}</i><span>${esc(profile?.display_name || profile?.email?.split('@')[0] || 'Account')}</span>⌄</button></div></header>
 <section class="stats"><article><small>Total notes</small><strong id="totalNotes">0</strong></article><article><small>Tasks completed</small><strong id="doneTasks">0</strong></article><article><small>Tasks remaining</small><strong id="leftTasks">0</strong></article></section>
 <div class="toolbar"><div class="search">⌕ <input id="search" placeholder="Search notes and tasks…" aria-label="Search"></div><select id="sort" aria-label="Sort notes"><option value="updated">Recently updated</option><option value="created">Recently created</option><option value="az">Title A–Z</option></select></div><section id="content" aria-live="polite"></section>
 </main></div><div class="scrim" id="scrim"></div><div id="modalRoot"></div><div id="toastRoot"></div>`;
 document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{view=b.dataset.view;category='All';render();closeMenu();});
 document.querySelectorAll('[data-category]').forEach(b=>b.onclick=()=>{view='notes';category=b.dataset.category;render();closeMenu();});
 document.querySelector('#newBtn').onclick=()=>view==='notes'?openNote():document.querySelector('#taskInput')?.focus();
 document.querySelector('#search').oninput=render;document.querySelector('#sort').onchange=render;
 document.querySelector('#profileBtn').onclick=profileMenu;
 document.querySelector('#themeToggle').onclick=toggleTheme;
 document.querySelector('#menu').onclick=()=>{document.querySelector('#sidebar').classList.add('open');document.querySelector('#scrim').classList.add('show')};
 document.querySelector('#scrim').onclick=closeMenu;
 document.querySelector('#today').textContent=new Date().toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'}).toUpperCase();
 render();
}
function closeMenu(){document.querySelector('#sidebar')?.classList.remove('open');document.querySelector('#scrim')?.classList.remove('show')}
function toggleTheme(){const dark=document.documentElement.classList.toggle('dark');localStorage.setItem('memo-theme',dark?'dark':'light');}
function profileMenu(){
 document.querySelector('#modalRoot').innerHTML=`<div class="modal-backdrop" id="profileBackdrop"><section class="modal"><div class="modal-head"><div><p class="eyebrow">YOUR ACCOUNT</p><h2>Profile & settings</h2></div><button class="icon" id="closeProfile">×</button></div><form id="profileForm"><label>Display name<input name="display_name" maxlength="60" value="${esc(profile?.display_name||'')}" placeholder="Your name"></label><label>Email address<input value="${esc(session.user.email)}" disabled></label><button class="btn primary full">Save profile</button></form><hr><button class="btn danger full" id="signOut">Sign out</button><p class="tiny muted">Signed in as ${esc(session.user.email)}</p></section></div>`;
 document.querySelector('#closeProfile').onclick=()=>document.querySelector('#modalRoot').innerHTML='';
 document.querySelector('#profileBackdrop').onclick=e=>{if(e.target.id==='profileBackdrop')document.querySelector('#modalRoot').innerHTML=''};
 document.querySelector('#profileForm').onsubmit=async e=>{e.preventDefault();const name=new FormData(e.currentTarget).get('display_name').trim();const {error}=await supabase.from('profiles').upsert({id:session.user.id,display_name:name,updated_at:new Date().toISOString()});if(error){toast(error.message);return;}profile={...profile,display_name:name};document.querySelector('#modalRoot').innerHTML='';shell();toast('Profile updated');};
 document.querySelector('#signOut').onclick=async()=>{if(syncChannel){await supabase.removeChannel(syncChannel);syncChannel=null;}await supabase.auth.signOut();session=null;profile=null;notes=[];tasks=[];authScreen('login','You have signed out.');};
}
async function loadData(){
 const [p,n,t]=await Promise.all([
   supabase.from('profiles').select('id,display_name').eq('id',session.user.id).maybeSingle(),
   supabase.from('notes').select('*').order('updated_at',{ascending:false}),
   supabase.from('tasks').select('*').order('created_at',{ascending:false})
 ]);
 if(p.error||n.error||t.error) throw (p.error||n.error||t.error);
 profile=p.data || {id:session.user.id,display_name:session.user.user_metadata?.display_name||''};
 notes=n.data||[];tasks=t.data||[];
 if (syncChannel) await supabase.removeChannel(syncChannel);
 syncChannel = supabase.channel(`memo-sync-${session.user.id}`)
   .on('postgres_changes',{event:'*',schema:'public',table:'notes'},()=>refreshRemoteData())
   .on('postgres_changes',{event:'*',schema:'public',table:'tasks'},()=>refreshRemoteData())
   .subscribe();
}
let refreshTimer;
async function refreshRemoteData(){
 clearTimeout(refreshTimer);
 refreshTimer=setTimeout(async()=>{if(!session)return;try{
  const [n,t]=await Promise.all([supabase.from('notes').select('*').order('updated_at',{ascending:false}),supabase.from('tasks').select('*').order('created_at',{ascending:false})]);
  if(!n.error&&!t.error){notes=n.data||[];tasks=t.data||[];if(document.querySelector('.layout'))render();}
 }catch(e){console.warn('Cloud refresh failed',e);}},250);
}
async function getSessionAndRender(){
 const {data,error}=await supabase.auth.getSession();if(error)throw error;
 session=data.session;
 if(!session){authScreen('login');return;}
 try{await loadData();shell();}catch(err){app.innerHTML=`<main class="error-page"><h1>We couldn't load your workspace</h1><p>${esc(err.message)}</p><button class="btn primary" id="retry">Try again</button><button class="btn ghost" id="logoutErr">Sign out</button></main>`;document.querySelector('#retry').onclick=getSessionAndRender;document.querySelector('#logoutErr').onclick=async()=>{await supabase.auth.signOut();authScreen('login')};}
}
function render(){
 const q=document.querySelector('#search')?.value.trim().toLowerCase()||'';
 document.querySelector('#notesCount').textContent=notes.length;
 document.querySelector('#tasksCount').textContent=tasks.filter(t=>!t.is_done).length;
 document.querySelector('#totalNotes').textContent=notes.length;
 document.querySelector('#doneTasks').textContent=tasks.filter(t=>t.is_done).length;
 document.querySelector('#leftTasks').textContent=tasks.filter(t=>!t.is_done).length;
 document.querySelector('#pageTitle').textContent=view==='tasks'?'Checklist':category==='All'?'All notes':category;
 document.querySelector('#newBtn').innerHTML=view==='tasks'?'＋ <span>Add task</span>':'＋ <span>New note</span>';
 document.querySelector('#sort').hidden=view==='tasks';
 document.querySelectorAll('.nav').forEach(b=>b.classList.toggle('active',b.dataset.view===view || b.dataset.category===category));
 if(view==='notes'){
  let list=notes.filter(n=>(category==='All'||n.category===category)&&(!q||(n.title+' '+n.body+' '+n.category).toLowerCase().includes(q)));
  const sort=document.querySelector('#sort').value;
  list.sort((a,b)=>sort==='az'?a.title.localeCompare(b.title):sort==='created'?new Date(b.created_at)-new Date(a.created_at):new Date(b.updated_at)-new Date(a.updated_at));
  document.querySelector('#content').innerHTML=`<div class="cards">${list.length?list.map(n=>`<article class="note-card" data-open="${esc(n.id)}"><span class="tag">${esc(n.category)}</span><h3>${esc(n.title)}</h3><p>${esc(n.body||'No additional text')}</p><footer><small>Edited ${date(n.updated_at)}</small><span><button class="mini" data-edit="${esc(n.id)}" aria-label="Edit note">✎</button><button class="mini" data-delete="${esc(n.id)}" aria-label="Delete note">×</button></span></footer></article>`).join(''):`<div class="empty"><div class="empty-icon">✎</div><h3>${q?'No matching notes':'Start with your first note'}</h3><p>${q?'Try another search.':'Save an idea, reminder, or something you want to remember.'}</p>${!q?'<button class="btn primary" id="emptyNote">＋ Create your first note</button>':''}</div>`}</div>`;
  document.querySelector('#emptyNote')?.addEventListener('click',()=>openNote());
  document.querySelectorAll('[data-open]').forEach(el=>el.onclick=e=>{if(!e.target.closest('button'))openNote(el.dataset.open)});
  document.querySelectorAll('[data-edit]').forEach(el=>el.onclick=()=>openNote(el.dataset.edit));
  document.querySelectorAll('[data-delete]').forEach(el=>el.onclick=()=>deleteNote(el.dataset.delete));
 }else{
  const list=tasks.filter(t=>!q||t.title.toLowerCase().includes(q));
  const done=tasks.filter(t=>t.is_done).length, pct=tasks.length?Math.round(done/tasks.length*100):0;
  document.querySelector('#content').innerHTML=`<section class="task-panel"><div class="progress-label"><span>YOUR PROGRESS</span><b>${pct}% completed</b></div><div class="progress"><i style="width:${pct}%"></i></div><form id="taskForm" class="task-add"><input name="title" id="taskInput" maxlength="180" placeholder="What do you need to do?" required><label class="task-date-add">Due date <input name="due_date" type="date" aria-label="Task due date"></label><button class="btn primary">Add task</button></form><div class="task-list">${list.length?list.map(t=>`<div class="task ${t.is_done?'done':''}"><input type="checkbox" data-check="${esc(t.id)}" ${t.is_done?'checked':''} aria-label="Mark task complete"><span>${esc(t.title)}</span><label class="task-due"><small>Due date</small><strong class="task-due-value">${esc(t.due_date?dueLabel(t.due_date):'No due date')}</strong><input type="date" data-task-date="${esc(t.id)}" value="${esc(dateOnly(t.due_date))}" aria-label="Edit due date for ${esc(t.title)}"></label><button class="mini" data-task-edit="${esc(t.id)}" aria-label="Edit task" title="Edit task">✎</button><button class="mini" data-task-delete="${esc(t.id)}" aria-label="Delete task" title="Delete task">×</button></div>`).join(''):'<div class="empty"><h3>Your checklist is ready</h3><p>Add a task above, then check it off when complete.</p></div>'}</div></section>`;
  document.querySelector('#taskForm').onsubmit=async e=>{e.preventDefault();const form=new FormData(e.currentTarget);const title=form.get('title').trim();const due_date=form.get('due_date')||null;if(!title)return;await mutate(async()=>{const {data,error}=await supabase.from('tasks').insert({user_id:session.user.id,title,due_date}).select().single();if(error)throw error;tasks.unshift(data);},'Task added');};
  document.querySelectorAll('[data-check]').forEach(el=>el.onchange=async()=>{const task=tasks.find(t=>t.id===el.dataset.check);if(!task)return;const previous=task.is_done;task.is_done=el.checked;render();await mutate(async()=>{const {error}=await supabase.from('tasks').update({is_done:el.checked,updated_at:new Date().toISOString()}).eq('id',task.id);if(error)throw error;},'Checklist updated',()=>{task.is_done=previous;render()});});
  document.querySelectorAll('[data-task-edit]').forEach(el=>el.onclick=()=>editTask(el.dataset.taskEdit));
  document.querySelectorAll('[data-task-delete]').forEach(el=>el.onclick=()=>deleteTask(el.dataset.taskDelete));
  document.querySelectorAll('[data-task-date]').forEach(el=>el.onchange=async()=>{const task=tasks.find(t=>t.id===el.dataset.taskDate);if(!task)return;const previous=task.due_date;const next=el.value||null;task.due_date=next;await mutate(async()=>{const {error}=await supabase.from('tasks').update({due_date:next,updated_at:new Date().toISOString()}).eq('id',task.id);if(error)throw error;},'Due date updated',()=>{task.due_date=previous;});});
 }
}
async function mutate(action,success,rollback=()=>{}){
 try{await action();render();toast(success);}catch(err){rollback();render();toast(err.message||'Something went wrong.');}
}
function openNote(id=null){
 editingNote=id?notes.find(n=>n.id===id):null;
 const n=editingNote||{title:'',body:'',category:category==='All'?'Personal':category};
 document.querySelector('#modalRoot').innerHTML=`<div class="modal-backdrop" id="noteBackdrop"><section class="modal"><div class="modal-head"><div><p class="eyebrow">${editingNote?'YOUR NOTE':'NEW NOTE'}</p><h2>${editingNote?'Edit note':'Create a note'}</h2></div><button class="icon" id="closeNote">×</button></div><form id="noteForm"><label>Title<input name="title" maxlength="100" value="${esc(n.title)}" placeholder="Give your note a title…" required></label><label>Category<select name="category">${categories.map(c=>`<option ${n.category===c?'selected':''}>${c}</option>`).join('')}</select></label><label>Note<textarea name="body" maxlength="20000" rows="8" placeholder="Start writing…">${esc(n.body)}</textarea></label><div class="modal-actions">${editingNote?'<button type="button" class="btn danger" id="deleteFromEditor">Delete note</button>':'<span></span>'}<button class="btn primary">Save note</button></div></form></section></div>`;
 document.querySelector('#closeNote').onclick=()=>document.querySelector('#modalRoot').innerHTML='';
 document.querySelector('#noteBackdrop').onclick=e=>{if(e.target.id==='noteBackdrop')document.querySelector('#modalRoot').innerHTML=''};
 document.querySelector('#noteForm').onsubmit=async e=>{e.preventDefault();const d=Object.fromEntries(new FormData(e.currentTarget));const payload={title:d.title.trim(),body:d.body,category:d.category,updated_at:new Date().toISOString()};
  if(!payload.title)return;
  await mutate(async()=>{if(editingNote){const {data,error}=await supabase.from('notes').update(payload).eq('id',editingNote.id).select().single();if(error)throw error;notes=notes.map(x=>x.id===data.id?data:x);}else{const {data,error}=await supabase.from('notes').insert({...payload,user_id:session.user.id}).select().single();if(error)throw error;notes.unshift(data);}document.querySelector('#modalRoot').innerHTML='';},editingNote?'Note updated':'Note saved');
 };
 document.querySelector('#deleteFromEditor')?.addEventListener('click',()=>deleteNote(editingNote.id));
}
async function deleteNote(id){if(!confirm('Delete this note? This cannot be undone.'))return;await mutate(async()=>{const {error}=await supabase.from('notes').delete().eq('id',id);if(error)throw error;notes=notes.filter(n=>n.id!==id);document.querySelector('#modalRoot').innerHTML='';},'Note deleted');}
async function editTask(id){
 const task=tasks.find(t=>t.id===id);
 if(!task)return;
 const next=prompt('Edit task name:',task.title);
 if(next===null)return;
 const title=next.trim();
 if(!title){toast('Task name cannot be empty.');return;}
 if(title===task.title)return;
 const previous=task.title;
 task.title=title;
 await mutate(async()=>{
  const {error}=await supabase.from('tasks').update({title,updated_at:new Date().toISOString()}).eq('id',id);
  if(error)throw error;
 },'Task updated',()=>{task.title=previous;});
}
async function deleteTask(id){if(!confirm('Delete this task?'))return;await mutate(async()=>{const {error}=await supabase.from('tasks').delete().eq('id',id);if(error)throw error;tasks=tasks.filter(t=>t.id!==id);},'Task deleted');}

const savedTheme=localStorage.getItem('memo-theme');if(savedTheme==='dark')document.documentElement.classList.add('dark');
if(!configured){
 app.innerHTML=`<main class="setup"><div class="brand"><b class="brand-mark">✎</b> memo<span>.</span></div><h1>One quick setup step</h1><p>Connect your Supabase project to enable secure accounts and cloud-synced notes.</p><ol><li>Create a Supabase project.</li><li>Copy <code>.env.example</code> to <code>.env.local</code>.</li><li>Fill in your Project URL and publishable/anon key.</li><li>Run the SQL migration in <code>supabase/migrations/001_init.sql</code>.</li><li>Run <code>npm install</code> and <code>npm run dev</code>.</li></ol><p class="muted">The browser app never needs your Supabase service-role key. Never put that secret in frontend environment variables.</p></main>`;
}else{
 supabase.auth.onAuthStateChange((_event,newSession)=>{session=newSession; if(newSession) setTimeout(()=>{if(!document.querySelector('.layout'))getSessionAndRender()},0);else if(document.querySelector('.layout'))authScreen('login');});
 getSessionAndRender();
}

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}
