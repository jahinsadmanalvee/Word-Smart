import React, {useEffect,useMemo,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {createClient} from '@supabase/supabase-js';
import {createWorker} from 'tesseract.js';
import {Home,BookOpen,Plus,Bookmark,BarChart3,Volume2,Shuffle,ChevronLeft,ChevronRight,Check,RotateCcw,LogOut,Upload,Trash2,ArrowLeft,Star} from 'lucide-react';
import './style.css';

const url=import.meta.env.VITE_SUPABASE_URL, key=import.meta.env.VITE_SUPABASE_ANON_KEY;
const supabase=url&&key?createClient(url,key):null;
const sample=[
 {id:'demo1',word:'Abandon',book:'Word Smart 1',section:'Section 1',meaning:'To leave behind; to give up completely.',example:'They had to abandon the old plan.'},
 {id:'demo2',word:'Abase',book:'Word Smart 1',section:'Section 1',meaning:'To lower in rank, prestige, or esteem.',example:'He refused to abase himself.'},
 {id:'demo3',word:'Abash',book:'Word Smart 1',section:'Section 1',meaning:'To make someone feel embarrassed.',example:'The question did not abash her.'},
 {id:'demo4',word:'Abate',book:'Word Smart 1',section:'Section 1',meaning:'To become less intense or widespread.',example:'The storm began to abate.'},
 {id:'demo5',word:'Abbreviate',book:'Word Smart 1',section:'Section 1',meaning:'To shorten a word or phrase.',example:'January is often abbreviated to Jan.'}
];
function pickWord(text){
 const cleaned=(text||'').replace(/[\r\n]+/g,' ').replace(/[^A-Za-z'\-\s]/g,' ');
 const tokens=cleaned.split(/\s+/).map(x=>x.trim()).filter(x=>/^[A-Za-z][A-Za-z'-]{1,30}$/.test(x));
 const ignored=new Set(['english','word','smart','meaning','example','synonym','antonym','noun','verb','adjective','adverb','pronunciation']);
 return tokens.find(x=>!ignored.has(x.toLowerCase()))||tokens[0]||'';
}
function App(){
 const [session,setSession]=useState(null),[profile,setProfile]=useState(null),[page,setPage]=useState('home'),[book,setBook]=useState('Word Smart 1'),[section,setSection]=useState('Section 1');
 const [cards,setCards]=useState([]),[progress,setProgress]=useState({}),[bookmarks,setBookmarks]=useState([]),[again,setAgain]=useState([]),[custom,setCustom]=useState([]),[index,setIndex]=useState(0),[deck,setDeck]=useState([]),[flipped,setFlipped]=useState(false),[shuffle,setShuffle]=useState(false);
 const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 const [ocrItems,setOcrItems]=useState([]),[targetBook,setTargetBook]=useState('Word Smart 1'),[targetSection,setTargetSection]=useState('Section 1'),[ocrStatus,setOcrStatus]=useState('');
 const isAdmin=profile?.role==='admin';
 useEffect(()=>{if(!supabase)return;supabase.auth.getSession().then(({data})=>setSession(data.session));const {data:{subscription}}=supabase.auth.onAuthStateChange((_e,s)=>setSession(s));return()=>subscription.unsubscribe();},[]);
 useEffect(()=>{if(!session||!supabase)return;(async()=>{const {data:p}=await supabase.from('profiles').select('role').eq('id',session.user.id).maybeSingle();setProfile(p||{role:'user'});await loadData();})();},[session]);
 async function loadData(){
  const {data:c}=await supabase.from('flashcards').select('*').order('created_at');setCards(c||[]);
  const {data:p}=await supabase.from('user_progress').select('*').eq('user_id',session.user.id);let pp={};(p||[]).forEach(x=>pp[x.card_id]=x.status);setProgress(pp);setAgain((p||[]).filter(x=>x.status==='again').map(x=>x.card_id));
  const {data:b}=await supabase.from('bookmarks').select('card_id').eq('user_id',session.user.id);setBookmarks((b||[]).map(x=>x.card_id));
  const {data:cs}=await supabase.from('custom_sections').select('id,name,custom_section_cards(card_id)');setCustom(cs||[]);
 }
 const allCards=cards.length?cards:sample,mastered=Object.values(progress).filter(x=>x==='mastered').length,againCount=again.length,unseen=Math.max(0,allCards.length-mastered-againCount),pct=allCards.length?Math.round(mastered/allCards.length*100):0,current=deck[index]||allCards[0];
 function startStudy(b=book,s=section,mode='normal'){setBook(b);setSection(s);let d=allCards.filter(c=>c.book===b&&c.section===s);if(mode==='again')d=allCards.filter(c=>again.includes(c.id));if(mode==='custom')d=allCards.filter(c=>custom.find(x=>x.id===s)?.custom_section_cards?.some(y=>y.card_id===c.id));if(mode==='shuffle'||shuffle){d=[...d].sort(()=>Math.random()-.5);setShuffle(true);}else setShuffle(false);setDeck(d);setIndex(0);setFlipped(false);setPage('study');}
 function next(){setIndex(i=>Math.min(i+1,deck.length-1));setFlipped(false);}function prev(){setIndex(i=>Math.max(0,i-1));setFlipped(false);}
 function speak(){
  const word=String(current?.word||'').trim();
  if(!word)return;
  if(typeof window==='undefined'||!('speechSynthesis' in window)||typeof window.SpeechSynthesisUtterance==='undefined'){
   setMessage('এই ব্রাউজারে ভয়েস চালু নেই। Chrome দিয়ে সাইটটি খোলো এবং Android Text-to-speech চালু কর।');
   return;
  }
  try{
   const synth=window.speechSynthesis;
   const utterance=new window.SpeechSynthesisUtterance(word);
   utterance.lang='en-US';
   utterance.rate=0.9;
   utterance.pitch=1;
   const voices=synth.getVoices();
   const americanVoice=voices.find(v=>/^en-US$/i.test(v.lang))||voices.find(v=>/^en[-_]US/i.test(v.lang));
   if(americanVoice)utterance.voice=americanVoice;
   utterance.onerror=(event)=>setMessage('ভয়েস চালানো যায়নি: '+(event.error||'Android Text-to-speech পরীক্ষা কর।'));
   synth.cancel();
   synth.resume();
   // Speak immediately inside the tap handler; delaying can lose Android's user-gesture permission.
   synth.speak(utterance);
  }catch(error){setMessage('ভয়েস চালানো যায়নি। Android Text-to-speech পরীক্ষা কর।');}
 }
 async function mark(status){if(!current)return;if(supabase&&session&&!String(current.id).startsWith('demo'))await supabase.from('user_progress').upsert({user_id:session.user.id,card_id:current.id,status,updated_at:new Date().toISOString()},{onConflict:'user_id,card_id'});setProgress(p=>({...p,[current.id]:status}));setAgain(a=>status==='again'?[...new Set([...a,current.id])]:a.filter(x=>x!==current.id));next();}
 async function toggleBookmark(id){if(bookmarks.includes(id)){setBookmarks(b=>b.filter(x=>x!==id));if(supabase&&session)await supabase.from('bookmarks').delete().eq('user_id',session.user.id).eq('card_id',id);}else{setBookmarks(b=>[...b,id]);if(supabase&&session)await supabase.from('bookmarks').insert({user_id:session.user.id,card_id:id});}}
 async function login(e){e.preventDefault();if(!supabase){setMessage('Set Supabase URL and anon key in .env first.');return;}setBusy(true);let {error}=await supabase.auth.signInWithPassword({email,password});setMessage(error?.message||'');setBusy(false);}
 async function signup(){if(!supabase){setMessage('Configure Supabase first.');return;}let {error}=await supabase.auth.signUp({email,password});setMessage(error?.message||'Check your email to confirm your account.');}
 async function readImages(files){
  const selected=Array.from(files||[]);if(!selected.length)return;
  if(selected.length>25){setMessage('একবারে সর্বোচ্চ ২৫টি ছবি দিতে পারবি।');return;}
  setBusy(true);setOcrStatus('OCR চালু হচ্ছে…');setMessage('');
  let worker;
  try{
   worker=await createWorker('eng');
   const results=[];
   for(let i=0;i<selected.length;i++){
    setOcrStatus(`ছবি ${i+1}/${selected.length} থেকে শব্দ পড়ছি…`);
    const {data}=await worker.recognize(selected[i]);
    results.push({id:`${Date.now()}-${i}`,file:selected[i],word:pickWord(data.text),rawText:data.text||'',preview:URL.createObjectURL(selected[i])});
    setOcrItems([...results]);
   }
   setOcrStatus('সব ছবির OCR শেষ। শব্দগুলো দেখে Save কর।');
  }catch(err){setMessage('OCR করা যায়নি: '+(err?.message||'Unknown error'));setOcrStatus('');}
  finally{if(worker)await worker.terminate();setBusy(false);}
 }
 function changeWord(id,value){setOcrItems(a=>a.map(x=>x.id===id?{...x,word:value}:x));}
 function removeImage(id){setOcrItems(a=>a.filter(x=>x.id!==id));}
 async function addBatch(e){
  e.preventDefault();if(!isAdmin||!supabase)return;
  if(!ocrItems.length||ocrItems.length>25||ocrItems.some(x=>!x.word.trim())){setMessage('প্রতিটি ছবির জন্য শনাক্ত শব্দটি নিশ্চিত কর।');return;}
  setBusy(true);
  for(let i=0;i<ocrItems.length;i++){
   const item=ocrItems[i],f=item.file,path=`${crypto.randomUUID()}-${f.name.replace(/[^a-zA-Z0-9._-]/g,'_')}`;
   const up=await supabase.storage.from('flashcard-backs').upload(path,f);
   if(up.error){setMessage(up.error.message);setBusy(false);return;}
   const {data}=supabase.storage.from('flashcard-backs').getPublicUrl(path);
   const ins=await supabase.from('flashcards').insert({word:item.word.trim(),book:targetBook,section:targetSection,back_image_url:data.publicUrl}).select().single();
   if(ins.error){setMessage(ins.error.message);setBusy(false);return;}
  }
  setMessage(`${ocrItems.length}টি Flashcard আপলোড হয়েছে।`);ocrItems.forEach(x=>URL.revokeObjectURL(x.preview));setOcrItems([]);setOcrStatus('');await loadData();setBusy(false);
 }
 async function createCustom(){
  if(!supabase||!session)return;let available=bookmarks.filter(id=>!custom.some(s=>s.custom_section_cards?.some(x=>x.card_id===id)));
  if(!available.length){setMessage('No unassigned bookmarked words.');return;}if(custom.length>=66){setMessage('Maximum 66 custom sections.');return;}
  let ids=available.slice(0,25);let {data,error}=await supabase.from('custom_sections').insert({user_id:session.user.id,name:`Custom Section ${custom.length+1}`}).select().single();
  if(error){setMessage(error.message);return;}await supabase.from('custom_section_cards').insert(ids.map((card_id,position)=>({section_id:data.id,card_id,position})));await loadData();
 }
 const sections=useMemo(()=>[...new Set(allCards.filter(c=>c.book===book).map(c=>c.section))],[allCards,book]);
 if(!session)return <div className="login"><div className="loginbox"><div className="logo">WORD <b>SMART</b></div><h1>Welcome back</h1><p>Sign in to sync your vocabulary progress.</p><form onSubmit={login}><input type="email" placeholder="Email" value={email} onChange={e=>setEmail(e.target.value)} required/><input type="password" placeholder="Password" value={password} onChange={e=>setPassword(e.target.value)} required/><button className="primary" disabled={busy}>Sign in</button></form><button className="link" onClick={signup}>Create account</button>{!supabase&&<p className="warning">Demo preview: configure Supabase to enable accounts and cloud storage.</p>}{message&&<p>{message}</p>}</div></div>;
 return <div className="app"><aside className="sidebar"><div className="logo">WORD <b>SMART</b></div><button onClick={()=>setPage('home')} className={page==='home'?'selected':''}><Home/>Dashboard</button><button onClick={()=>setPage('books')} className={page==='books'?'selected':''}><BookOpen/>My Books</button><button onClick={()=>setPage('analytics')} className={page==='analytics'?'selected':''}><BarChart3/>Analytics</button><button onClick={()=>setPage('custom')} className={page==='custom'?'selected':''}><Star/>Custom Practice</button>{isAdmin&&<button onClick={()=>setPage('admin')} className={page==='admin'?'selected':''}><Plus/>Add Flashcards</button>}<div className="sidebottom"><small>{session.user.email}</small><button onClick={()=>supabase.auth.signOut()}><LogOut/>Sign out</button></div></aside>
 <main className="main"><header><div><span className="eyebrow">VOCABULARY WORKSPACE</span><h1>{({home:'Dashboard',books:'My Books',analytics:'Progress Analytics',custom:'Custom Practice',admin:'Add Flashcards',study:'Flashcard Practice'})[page]}</h1></div><span className="tag">{isAdmin?'ADMIN':'LEARNER'}</span></header>
 {message&&<div className="notice" onClick={()=>setMessage('')}>{message} ×</div>}
 {page==='home'&&<><div className="welcome"><div><h2>Keep building your word power.</h2><p>Pick up where you left off.</p></div><button className="primary" onClick={()=>startStudy()}>Continue studying →</button></div><div className="stats"><Stat label="Total Words" value={allCards.length}/><Stat label="Mastered" value={mastered}/><Stat label="Study Again" value={againCount}/><Stat label="Unseen" value={unseen}/></div><div className="twocol"><div className="panel"><h3>Your books</h3>{['Word Smart 1','Word Smart 2'].map(b=><div className="bookrow" key={b}><div><b>{b}</b><p>{allCards.filter(c=>c.book===b).length} words · {new Set(allCards.filter(c=>c.book===b).map(c=>c.section)).size} sections</p></div><button onClick={()=>{setBook(b);setPage('books')}}>Open →</button></div>)}</div><div className="panel"><h3>Quick practice</h3><button className="wide amber" onClick={()=>startStudy(book,section,'again')}>Practice Study Again ({againCount})</button><button className="wide" onClick={()=>setPage('analytics')}>View Analytics</button></div></div></>}
 {page==='books'&&<div className="panel"><div className="switches">{['Word Smart 1','Word Smart 2'].map(b=><button className={book===b?'active':''} onClick={()=>{setBook(b);setSection('Section 1')}}>{b}</button>)}</div><h3>{book} Sections</h3>{(sections.length?sections:['Section 1']).map(s=>{let arr=allCards.filter(c=>c.book===book&&c.section===s),done=arr.filter(c=>progress[c.id]==='mastered').length;return <div className="sectionrow"><div><b>{s}</b><p>{arr[0]?.word||'Awaiting uploads'} — {arr.at(-1)?.word||'—'} · {arr.length} words</p><div className="bar"><i style={{width:(arr.length?done/arr.length*100:0)+'%'}}/></div><small>{done}/{arr.length} mastered · {arr.length?Math.round(done/arr.length*100):0}%</small></div><button onClick={()=>startStudy(book,s)}>Study</button><button className="light" onClick={()=>startStudy(book,s,'shuffle')}><Shuffle size={16}/> Shuffle</button></div>;})}</div>}
 {page==='analytics'&&<><div className="panel analytic"><div className="center"><span className="eyebrow">PROGRESS ANALYTICS</span><h2>Mastery breakdown</h2><p>Detailed status across all {allCards.length.toLocaleString()} words</p></div><div className="breakdown"><div className="donut" style={{'--pct':pct+'%'}}><div><b>{pct}%</b><small>MASTERED</small></div></div><div className="legend"><Legend color="#16845b" label="Got it" value={`${mastered} / ${allCards.length} · ${pct}%`}/><Legend color="#e05252" label="Study again" value={`${againCount} words · ${allCards.length?Math.round(againCount/allCards.length*100):0}%`}/><Legend color="#c6c8cf" label="Unseen" value={`${unseen} words · ${allCards.length?Math.round(unseen/allCards.length*100):0}%`}/></div></div><div className="drillprogress"><b>Sections fully mastered</b><strong>{sections.length?sections.filter(s=>{let a=allCards.filter(c=>c.book===book&&c.section===s);return a.length&&a.every(c=>progress[c.id]==='mastered');}).length:0} of {new Set(allCards.map(c=>c.book+'|'+c.section)).size}</strong></div><button className="primary wide" onClick={()=>startStudy(book,section,'again')}>Practice {againCount} mistakes</button></div><div className="twocol"><div className="panel"><h3>Book-wise progress</h3>{['Word Smart 1','Word Smart 2'].map(b=>{let a=allCards.filter(c=>c.book===b),m=a.filter(c=>progress[c.id]==='mastered').length;return <div className="metric"><div><b>{b}</b><span>{m}/{a.length} · {a.length?Math.round(m/a.length*100):0}%</span></div><div className="bar"><i style={{width:(a.length?m/a.length*100:0)+'%'}}/></div></div>;})}</div><div className="panel"><h3>Practice overview</h3><div className="metric"><div><b>Bookmarked words</b><span>{bookmarks.length}</span></div></div><div className="metric"><div><b>Custom sections</b><span>{custom.length}/66</span></div></div><div className="metric"><div><b>Words needing review</b><span>{againCount}</span></div></div></div></div></>}
 {page==='study'&&<div className="studywrap"><div className="studyhead"><button className="light" onClick={()=>setPage('books')}><ArrowLeft size={16}/> Sections</button><b>{book} · {section}</b><span>{deck.length?index+1:0}/{deck.length}</span></div><div className="bar"><i style={{width:(deck.length?(index+1)/deck.length*100:0)+'%'}}/></div>{shuffle&&<span className="tag">SHUFFLED ORDER</span>}<div className={'flashcard '+(flipped?'flipped':'')} onClick={()=>setFlipped(!flipped)}>{!flipped?<><span className="eyebrow">FRONT OF CARD</span><h2>{current?.word||'No words in this section yet'}</h2><button className="listen" onClick={e=>{e.stopPropagation();speak()}}><Volume2/> Listen Pronunciation</button><small>American pronunciation</small><small>Tap card to flip</small></>:<><span className="eyebrow">BACK OF CARD</span>{current?.back_image_url?<img className="backimg" src={current.back_image_url}/>:<div className="samplemeaning"><h3>{current?.word}</h3><p>{current?.meaning||'Your uploaded back-side image will appear here.'}</p>{current?.example&&<i>{current.example}</i>}</div>}<small>Tap card to return</small></>}</div><div className="cardactions"><button className="amber" onClick={()=>mark('again')}><RotateCcw/> Study Again</button><button className="light" onClick={prev}><ChevronLeft/> Previous</button><button className="light" onClick={next}>Next <ChevronRight/></button><button className="green" onClick={()=>mark('mastered')}><Check/> Got it</button></div><div className="center"><button className="link" onClick={()=>current&&toggleBookmark(current.id)}><Bookmark size={16}/>{bookmarks.includes(current?.id)?' Bookmarked':' Bookmark'}</button><button className="link" onClick={()=>{let d=[...deck].sort(()=>Math.random()-.5);setDeck(d);setIndex(0);setFlipped(false);setShuffle(true);}}><Shuffle size={16}/> Shuffle this section</button></div></div>}
 {page==='custom'&&<div className="panel"><h3>Custom Practice Sections</h3><p>Build practice sections from your bookmarked words. Up to 25 words per section, maximum 66 sections.</p><button className="primary" onClick={createCustom}>Create section from available bookmarks</button>{custom.map(s=><div className="bookrow"><b>{s.name}</b><button onClick={()=>startStudy(book,s.id,'custom')}>Practice</button></div>)}</div>}
 {page==='admin'&&isAdmin&&<div className="panel"><h3>Bulk upload · Up to 25 cards</h3><p>শুধু Back-side image আপলোড কর। OCR ছবির লেখা থেকে শব্দ বের করবে। Save করার আগে শনাক্ত শব্দগুলো মিলিয়ে নে।</p><form onSubmit={addBatch} className="uploadform"><label>Book<select value={targetBook} onChange={e=>setTargetBook(e.target.value)}><option>Word Smart 1</option><option>Word Smart 2</option></select></label><label>Section<input value={targetSection} onChange={e=>setTargetSection(e.target.value)}/></label><label>Back-side images<input type="file" accept="image/*" multiple disabled={busy} onChange={e=>readImages(e.target.files)}/><small>{ocrItems.length} images selected · Maximum 25</small></label>{ocrStatus&&<p>{ocrStatus}</p>}{ocrItems.length>0&&<div className="previewgrid">{ocrItems.map((item,i)=><div key={item.id} style={{minWidth:0}}><img src={item.preview} alt={`Image ${i+1}`}/><small>Image {i+1} · Detected word</small><input value={item.word} onChange={e=>changeWord(item.id,e.target.value)} placeholder="OCR could not detect; type it here"/><button type="button" className="light" onClick={()=>removeImage(item.id)}><Trash2 size={14}/> Remove</button></div>)}</div>}<button className="primary" disabled={busy||!ocrItems.length}><Upload/> {busy?'Processing…':'Save batch'}</button></form></div>}
 </main></div>;
}
function Stat({label,value}){return <div className="stat"><small>{label}</small><b>{value}</b></div>;}
function Legend({color,label,value}){return <div className="legendrow"><i style={{background:color}}/><div><b>{label}</b><small>{value}</small></div></div>;}
createRoot(document.getElementById('root')).render(<App/>);
