import React, {useEffect, useMemo, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {createClient} from '@supabase/supabase-js';
import {createWorker} from 'tesseract.js';
import {
  Home, BookOpen, Plus, Bookmark, BarChart3, Volume2, Shuffle,
  ChevronLeft, ChevronRight, Check, RotateCcw, LogOut, Upload,
  Trash2, ArrowLeft, Star, Pencil, Save, X
} from 'lucide-react';
import './style.css';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
const supabase = url && key ? createClient(url, key) : null;

const sample = [
  {id:'demo1', word:'Abandon', book:'Word Smart 1', section:'Section 1', meaning:'To leave behind; to give up completely.', example:'They had to abandon the old plan.'},
  {id:'demo2', word:'Abase', book:'Word Smart 1', section:'Section 1', meaning:'To lower in rank, prestige, or esteem.', example:'He refused to abase himself.'},
  {id:'demo3', word:'Abash', book:'Word Smart 1', section:'Section 1', meaning:'To make someone feel embarrassed.', example:'The question did not abash her.'},
  {id:'demo4', word:'Abate', book:'Word Smart 1', section:'Section 1', meaning:'To become less intense or widespread.', example:'The storm began to abate.'},
  {id:'demo5', word:'Abbreviate', book:'Word Smart 1', section:'Section 1', meaning:'To shorten a word or phrase.', example:'January is often abbreviated to Jan.'}
];

function pickWord(text) {
  const cleaned = (text || '').replace(/[\r\n]+/g, ' ').replace(/[^A-Za-z'\-\s]/g, ' ');
  const tokens = cleaned.split(/\s+/).map(x => x.trim()).filter(x => /^[A-Za-z][A-Za-z'-]{1,30}$/.test(x));
  const ignored = new Set(['english','word','smart','meaning','example','synonym','antonym','noun','verb','adjective','adverb','pronunciation']);
  return tokens.find(x => !ignored.has(x.toLowerCase())) || tokens[0] || '';
}

function App() {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [page, setPage] = useState('home');
  const [book, setBook] = useState('Word Smart 1');
  const [section, setSection] = useState('Section 1');

  const [cards, setCards] = useState([]);
  const [progress, setProgress] = useState({});
  const [bookmarks, setBookmarks] = useState([]);
  const [again, setAgain] = useState([]);
  const [custom, setCustom] = useState([]);
  const [index, setIndex] = useState(0);
  const [deck, setDeck] = useState([]);
  const [flipped, setFlipped] = useState(false);
  const [shuffle, setShuffle] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const [ocrItems, setOcrItems] = useState([]);
  const [targetBook, setTargetBook] = useState('Word Smart 1');
  const [targetSection, setTargetSection] = useState('Section 1');
  const [ocrStatus, setOcrStatus] = useState('');

  // Saved-card editing: admin can correct the word after a card has been saved.
  const [editingCardId, setEditingCardId] = useState(null);
  const [editingWord, setEditingWord] = useState('');

  const isAdmin = profile?.role === 'admin';

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({data}) => setSession(data.session));
    const {data: {subscription}} = supabase.auth.onAuthStateChange((_event, nextSession) => setSession(nextSession));
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session || !supabase) return;
    (async () => {
      const {data: p} = await supabase.from('profiles').select('role').eq('id', session.user.id).maybeSingle();
      setProfile(p || {role:'user'});
      await loadData();
    })();
  }, [session]);

  async function loadData() {
    if (!supabase || !session) return;
    const {data: c, error: cardError} = await supabase.from('flashcards').select('*').order('created_at');
    if (cardError) setMessage(cardError.message);
    setCards(c || []);

    const {data: p} = await supabase.from('user_progress').select('*').eq('user_id', session.user.id);
    const nextProgress = {};
    (p || []).forEach(x => { nextProgress[x.card_id] = x.status; });
    setProgress(nextProgress);
    setAgain((p || []).filter(x => x.status === 'again').map(x => x.card_id));

    const {data: b} = await supabase.from('bookmarks').select('card_id').eq('user_id', session.user.id);
    setBookmarks((b || []).map(x => x.card_id));

    const {data: cs} = await supabase.from('custom_sections').select('id,name,custom_section_cards(card_id)');
    setCustom(cs || []);
  }

  const allCards = cards.length ? cards : sample;
  const mastered = Object.values(progress).filter(x => x === 'mastered').length;
  const againCount = again.length;
  const unseen = Math.max(0, allCards.length - mastered - againCount);
  const pct = allCards.length ? Math.round(mastered / allCards.length * 100) : 0;
  const current = deck[index] || allCards[0];

  function startStudy(b = book, s = section, mode = 'normal') {
    setBook(b);
    setSection(s);
    let d = allCards.filter(c => c.book === b && c.section === s);
    if (mode === 'again') d = allCards.filter(c => again.includes(c.id));
    if (mode === 'custom') d = allCards.filter(c => custom.find(x => x.id === s)?.custom_section_cards?.some(y => y.card_id === c.id));
    if (mode === 'shuffle' || shuffle) {
      d = [...d].sort(() => Math.random() - 0.5);
      setShuffle(true);
    } else {
      setShuffle(false);
    }
    setDeck(d);
    setIndex(0);
    setFlipped(false);
    setPage('study');
  }

  function next() {
    setIndex(i => Math.min(i + 1, deck.length - 1));
    setFlipped(false);
  }

  function prev() {
    setIndex(i => Math.max(0, i - 1));
    setFlipped(false);
  }

  function speak() {
    const word = current?.word?.trim();
    if (!word) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || !('SpeechSynthesisUtterance' in window)) {
      setMessage('এই ব্রাউজারে voice support নেই। Android Chrome দিয়ে সাইটটি খুলে চেষ্টা কর।');
      return;
    }

    const synth = window.speechSynthesis;
    // Android Chrome can leave speech paused after a previous utterance.
    synth.cancel();
    synth.resume();

    const utterance = new SpeechSynthesisUtterance(word);
    utterance.lang = 'en-US';
    utterance.rate = 0.9;
    utterance.pitch = 1;
    const voices = synth.getVoices();
    const americanVoice = voices.find(v => v.lang?.toLowerCase() === 'en-us')
      || voices.find(v => v.lang?.toLowerCase().startsWith('en-us'));
    if (americanVoice) utterance.voice = americanVoice;
    utterance.onerror = () => setMessage('Voice চালু হয়নি। ফোনের media volume বাড়িয়ে Chrome-এ আবার চেষ্টা কর।');

    // A short delay after cancel fixes a common Android Chrome speech queue issue.
    window.setTimeout(() => {
      synth.resume();
      synth.speak(utterance);
    }, 120);
  }

  async function mark(status) {
    if (!current) return;
    if (supabase && session && !String(current.id).startsWith('demo')) {
      const {error} = await supabase.from('user_progress').upsert(
        {user_id:session.user.id, card_id:current.id, status, updated_at:new Date().toISOString()},
        {onConflict:'user_id,card_id'}
      );
      if (error) setMessage(error.message);
    }
    setProgress(p => ({...p, [current.id]:status}));
    setAgain(a => status === 'again' ? [...new Set([...a, current.id])] : a.filter(x => x !== current.id));
    next();
  }

  async function toggleBookmark(id) {
    if (bookmarks.includes(id)) {
      setBookmarks(b => b.filter(x => x !== id));
      if (supabase && session) {
        const {error} = await supabase.from('bookmarks').delete().eq('user_id', session.user.id).eq('card_id', id);
        if (error) setMessage(error.message);
      }
    } else {
      setBookmarks(b => [...b, id]);
      if (supabase && session) {
        const {error} = await supabase.from('bookmarks').insert({user_id:session.user.id, card_id:id});
        if (error) setMessage(error.message);
      }
    }
  }

  async function login(e) {
    e.preventDefault();
    if (!supabase) {
      setMessage('Set Supabase URL and anon key in .env first.');
      return;
    }
    setBusy(true);
    const {error} = await supabase.auth.signInWithPassword({email, password});
    setMessage(error?.message || '');
    setBusy(false);
  }

  async function signup() {
    if (!supabase) {
      setMessage('Configure Supabase first.');
      return;
    }
    const {error} = await supabase.auth.signUp({email, password});
    setMessage(error?.message || 'Check your email to confirm your account.');
  }

  async function readImages(files) {
    const selected = Array.from(files || []);
    if (!selected.length) return;
    if (selected.length > 25) {
      setMessage('একবারে সর্বোচ্চ ২৫টি ছবি দিতে পারবি।');
      return;
    }
    setBusy(true);
    setOcrStatus('OCR চালু হচ্ছে…');
    setMessage('');
    let worker;
    try {
      worker = await createWorker('eng');
      const results = [];
      for (let i = 0; i < selected.length; i++) {
        setOcrStatus(`ছবি ${i + 1}/${selected.length} থেকে শব্দ পড়ছি…`);
        const {data} = await worker.recognize(selected[i]);
        results.push({
          id:`${Date.now()}-${i}`,
          file:selected[i],
          word:pickWord(data.text),
          rawText:data.text || '',
          preview:URL.createObjectURL(selected[i])
        });
        setOcrItems([...results]);
      }
      setOcrStatus('সব ছবির OCR শেষ। শব্দগুলো দেখে Save কর।');
    } catch (err) {
      setMessage('OCR করা যায়নি: ' + (err?.message || 'Unknown error'));
      setOcrStatus('');
    } finally {
      if (worker) await worker.terminate();
      setBusy(false);
    }
  }

  function changeWord(id, value) {
    setOcrItems(items => items.map(x => x.id === id ? {...x, word:value} : x));
  }

  function removeImage(id) {
    setOcrItems(items => {
      const removed = items.find(x => x.id === id);
      if (removed?.preview) URL.revokeObjectURL(removed.preview);
      return items.filter(x => x.id !== id);
    });
  }

  async function addBatch(e) {
    e.preventDefault();
    if (!isAdmin || !supabase) return;
    if (!ocrItems.length || ocrItems.length > 25 || ocrItems.some(x => !x.word.trim())) {
      setMessage('প্রতিটি ছবির জন্য শনাক্ত শব্দটি নিশ্চিত কর।');
      return;
    }
    setBusy(true);
    for (let i = 0; i < ocrItems.length; i++) {
      const item = ocrItems[i];
      const file = item.file;
      const path = `${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      const upload = await supabase.storage.from('flashcard-backs').upload(path, file);
      if (upload.error) {
        setMessage(upload.error.message);
        setBusy(false);
        return;
      }
      const {data: publicData} = supabase.storage.from('flashcard-backs').getPublicUrl(path);
      const {error: insertError} = await supabase.from('flashcards').insert({
        word:item.word.trim(),
        book:targetBook,
        section:targetSection,
        back_image_url:publicData.publicUrl
      }).select().single();
      if (insertError) {
        setMessage(insertError.message);
        setBusy(false);
        return;
      }
    }
    setMessage(`${ocrItems.length}টি Flashcard আপলোড হয়েছে।`);
    ocrItems.forEach(x => URL.revokeObjectURL(x.preview));
    setOcrItems([]);
    setOcrStatus('');
    await loadData();
    setBusy(false);
  }

  function beginEditCard(card) {
    setEditingCardId(card.id);
    setEditingWord(card.word || '');
  }

  async function saveEditedCard() {
    const correctedWord = editingWord.trim();
    if (!editingCardId || !correctedWord || !supabase || !isAdmin) return;
    setBusy(true);
    const {error} = await supabase
      .from('flashcards')
      .update({word:correctedWord})
      .eq('id', editingCardId);

    if (error) {
      setMessage('শব্দ আপডেট হয়নি: ' + error.message);
    } else {
      setCards(oldCards => oldCards.map(card =>
        card.id === editingCardId ? {...card, word:correctedWord} : card
      ));
      setMessage('শব্দটি সফলভাবে সংশোধন হয়েছে।');
      setEditingCardId(null);
      setEditingWord('');
    }
    setBusy(false);
  }

  async function createCustom() {
    if (!supabase || !session) return;
    const available = bookmarks.filter(id => !custom.some(s => s.custom_section_cards?.some(x => x.card_id === id)));
    if (!available.length) {
      setMessage('No unassigned bookmarked words.');
      return;
    }
    if (custom.length >= 66) {
      setMessage('Maximum 66 custom sections.');
      return;
    }
    const ids = available.slice(0, 25);
    const {data, error} = await supabase.from('custom_sections')
      .insert({user_id:session.user.id, name:`Custom Section ${custom.length + 1}`})
      .select().single();
    if (error) {
      setMessage(error.message);
      return;
    }
    const {error: linkError} = await supabase.from('custom_section_cards').insert(
      ids.map((card_id, position) => ({section_id:data.id, card_id, position}))
    );
    if (linkError) setMessage(linkError.message);
    await loadData();
  }

  const sections = useMemo(
    () => [...new Set(allCards.filter(c => c.book === book).map(c => c.section))],
    [allCards, book]
  );

  if (!session) {
    return (
      <div className="login">
        <div className="loginbox">
          <div className="logo">WORD <b>SMART</b></div>
          <h1>Welcome back</h1>
          <p>Sign in to sync your vocabulary progress.</p>
          <form onSubmit={login}>
            <input type="email" placeholder="Email" value={email} onChange={e => setEmail(e.target.value)} required />
            <input type="password" placeholder="Password" value={password} onChange={e => setPassword(e.target.value)} required />
            <button className="primary" disabled={busy}>Sign in</button>
          </form>
          <button className="link" onClick={signup}>Create account</button>
          {!supabase && <p className="warning">Demo preview: configure Supabase to enable accounts and cloud storage.</p>}
          {message && <p>{message}</p>}
        </div>
      </div>
    );
  }

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="logo">WORD <b>SMART</b></div>
        <button onClick={() => setPage('home')} className={page === 'home' ? 'selected' : ''}><Home />Dashboard</button>
        <button onClick={() => setPage('books')} className={page === 'books' ? 'selected' : ''}><BookOpen />My Books</button>
        <button onClick={() => setPage('analytics')} className={page === 'analytics' ? 'selected' : ''}><BarChart3 />Analytics</button>
        <button onClick={() => setPage('custom')} className={page === 'custom' ? 'selected' : ''}><Star />Custom Practice</button>
        {isAdmin && <button onClick={() => setPage('admin')} className={page === 'admin' ? 'selected' : ''}><Plus />Add Flashcards</button>}
        <div className="sidebottom">
          <small>{session.user.email}</small>
          <button onClick={() => supabase.auth.signOut()}><LogOut />Sign out</button>
        </div>
      </aside>

      <main className="main">
        <header>
          <div>
            <span className="eyebrow">VOCABULARY WORKSPACE</span>
            <h1>{({home:'Dashboard', books:'My Books', analytics:'Progress Analytics', custom:'Custom Practice', admin:'Add Flashcards', study:'Flashcard Practice'})[page]}</h1>
          </div>
          <span className="tag">{isAdmin ? 'ADMIN' : 'LEARNER'}</span>
        </header>

        {message && <div className="notice" onClick={() => setMessage('')}>{message} ×</div>}

        {page === 'home' && <>
          <div className="welcome">
            <div><h2>Keep building your word power.</h2><p>Pick up where you left off.</p></div>
            <button className="primary" onClick={() => startStudy()}>Continue studying →</button>
          </div>
          <div className="stats">
            <Stat label="Total Words" value={allCards.length} />
            <Stat label="Mastered" value={mastered} />
            <Stat label="Study Again" value={againCount} />
            <Stat label="Unseen" value={unseen} />
          </div>
          <div className="twocol">
            <div className="panel">
              <h3>Your books</h3>
              {['Word Smart 1', 'Word Smart 2'].map(b => (
                <div className="bookrow" key={b}>
                  <div><b>{b}</b><p>{allCards.filter(c => c.book === b).length} words · {new Set(allCards.filter(c => c.book === b).map(c => c.section)).size} sections</p></div>
                  <button onClick={() => {setBook(b); setPage('books');}}>Open →</button>
                </div>
              ))}
            </div>
            <div className="panel">
              <h3>Quick practice</h3>
              <button className="wide amber" onClick={() => startStudy(book, section, 'again')}>Practice Study Again ({againCount})</button>
              <button className="wide" onClick={() => setPage('analytics')}>View Analytics</button>
            </div>
          </div>
        </>}

        {page === 'books' && <div className="panel">
          <div className="switches">
            {['Word Smart 1', 'Word Smart 2'].map(b => <button key={b} className={book === b ? 'active' : ''} onClick={() => {setBook(b); setSection('Section 1');}}>{b}</button>)}
          </div>
          <h3>{book} Sections</h3>
          {(sections.length ? sections : ['Section 1']).map(s => {
            const arr = allCards.filter(c => c.book === book && c.section === s);
            const done = arr.filter(c => progress[c.id] === 'mastered').length;
            return <div className="sectionrow" key={s}>
              <div>
                <b>{s}</b><p>{arr[0]?.word || 'Awaiting uploads'} — {arr.at(-1)?.word || '—'} · {arr.length} words</p>
                <div className="bar"><i style={{width:(arr.length ? done / arr.length * 100 : 0) + '%'}} /></div>
                <small>{done}/{arr.length} mastered · {arr.length ? Math.round(done / arr.length * 100) : 0}%</small>
              </div>
              <button onClick={() => startStudy(book, s)}>Study</button>
              <button className="light" onClick={() => startStudy(book, s, 'shuffle')}><Shuffle size={16} /> Shuffle</button>
            </div>;
          })}
        </div>}

        {page === 'analytics' && <>
          <div className="panel analytic">
            <div className="center">
              <span className="eyebrow">PROGRESS ANALYTICS</span>
              <h2>Mastery breakdown</h2>
              <p>Detailed status across all {allCards.length.toLocaleString()} words</p>
            </div>
            <div className="breakdown">
              <div className="donut" style={{'--pct':pct + '%'}}><div><b>{pct}%</b><small>MASTERED</small></div></div>
              <div className="legend">
                <Legend color="#16845b" label="Got it" value={`${mastered} / ${allCards.length} · ${pct}%`} />
                <Legend color="#e05252" label="Study again" value={`${againCount} words · ${allCards.length ? Math.round(againCount / allCards.length * 100) : 0}%`} />
                <Legend color="#c6c8cf" label="Unseen" value={`${unseen} words · ${allCards.length ? Math.round(unseen / allCards.length * 100) : 0}%`} />
              </div>
            </div>
            <div className="drillprogress">
              <b>Sections fully mastered</b>
              <strong>{sections.length ? sections.filter(s => {
                const a = allCards.filter(c => c.book === book && c.section === s);
                return a.length && a.every(c => progress[c.id] === 'mastered');
              }).length : 0} of {new Set(allCards.map(c => c.book + '|' + c.section)).size}</strong>
            </div>
            <button className="primary wide" onClick={() => startStudy(book, section, 'again')}>Practice {againCount} mistakes</button>
          </div>
          <div className="twocol">
            <div className="panel">
              <h3>Book-wise progress</h3>
              {['Word Smart 1', 'Word Smart 2'].map(b => {
                const a = allCards.filter(c => c.book === b);
                const m = a.filter(c => progress[c.id] === 'mastered').length;
                return <div className="metric" key={b}>
                  <div><b>{b}</b><span>{m}/{a.length} · {a.length ? Math.round(m / a.length * 100) : 0}%</span></div>
                  <div className="bar"><i style={{width:(a.length ? m / a.length * 100 : 0) + '%'}} /></div>
                </div>;
              })}
            </div>
            <div className="panel">
              <h3>Practice overview</h3>
              <div className="metric"><div><b>Bookmarked words</b><span>{bookmarks.length}</span></div></div>
              <div className="metric"><div><b>Custom sections</b><span>{custom.length}/66</span></div></div>
              <div className="metric"><div><b>Words needing review</b><span>{againCount}</span></div></div>
            </div>
          </div>
        </>}

        {page === 'study' && <div className="studywrap">
          <div className="studyhead">
            <button className="light" onClick={() => setPage('books')}><ArrowLeft size={16} /> Sections</button>
            <b>{book} · {section}</b><span>{deck.length ? index + 1 : 0}/{deck.length}</span>
          </div>
          <div className="bar"><i style={{width:(deck.length ? (index + 1) / deck.length * 100 : 0) + '%'}} /></div>
          {shuffle && <span className="tag">SHUFFLED ORDER</span>}
          <div className={'flashcard ' + (flipped ? 'flipped' : '')} onClick={() => setFlipped(!flipped)}>
            {!flipped ? <>
              <span className="eyebrow">FRONT OF CARD</span>
              <h2>{current?.word || 'No words in this section yet'}</h2>
              <button className="listen" onClick={e => {e.stopPropagation(); speak();}}><Volume2 /> Listen Pronunciation</button>
              <small>American pronunciation</small>
              <small>Tap card to flip</small>
            </> : <>
              <span className="eyebrow">BACK OF CARD</span>
              {current?.back_image_url ? <img className="backimg" src={current.back_image_url} alt={current.word} /> :
                <div className="samplemeaning"><h3>{current?.word}</h3><p>{current?.meaning || 'Your uploaded back-side image will appear here.'}</p>{current?.example && <i>{current.example}</i>}</div>}
              <small>Tap card to return</small>
            </>}
          </div>
          <div className="cardactions">
            <button className="amber" onClick={() => mark('again')}><RotateCcw /> Study Again</button>
            <button className="light" onClick={prev}><ChevronLeft /> Previous</button>
            <button className="light" onClick={next}>Next <ChevronRight /></button>
            <button className="green" onClick={() => mark('mastered')}><Check /> Got it</button>
          </div>
          <div className="center">
            <button className="link" onClick={() => current && toggleBookmark(current.id)}><Bookmark size={16} />{bookmarks.includes(current?.id) ? ' Bookmarked' : ' Bookmark'}</button>
            <button className="link" onClick={() => {const d = [...deck].sort(() => Math.random() - 0.5); setDeck(d); setIndex(0); setFlipped(false); setShuffle(true);}}><Shuffle size={16} /> Shuffle this section</button>
          </div>
        </div>}

        {page === 'custom' && <div className="panel">
          <h3>Custom Practice Sections</h3>
          <p>Build practice sections from your bookmarked words. Up to 25 words per section, maximum 66 sections.</p>
          <button className="primary" onClick={createCustom}>Create section from available bookmarks</button>
          {custom.map(s => <div className="bookrow" key={s.id}><b>{s.name}</b><button onClick={() => startStudy(book, s.id, 'custom')}>Practice</button></div>)}
        </div>}

        {page === 'admin' && isAdmin && <>
          <div className="panel">
            <h3>Bulk upload · Up to 25 cards</h3>
            <p>শুধু Back-side image আপলোড কর। OCR ছবির লেখা থেকে শব্দ বের করবে। Save করার আগে শনাক্ত শব্দগুলো মিলিয়ে নে।</p>
            <form onSubmit={addBatch} className="uploadform">
              <label>Book
                <select value={targetBook} onChange={e => setTargetBook(e.target.value)}>
                  <option>Word Smart 1</option><option>Word Smart 2</option>
                </select>
              </label>
              <label>Section
                <input value={targetSection} onChange={e => setTargetSection(e.target.value)} />
              </label>
              <label>Back-side images
                <input type="file" accept="image/*" multiple disabled={busy} onChange={e => readImages(e.target.files)} />
                <small>{ocrItems.length} images selected · Maximum 25</small>
              </label>
              {ocrStatus && <p>{ocrStatus}</p>}
              {ocrItems.length > 0 && <div className="previewgrid">
                {ocrItems.map((item, i) => <div key={item.id} style={{minWidth:0}}>
                  <img src={item.preview} alt={`Image ${i + 1}`} />
                  <small>Image {i + 1} · Detected word</small>
                  <input value={item.word} onChange={e => changeWord(item.id, e.target.value)} placeholder="OCR could not detect; type it here" />
                  <button type="button" className="light" onClick={() => removeImage(item.id)}><Trash2 size={14} /> Remove</button>
                </div>)}
              </div>}
              <button className="primary" disabled={busy || !ocrItems.length}><Upload /> {busy ? 'Processing…' : 'Save batch'}</button>
            </form>
          </div>

          <div className="panel" style={{marginTop:18}}>
            <h3>Saved Flashcards · Edit words</h3>
            <p>আগে Save করা কার্ডের শব্দ ভুল হলে এখানে Edit করে Update কর।</p>
            {cards.length === 0 && <p>এখনো কোনো saved flashcard পাওয়া যায়নি।</p>}
            {cards.map(card => <div className="bookrow" key={card.id}>
              {editingCardId === card.id ? <>
                <div style={{flex:1,minWidth:0}}>
                  <input
                    aria-label="Correct flashcard word"
                    value={editingWord}
                    onChange={e => setEditingWord(e.target.value)}
                    onKeyDown={e => {if (e.key === 'Enter') {e.preventDefault(); saveEditedCard();}}}
                    autoFocus
                  />
                  <p>{card.book} · {card.section}</p>
                </div>
                <button disabled={busy || !editingWord.trim()} onClick={saveEditedCard}><Save size={14} /> Update</button>
                <button className="light" disabled={busy} onClick={() => {setEditingCardId(null);setEditingWord('');}}><X size={14} /> Cancel</button>
              </> : <>
                <div style={{flex:1,minWidth:0}}>
                  <b>{card.word}</b>
                  <p>{card.book} · {card.section}</p>
                </div>
                <button onClick={() => beginEditCard(card)}><Pencil size={14} /> Edit</button>
              </>}
            </div>)}
          </div>
        </>}
      </main>
    </div>
  );
}

function Stat({label, value}) {
  return <div className="stat"><small>{label}</small><b>{value}</b></div>;
}

function Legend({color, label, value}) {
  return <div className="legendrow"><i style={{background:color}} /><div><b>{label}</b><small>{value}</small></div></div>;
}

createRoot(document.getElementById('root')).render(<App/>);
