
import React, { useEffect, useLayoutEffect, useMemo, useState, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { createClient } from '@supabase/supabase-js';
import { createWorker } from 'tesseract.js';
import {
  Home, BookOpen, Plus, Bookmark, BarChart3, Volume2, Shuffle,
  ChevronLeft, ChevronRight, Check, RotateCcw, LogOut, Upload,
  Trash2, ArrowLeft, Star, Lock, X, CheckCircle2, BookOpenCheck
} from 'lucide-react';
import './style.css';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
const supabase = url && key ? createClient(url, key) : null;

const HISTORY_KEY = 'word-smart-practice-history';
const PROGRESS_KEY = 'word-smart-public-progress';
const BOOKMARK_KEY = 'word-smart-public-bookmarks';
const CUSTOM_KEY = 'word-smart-public-custom';

function readStore(keyName, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(keyName) || 'null');
    return value ?? fallback;
  } catch {
    return fallback;
  }
}

function saveStore(keyName, value) {
  try {
    localStorage.setItem(keyName, JSON.stringify(value));
  } catch (error) {
    console.warn('Local storage could not be updated:', error);
  }
}

function pickWord(text) {
  const cleaned = (text || '').replace(/[\r\n]+/g, ' ').replace(/[^A-Za-z'\-\s]/g, ' ');
  const tokens = cleaned.split(/\s+/).map(x => x.trim())
    .filter(x => /^[A-Za-z][A-Za-z'-]{1,30}$/.test(x));

  const ignored = new Set([
    'english', 'word', 'smart', 'meaning', 'example', 'synonym',
    'antonym', 'noun', 'verb', 'adjective', 'adverb', 'pronunciation'
  ]);

  return tokens.find(x => !ignored.has(x.toLowerCase())) || tokens[0] || '';
}

function readHistory() {
  return readStore(HISTORY_KEY, []);
}

let availableVoices = [];

function populateVoices() {
  if (!('speechSynthesis' in window)) return;

  try {
    availableVoices = window.speechSynthesis.getVoices() || [];
  } catch {
    availableVoices = [];
  }
}

if ('speechSynthesis' in window) {
  window.speechSynthesis.onvoiceschanged = populateVoices;
  populateVoices();
}

async function compressImage(file) {
  const bitmap = await createImageBitmap(file);
  const maxSide = 1200;
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d', { alpha: false });

  if (!ctx) {
    bitmap.close?.();
    throw new Error('ছবি কমপ্রেস করা যাচ্ছে না');
  }

  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close?.();

  const toBlob = (type, quality) =>
    new Promise(resolve => canvas.toBlob(resolve, type, quality));

  let blob = await toBlob('image/webp', 0.78);

  if (!blob || blob.type !== 'image/webp') {
    blob = await toBlob('image/jpeg', 0.82);
  }

  if (!blob) throw new Error('ছবি কমপ্রেস করা যায়নি');

  const baseName = file.name.replace(/\.[^.]+$/, '') || 'flashcard';
  const extension = blob.type === 'image/webp' ? 'webp' : 'jpg';

  return new File([blob], `${baseName}.${extension}`, {
    type: blob.type,
    lastModified: Date.now()
  });
}

function getStoragePath(imageUrl) {
  if (!imageUrl) return null;

  try {
    const pathname = new URL(imageUrl).pathname;
    const marker = '/flashcard-backs/';
    const position = pathname.indexOf(marker);

    if (position === -1) return null;

    return decodeURIComponent(pathname.slice(position + marker.length));
  } catch {
    return null;
  }
}

function App() {
  const [session, setSession] = useState(null);
  // Do not write public learner data until the correct storage source has loaded.
  const [storageReady, setStorageReady] = useState(false);
  const [profile, setProfile] = useState(null);
  const [page, setPageState] = useState('home');
  const [showLogin, setShowLogin] = useState(false);

  const [book, setBook] = useState('Word Smart 1');
  const [section, setSection] = useState('Section 1');
  const [cards, setCards] = useState([]);
  const [progress, setProgress] = useState(() => readStore(PROGRESS_KEY, {}));
  const [bookmarks, setBookmarks] = useState(() => readStore(BOOKMARK_KEY, []));
  const [again, setAgain] = useState([]);
  const [custom, setCustom] = useState(() => readStore(CUSTOM_KEY, []));

  const [customName, setCustomName] = useState('');
  const [customWordCount, setCustomWordCount] = useState('25');
  const [editingCustomId, setEditingCustomId] = useState(null);
  const [editingCustomName, setEditingCustomName] = useState('');
  const [expandedCustomSections, setExpandedCustomSections] = useState([]);

  const [index, setIndex] = useState(0);
  const [deck, setDeck] = useState([]);
  const [flipped, setFlipped] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [history, setHistory] = useState(readHistory);

  // Practice Completion Screen state
  const [originalDeck, setOriginalDeck] = useState([]);
  const [practiceResults, setPracticeResults] = useState({});
  const [completed, setCompleted] = useState(false);
  const [practiceReturnPage, setPracticeReturnPage] = useState('books');
  const [isReviewingMissed, setIsReviewingMissed] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const [ocrItems, setOcrItems] = useState([]);
  const [targetBook, setTargetBook] = useState('Word Smart 1');
  const [targetSection, setTargetSection] = useState('Section 1');
  const [ocrStatus, setOcrStatus] = useState('');

  const [manageBook, setManageBook] = useState('Word Smart 1');
  const [manageSection, setManageSection] = useState('');
  const [managedEdits, setManagedEdits] = useState({});
  const [managedFiles, setManagedFiles] = useState({});
  const [renameValue, setRenameValue] = useState('');
  const [moveBook, setMoveBook] = useState('Word Smart 2');

  const touchStart = useRef(null);

  // Scroll restoration references
  const pendingScrollRestore = useRef(null);
  const scrollFrame = useRef(null);

  const isAdmin = profile?.role === 'admin';
  const current = deck[index] || null;

  function sameId(a, b) {
    return a != null && b != null && String(a) === String(b);
  }

  function isBookmarked(id) {
    return id != null && bookmarks.some(x => sameId(x, id));
  }

  // Get current scroll position of the page
  function getScrollSnapshot() {
    const mainElement = document.querySelector('.main');

    return {
      windowY: window.scrollY || window.pageYOffset || 0,
      mainTop: mainElement?.scrollTop || 0
    };
  }

  // Save scroll position into the current browser history entry
  function saveCurrentScroll() {
    try {
      const currentState = window.history.state || {};

      window.history.replaceState({
        ...currentState,
        wordSmartPage: currentState.wordSmartPage || page,
        scrollPosition: getScrollSnapshot()
      }, '');
    } catch (error) {
      console.warn('Scroll position could not be saved:', error);
    }
  }

  // Global navigation system
  function navigate(nextPage) {
    if (nextPage === page) return;

    // Save the page being left
    saveCurrentScroll();

    // Create a new history entry for the next page
    const newState = {
      wordSmartPage: nextPage,
      scrollPosition: {
        windowY: 0,
        mainTop: 0
      }
    };

    window.history.pushState(newState, '');

    // New pages start at the top
    pendingScrollRestore.current = {
      windowY: 0,
      mainTop: 0
    };

    setPageState(nextPage);
    setShowLogin(false);
  }

  // Initialize browser history and listen for Back / Forward
  useEffect(() => {
    const previousRestoration = window.history.scrollRestoration;

    window.history.scrollRestoration = 'manual';

    const initialState = window.history.state || {};

    window.history.replaceState({
      ...initialState,
      wordSmartPage: initialState.wordSmartPage || 'home',
      scrollPosition: initialState.scrollPosition || getScrollSnapshot()
    }, '');

    const handlePopState = (event) => {
      const state = event.state || {};

      pendingScrollRestore.current = state.scrollPosition || {
        windowY: 0,
        mainTop: 0
      };

      setPageState(state.wordSmartPage || 'home');
      setShowLogin(false);
    };

    window.addEventListener('popstate', handlePopState);

    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.history.scrollRestoration = previousRestoration;
    };
  }, []);

  // Keep updating the active history entry while the user scrolls.
  // This also preserves the outgoing page position for Browser Back / Forward.
  useEffect(() => {
    let ticking = false;

    const updateScroll = () => {
      if (ticking) return;

      ticking = true;

      window.requestAnimationFrame(() => {
        saveCurrentScroll();
        ticking = false;
      });
    };

    const mainElement = document.querySelector('.main');

    window.addEventListener('scroll', updateScroll, { passive: true });

    if (mainElement) {
      mainElement.addEventListener('scroll', updateScroll, { passive: true });
    }

    return () => {
      window.removeEventListener('scroll', updateScroll);

      if (mainElement) {
        mainElement.removeEventListener('scroll', updateScroll);
      }
    };
  }, [page]);

  // Restore the target page's scroll position after React renders it.
  useLayoutEffect(() => {
    const position = pendingScrollRestore.current;

    if (!position) return;

    pendingScrollRestore.current = null;

    if (scrollFrame.current) {
      cancelAnimationFrame(scrollFrame.current);
    }

    scrollFrame.current = requestAnimationFrame(() => {
      window.scrollTo(0, position.windowY || 0);

      const mainElement = document.querySelector('.main');

      if (mainElement) {
        mainElement.scrollTop = position.mainTop || 0;
      }

      // A second frame helps when the page content changes height during render.
      scrollFrame.current = requestAnimationFrame(() => {
        window.scrollTo(0, position.windowY || 0);

        const updatedMain = document.querySelector('.main');

        if (updatedMain) {
          updatedMain.scrollTop = position.mainTop || 0;
        }

        scrollFrame.current = null;
      });
    });

    return () => {
      if (scrollFrame.current) {
        cancelAnimationFrame(scrollFrame.current);
        scrollFrame.current = null;
      }
    };
  }, [page]);

  // Pagination: load all Flashcards
  async function loadData(activeSession = session) {
    if (!supabase) {
      setMessage('Supabase configuration পাওয়া যায়নি');
      return;
    }

    const pageSize = 1000;
    let allCardData = [];
    let from = 0;

    while (true) {
      const { data: cardData, error: cardError } = await supabase
        .from('flashcards')
        .select('*')
        .order('created_at', { ascending: true })
        .order('id', { ascending: true })
        .range(from, from + pageSize - 1);

      if (cardError) {
        setMessage('Flashcard load করা যায়নি');
        return;
      }

      const rows = cardData || [];
      allCardData = allCardData.concat(rows);

      if (rows.length < pageSize) break;

      from += pageSize;
    }

    setCards(allCardData);

    if (activeSession) {
      const { data: p, error: progressError } = await supabase
        .from('user_progress')
        .select('*')
        .eq('user_id', activeSession.user.id);

      if (!progressError) {
        const map = {};

        (p || []).forEach(x => {
          map[x.card_id] = x.status;
        });

        setProgress(map);
        setAgain(
          (p || [])
            .filter(x => x.status === 'again')
            .map(x => x.card_id)
        );
      }

      const { data: b, error: bookmarkError } = await supabase
        .from('bookmarks')
        .select('card_id')
        .eq('user_id', activeSession.user.id);

      if (!bookmarkError) {
        setBookmarks((b || []).map(x => x.card_id));
      }

      const { data: cs, error: customError } = await supabase
        .from('custom_sections')
        .select('id,name,custom_section_cards(card_id,position)')
        .eq('user_id', activeSession.user.id)
        .order('created_at');

      if (!customError) {
        setCustom(cs || []);
      }
    } else {
      const localProgress = readStore(PROGRESS_KEY, {});

      setProgress(localProgress);

      setAgain(
        Object.keys(localProgress).filter(
          id => localProgress[id] === 'again'
        )
      );

      setBookmarks(readStore(BOOKMARK_KEY, []));
      setCustom(readStore(CUSTOM_KEY, []));
    }
  }

  useEffect(() => {
    if (!supabase) {
      setStorageReady(true);
      return;
    }

    let mounted = true;

    supabase.auth.getSession().then(({ data }) => {
      if (mounted) {
        setStorageReady(false);
        setSession(data.session);
      }
    });

    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      // Lock public LocalStorage writes immediately during account switching.
      // This prevents the previous account's in-memory data from overwriting
      // the learner's saved data before loadData() finishes loading the next mode.
      setStorageReady(false);
      setSession(nextSession);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    let mounted = true;

    (async () => {
      if (session) {
        const { data: p } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', session.user.id)
          .maybeSingle();

        if (!mounted) return;
        setProfile(p || { role: 'user' });
      } else {
        setProfile(null);
      }

      if (mounted) {
        await loadData(session);
        if (mounted) setStorageReady(true);
      }
    })();

    return () => {
      mounted = false;
    };
  }, [session]);

  useEffect(() => {
    if (storageReady && !session) saveStore(PROGRESS_KEY, progress);
  }, [progress, session, storageReady]);

  useEffect(() => {
    if (storageReady && !session) saveStore(BOOKMARK_KEY, bookmarks);
  }, [bookmarks, session, storageReady]);

  useEffect(() => {
    if (storageReady && !session) saveStore(CUSTOM_KEY, custom);
  }, [custom, session, storageReady]);

  const allCards = cards;

  const mastered = Object.values(progress).filter(x => x === 'mastered').length;
  const againCount = again.length;
  const unseen = Math.max(0, allCards.length - mastered - againCount);
  const pct = allCards.length ? Math.round(mastered / allCards.length * 100) : 0;

  const availableBooks = useMemo(
    () => ['Word Smart 1', 'Word Smart 2'],
    []
  );

  const managedSections = useMemo(
    () => [...new Set(
      allCards
        .filter(c => c.book === manageBook)
        .map(c => c.section)
        .filter(Boolean)
    )].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })),
    [allCards, manageBook]
  );

  const managedCards = useMemo(
    () => allCards.filter(c => c.book === manageBook && c.section === manageSection),
    [allCards, manageBook, manageSection]
  );

  useEffect(() => {
    if (!managedSections.length) {
      if (manageSection !== '') setManageSection('');
      return;
    }

    if (!managedSections.includes(manageSection)) {
      setManageSection(managedSections[0]);
    }
  }, [managedSections, manageSection]);

  useEffect(() => {
    setRenameValue(manageSection || '');
    setManagedEdits({});
    setManagedFiles({});
  }, [manageBook, manageSection]);

  // All practice modes use the same Completion System
  function startStudy(b = book, s = section, mode = 'normal') {
    setBook(b);

    let displaySection = s;
    let d = allCards.filter(c => c.book === b && c.section === s);

    if (mode === 'again') {
      d = allCards.filter(c => again.some(id => sameId(id, c.id)));
      displaySection = 'Study Again';
    }

    if (mode === 'custom') {
      const customSection = custom.find(x => sameId(x.id, s));
      displaySection = customSection?.name || 'Custom Practice';

      const ids = (customSection?.custom_section_cards || [])
        .slice()
        .sort((a, b) => (a.position || 0) - (b.position || 0))
        .map(x => x.card_id);

      d = ids
        .map(id => allCards.find(c => sameId(c.id, id)))
        .filter(Boolean);
    }

    const shouldShuffle = mode === 'shuffle';

    if (shouldShuffle) {
      d = [...d].sort(() => Math.random() - 0.5);
    }

    setSection(displaySection);
    setShuffle(shouldShuffle);
    setDeck(d);
    setOriginalDeck(d);
    setPracticeResults({});
    setCompleted(false);
    setIsReviewingMissed(false);
    setIndex(0);
    setFlipped(false);
    setPracticeReturnPage(page === 'study' ? practiceReturnPage : page);
    navigate('study');
  }

  // Next or Swipe marks the current word as Skipped.
  function next() {
    if (!current || completed) return;

    setPracticeResults(results => ({
      ...results,
      [String(current.id)]: results[String(current.id)] || 'skipped'
    }));

    setFlipped(false);

    if (index >= deck.length - 1) {
      setCompleted(true);
    } else {
      setIndex(i => i + 1);
    }
  }

  function prev() {
    if (index <= 0 || completed) return;
    setIndex(i => Math.max(0, i - 1));
    setFlipped(false);
  }

  function speak() {
    const word = String(current?.word || '').trim();

    if (!word) return;

    const synth = window.speechSynthesis;

    if (!synth || typeof window.SpeechSynthesisUtterance === 'undefined') {
      setMessage('এই ব্রাউজারে Text-to-Speech পাওয়া যাচ্ছে না');
      return;
    }

    try {
      synth.cancel();

      if (!availableVoices.length) populateVoices();

      const voices = availableVoices.length
        ? availableVoices
        : synth.getVoices() || [];

      const voice =
        voices.find(v => (v.lang || '').toLowerCase() === 'en-us') ||
        voices.find(v => (v.lang || '').toLowerCase().startsWith('en-us')) ||
        voices.find(v => /united states|american/i.test(v.name || '')) ||
        voices.find(v => (v.lang || '').toLowerCase().startsWith('en-gb')) ||
        voices.find(v => (v.lang || '').toLowerCase().startsWith('en'));

      const utterance = new window.SpeechSynthesisUtterance(word.toLowerCase());

      if (voice) utterance.voice = voice;

      utterance.lang = voice?.lang || 'en-US';
      utterance.rate = 0.88;
      utterance.pitch = 1;

      utterance.onstart = () => setMessage('');

      utterance.onerror = event => {
        setMessage(
          'ভয়েস চালানো যায়নি; ফোনের Text-to-Speech voice পরীক্ষা করুন'
        );
      };

      synth.resume();
      synth.speak(utterance);
    } catch (error) {
      setMessage('ভয়েস চালানো যায়নি; ফোনের Text-to-Speech voice পরীক্ষা করুন');
    }
  }

  function saveHistory(card, status) {
    if (!card) return;

    const item = {
      card_id: card.id,
      word: card.word,
      status,
      book: card.book,
      section: card.section,
      at: new Date().toISOString()
    };

    const updated = [item, ...readHistory()].slice(0, 500);

    saveStore(HISTORY_KEY, updated);
    setHistory(updated);
  }

  async function mark(status) {
    if (!current || completed) return;

    const markedCard = current;
    saveHistory(markedCard, status);

    if (supabase && session && !String(markedCard.id).startsWith('demo')) {
      const { error } = await supabase.from('user_progress').upsert({
        user_id: session.user.id,
        card_id: markedCard.id,
        status,
        updated_at: new Date().toISOString()
      }, {
        onConflict: 'user_id,card_id'
      });

      if (error) setMessage(error.message);
    }

    setProgress(p => ({
      ...p,
      [markedCard.id]: status
    }));

    setAgain(a => status === 'again'
      ? [...new Map([...a, markedCard.id].map(id => [String(id), id])).values()]
      : a.filter(x => !sameId(x, markedCard.id))
    );

    setPracticeResults(results => ({
      ...results,
      [String(markedCard.id)]: status
    }));

    setFlipped(false);

    if (index >= deck.length - 1) {
      setCompleted(true);
    } else {
      setIndex(i => i + 1);
    }
  }

  const completionCounts = useMemo(() => {
    const values = originalDeck.map(card =>
      practiceResults[String(card.id)] || 'skipped'
    );

    return {
      learned: values.filter(x => x === 'mastered').length,
      again: values.filter(x => x === 'again').length,
      skipped: values.filter(x => x === 'skipped').length
    };
  }, [originalDeck, practiceResults]);

  const missedCards = useMemo(
    () => originalDeck.filter(card =>
      ['again', 'skipped'].includes(practiceResults[String(card.id)])
    ),
    [originalDeck, practiceResults]
  );

  function restartPractice() {
    setDeck([...originalDeck]);
    setPracticeResults({});
    setIndex(0);
    setFlipped(false);
    setCompleted(false);
    setIsReviewingMissed(false);
  }

  function reviewMissedWords() {
    if (!missedCards.length) return;

    setDeck([...missedCards]);
    setOriginalDeck([...missedCards]);
    setPracticeResults({});
    setIndex(0);
    setFlipped(false);
    setCompleted(false);
    setIsReviewingMissed(true);
    setShuffle(false);
  }

  function backToSections() {
    setCompleted(false);
    setFlipped(false);
    window.history.back();
  }

  function shuffleCurrentDeck() {
    if (!deck.length || completed) return;

    const shuffled = [...deck].sort(() => Math.random() - 0.5);
    setDeck(shuffled);
    setOriginalDeck(shuffled);
    setPracticeResults({});
    setIndex(0);
    setFlipped(false);
    setShuffle(true);
  }

  async function toggleBookmark(id) {
    if (id == null) return;

    const exists = isBookmarked(id);

    if (exists) {
      setBookmarks(b => b.filter(x => !sameId(x, id)));

      if (supabase && session) {
        const { error } = await supabase.from('bookmarks')
          .delete()
          .eq('user_id', session.user.id)
          .eq('card_id', id);

        if (error) {
          setMessage('Bookmark সরানো যায়নি');
          await loadData(session);
        }
      }
    } else {
      setBookmarks(b => {
        if (b.some(x => sameId(x, id))) return b;
        return [...b, id];
      });

      if (supabase && session) {
        const { error } = await supabase.from('bookmarks')
          .insert({
            user_id: session.user.id,
            card_id: id
          });

        if (error && error.code !== '23505') {
          setMessage('Bookmark করা যায়নি');
          await loadData(session);
        }
      }
    }
  }

  async function login(e) {
    e.preventDefault();

    if (!supabase) {
      setMessage('Supabase configuration পাওয়া যায়নি');
      return;
    }

    setBusy(true);

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password
    });

    setMessage(error?.message || '');
    setBusy(false);

    if (!error) {
      setShowLogin(false);
      setEmail('');
      setPassword('');
    }
  }

  async function logout() {
    if (!supabase) return;

    await supabase.auth.signOut();
    setShowLogin(false);
    navigate('home');
  }

  async function readImages(files) {
    const selected = Array.from(files || []);

    if (!selected.length) return;

    if (selected.length > 25) {
      setMessage('একবারে সর্বোচ্চ ২৫টি ছবি দিতে পারবেন');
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

        const compressedFile = await compressImage(selected[i]);
        const { data } = await worker.recognize(compressedFile);

        results.push({
          id: `${Date.now()}-${i}`,
          file: compressedFile,
          word: pickWord(data.text),
          rawText: data.text || '',
          preview: URL.createObjectURL(compressedFile)
        });

        setOcrItems([...results]);
      }

      setOcrStatus('সব ছবির OCR শেষ; শব্দগুলো দেখে Save করুন');
    } catch (err) {
      setMessage('OCR করা যায়নি: ' + (err?.message || 'Unknown error'));
      setOcrStatus('');
    } finally {
      if (worker) await worker.terminate();
      setBusy(false);
    }
  }

  function changeWord(id, value) {
    setOcrItems(a => a.map(x => x.id === id ? {
      ...x,
      word: value
    } : x));
  }

  function removeImage(id) {
    setOcrItems(a => {
      const removed = a.find(x => x.id === id);
      if (removed) URL.revokeObjectURL(removed.preview);
      return a.filter(x => x.id !== id);
    });
  }

  async function addBatch(e) {
    e.preventDefault();

    if (!isAdmin || !supabase) return;

    if (
      !ocrItems.length ||
      ocrItems.length > 25 ||
      ocrItems.some(x => !x.word.trim())
    ) {
      setMessage('প্রতিটি ছবির জন্য শনাক্ত শব্দটি নিশ্চিত করুন');
      return;
    }

    setBusy(true);

    for (const item of ocrItems) {
      const f = item.file;
      const path = `${crypto.randomUUID()}-${f.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;

      const up = await supabase.storage.from('flashcard-backs').upload(path, f, {
        contentType: f.type,
        cacheControl: '3600',
        upsert: false
      });

      if (up.error) {
        setMessage(up.error.message);
        setBusy(false);
        return;
      }

      const { data } = supabase.storage.from('flashcard-backs').getPublicUrl(path);

      const ins = await supabase.from('flashcards').insert({
        word: item.word.trim(),
        book: targetBook,
        section: targetSection,
        back_image_url: data.publicUrl
      }).select().single();

      if (ins.error) {
        setMessage(ins.error.message);
        setBusy(false);
        return;
      }
    }

    setMessage(`${ocrItems.length}টি Flashcard আপলোড হয়েছে।`);
    ocrItems.forEach(x => URL.revokeObjectURL(x.preview));
    setOcrItems([]);
    setOcrStatus('');

    await loadData(session);
    setBusy(false);
  }

  function changeManagedWord(id, value) {
    setManagedEdits(current => ({
      ...current,
      [id]: value
    }));
  }

  function changeManagedFile(id, file) {
    setManagedFiles(current => ({
      ...current,
      [id]: file || null
    }));
  }

  async function removeUnusedStorageImage(imageUrl) {
    if (!imageUrl || !supabase) return;

    const path = getStoragePath(imageUrl);
    if (!path) return;

    const { data, error } = await supabase.from('flashcards')
      .select('id')
      .eq('back_image_url', imageUrl)
      .limit(1);

    if (error || (data || []).length > 0) return;

    await supabase.storage.from('flashcard-backs').remove([path]);
  }

  async function saveManagedCard(card) {
    if (!isAdmin || !supabase || busy) return;

    const newWord = (managedEdits[card.id] ?? card.word).trim();
    const newFile = managedFiles[card.id];

    if (!newWord) {
      setMessage('শব্দের ঘর খালি রাখা যাবে না');
      return;
    }

    if (newWord === card.word && !newFile) {
      setMessage('কোনো পরিবর্তন করা হয়নি');
      return;
    }

    setBusy(true);
    setMessage('');

    let newImageUrl = card.back_image_url || '';
    let uploadedPath = null;

    try {
      if (newFile) {
        const compressed = await compressImage(newFile);

        uploadedPath = `${crypto.randomUUID()}-${compressed.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;

        const uploadResult = await supabase.storage.from('flashcard-backs')
          .upload(uploadedPath, compressed, {
            contentType: compressed.type,
            cacheControl: '3600',
            upsert: false
          });

        if (uploadResult.error) throw uploadResult.error;

        const { data: publicData } = supabase.storage.from('flashcard-backs')
          .getPublicUrl(uploadedPath);

        newImageUrl = publicData.publicUrl;
      }

      const { error } = await supabase.from('flashcards')
        .update({
          word: newWord,
          back_image_url: newImageUrl
        })
        .eq('id', card.id);

      if (error) throw error;

      if (newFile && card.back_image_url) {
        await removeUnusedStorageImage(card.back_image_url);
      }

      setManagedEdits(current => {
        const updated = { ...current };
        delete updated[card.id];
        return updated;
      });

      setManagedFiles(current => {
        const updated = { ...current };
        delete updated[card.id];
        return updated;
      });

      await loadData(session);
      setMessage(`"${newWord}" আপডেট হয়েছে।`);
    } catch (error) {
      if (uploadedPath) {
        await supabase.storage.from('flashcard-backs').remove([uploadedPath]);
      }

      setMessage(error?.message || 'Flashcard আপডেট করা যায়নি।');
    } finally {
      setBusy(false);
    }
  }

  async function renameManagedSection() {
    if (!isAdmin || !supabase || busy || !manageSection) return;

    const newName = renameValue.trim();

    if (!newName) {
      setMessage('নতুন Section-এর নাম লিখুন');
      return;
    }

    if (newName === manageSection) return;

    const collision = allCards.some(
      c => c.book === manageBook && c.section === newName
    );

    if (collision) {
      setMessage('এই Book-এ একই নামে আরেকটি Section আছে');
      return;
    }

    if (!window.confirm(`"${manageSection}"-এর নাম "${newName}" করতে চাস?`)) return;

    setBusy(true);

    const { error } = await supabase.from('flashcards')
      .update({ section: newName })
      .eq('book', manageBook)
      .eq('section', manageSection);

    if (error) {
      setMessage(error.message);
    } else {
      await loadData(session);
      setManageSection(newName);
      setRenameValue(newName);
      setMessage('Section-এর নাম পরিবর্তন হয়েছে');
    }

    setBusy(false);
  }

  async function moveManagedSection() {
    if (!isAdmin || !supabase || busy || !manageSection) return;

    if (!moveBook || moveBook === manageBook) {
      setMessage('অন্য একটি Book নির্বাচন কর।');
      return;
    }

    const collision = allCards.some(
      c => c.book === moveBook && c.section === manageSection
    );

    if (collision) {
      setMessage(`"${moveBook}"-এ "${manageSection}" নামে Section আগে থেকেই আছে।`);
      return;
    }

    if (!window.confirm(`"${manageSection}"-এর সব Flashcard "${moveBook}"-এ সরাতে চাস?`)) return;

    setBusy(true);

    const { error } = await supabase.from('flashcards')
      .update({ book: moveBook })
      .eq('book', manageBook)
      .eq('section', manageSection);

    if (error) {
      setMessage(error.message);
    } else {
      const movedSection = manageSection;
      await loadData(session);
      setManageBook(moveBook);
      setManageSection(movedSection);
      setMessage(`Section "${moveBook}"-এ Move হয়েছে।`);
    }

    setBusy(false);
  }

  async function deleteManagedSection() {
    if (!isAdmin || !supabase || busy || !manageSection) return;

    const sectionCards = allCards.filter(
      c => c.book === manageBook && c.section === manageSection
    );

    if (!sectionCards.length) {
      setMessage('এই Section-এ কোনো Flashcard নেই');
      return;
    }

    const confirmed = window.confirm(
      `"${manageBook}" → "${manageSection}" মুছে ফেলতে চাস?\n\n` +
      `${sectionCards.length}টি Flashcard Delete হবে। Undo করা যাবে না।`
    );

    if (!confirmed) return;

    setBusy(true);
    setMessage('');

    const { data: deletedRows, error } = await supabase.from('flashcards')
      .delete()
      .eq('book', manageBook)
      .eq('section', manageSection)
      .select('id,back_image_url');

    if (error) {
      setMessage('Section Delete করা যায়নি: ' + error.message);
      setBusy(false);
      return;
    }

    if (!deletedRows || deletedRows.length !== sectionCards.length) {
      await loadData(session);
      setMessage(
        'Supabase সব Flashcard Delete হয়েছে বলে নিশ্চিত করেনি। ছবিগুলো নিরাপত্তার জন্য রাখা হয়েছে।'
      );
      setBusy(false);
      return;
    }

    const imageUrls = [
      ...new Set(deletedRows.map(c => c.back_image_url).filter(Boolean))
    ];

    for (const imageUrl of imageUrls) {
      await removeUnusedStorageImage(imageUrl);
    }

    setManagedEdits({});
    setManagedFiles({});
    setManageSection('');
    setRenameValue('');

    await loadData(session);
    setMessage(`${deletedRows.length}টি Flashcard-সহ Section Delete হয়েছে`);
    setBusy(false);
  }

  async function createCustom(e) {
    e?.preventDefault();

    const name = customName.trim();
    const count = Number(customWordCount);

    if (!name) {
      setMessage('নতুন Custom Section-এর একটি নাম লিখুন');
      return;
    }

    if (![10, 15, 25].includes(count)) {
      setMessage('১০, ১৫ অথবা ২৫ শব্দের একটি অপশন নির্বাচন করুন');
      return;
    }

    if (custom.length >= 66) {
      setMessage('সর্বোচ্চ ৬৬টি Custom Section তৈরি করা যাবে');
      return;
    }

    const assignedIds = new Set(
      custom.flatMap(s =>
        (s.custom_section_cards || []).map(x => String(x.card_id))
      )
    );

    const uniqueBookmarks = [
      ...new Map(
        bookmarks
          .filter(id => id != null)
          .map(id => [String(id), id])
      ).values()
    ];

    const available = uniqueBookmarks.filter(
      id => !assignedIds.has(String(id))
    );

    if (!available.length) {
      setMessage('নতুন Custom Section তৈরির জন্য কোনো Available Bookmark নেই');
      return;
    }

    const ids = available.slice(0, count);

    if (supabase && session) {
      setBusy(true);
      setMessage('');

      const { data, error } = await supabase.from('custom_sections')
        .insert({
          user_id: session.user.id,
          name
        })
        .select()
        .single();

      if (error) {
        setMessage(error.message);
        setBusy(false);
        return;
      }

      const { error: insertError } = await supabase.from('custom_section_cards')
        .insert(
          ids.map((card_id, position) => ({
            section_id: data.id,
            card_id,
            position
          }))
        );

      if (insertError) {
        await supabase.from('custom_sections')
          .delete()
          .eq('id', data.id)
          .eq('user_id', session.user.id);

        setMessage('Custom Section তৈরি হয়েছে; কিন্তু শব্দ যোগ করা যায়নি');
        setBusy(false);
        return;
      }

      await loadData(session);
      setCustomName('');
      setMessage(`"${name}" তৈরি হয়েছে। ${ids.length}টি শব্দ যোগ হয়েছে`);
      setBusy(false);
    } else {
      const localSection = {
        id: `local-${Date.now()}`,
        name,
        custom_section_cards: ids.map((card_id, position) => ({
          card_id,
          position
        }))
      };

      setCustom(c => [...c, localSection]);
      setCustomName('');
      setMessage(`"${name}" তৈরি হয়েছে। ${ids.length}টি শব্দ যোগ হয়েছে`);
    }
  }

  function toggleCustomSection(sectionId) {
    setExpandedCustomSections(current =>
      current.some(id => sameId(id, sectionId))
        ? current.filter(id => !sameId(id, sectionId))
        : [...current, sectionId]
    );
  }

  function startRenameCustomSection(section) {
    setEditingCustomId(section.id);
    setEditingCustomName(section.name || '');
    setMessage('');
  }

  function cancelRenameCustomSection() {
    setEditingCustomId(null);
    setEditingCustomName('');
  }

  async function renameCustomSection(sectionId) {
    const newName = editingCustomName.trim();

    if (!newName) {
      setMessage('নতুন Section-এর নাম লিখুন');
      return;
    }

    const duplicate = custom.some(section =>
      !sameId(section.id, sectionId) &&
      String(section.name || '').trim().toLowerCase() === newName.toLowerCase()
    );

    if (duplicate) {
      setMessage('এই নামে আরেকটি Custom Section আছে');
      return;
    }

    const currentSection = custom.find(section => sameId(section.id, sectionId));
    if (!currentSection || currentSection.name === newName) {
      cancelRenameCustomSection();
      return;
    }

    if (String(sectionId).startsWith('local-')) {
      setCustom(items => items.map(section =>
        sameId(section.id, sectionId) ? { ...section, name: newName } : section
      ));
      setMessage('Section-এর নাম পরিবর্তন হয়েছে');
      cancelRenameCustomSection();
      return;
    }

    if (!supabase || !session) return;

    setBusy(true);
    const { error } = await supabase.from('custom_sections')
      .update({ name: newName })
      .eq('id', sectionId)
      .eq('user_id', session.user.id);

    if (error) {
      setMessage(error.message);
    } else {
      await loadData(session);
      setMessage('Section-এর নাম পরিবর্তন হয়েছে');
      cancelRenameCustomSection();
    }
    setBusy(false);
  }

  async function removeCustomCard(sectionId, cardId) {
    if (String(sectionId).startsWith('local-')) {
      setCustom(c => c.map(s => sameId(s.id, sectionId) ? {
        ...s,
        custom_section_cards: (s.custom_section_cards || [])
          .filter(x => !sameId(x.card_id, cardId))
      } : s));

      setMessage('শব্দটি Section থেকে সরানো হয়েছে। এটি আবার Available Bookmark-এ থাকবে');
      return;
    }

    if (!supabase || !session) return;

    const { error } = await supabase.from('custom_section_cards')
      .delete()
      .eq('section_id', sectionId)
      .eq('card_id', cardId);

    if (error) {
      setMessage(error.message);
      return;
    }

    await loadData(session);
    setMessage('শব্দটি Section থেকে সরানো হয়েছে। এটি শুধু Available Bookmark-এ থাকবে');
  }

  async function deleteCustomSection(sectionId) {
    if (!window.confirm('এই Custom Section মুছে ফেলবেন? Bookmark করা শব্দগুলো Bookmark-এই থাকবে')) {
      return;
    }

    if (String(sectionId).startsWith('local-')) {
      setCustom(c => c.filter(s => !sameId(s.id, sectionId)));
      setMessage('Custom Section মুছে ফেলা হয়েছে');
      return;
    }

    if (!supabase || !session) return;

    const { error: cardError } = await supabase.from('custom_section_cards')
      .delete()
      .eq('section_id', sectionId);

    if (cardError) {
      setMessage(cardError.message);
      return;
    }

    const { error } = await supabase.from('custom_sections')
      .delete()
      .eq('id', sectionId)
      .eq('user_id', session.user.id);

    if (error) {
      setMessage(error.message);
      return;
    }

    await loadData(session);
    setMessage('Custom Section মুছে ফেলা হয়েছে');
  }

  const sections = useMemo(
    () => [...new Set(
      allCards
        .filter(c => c.book === book)
        .map(c => c.section)
    )],
    [allCards, book]
  );

  const assignedBookmarkIds = new Set(
    custom.flatMap(s =>
      (s.custom_section_cards || []).map(x => String(x.card_id))
    )
  );

  const availableBookmarkCount = [
    ...new Set(
      bookmarks
        .filter(id => id != null)
        .map(id => String(id))
    )
  ].filter(id => !assignedBookmarkIds.has(id)).length;

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="logo">WORD <b>SMART</b></div>

        <button
          onClick={() => navigate('home')}
          className={page === 'home' ? 'selected' : ''}
        >
          <Home />Dashboard
        </button>

        <button
          onClick={() => navigate('books')}
          className={page === 'books' ? 'selected' : ''}
        >
          <BookOpen />My Books
        </button>

        <button
          onClick={() => navigate('analytics')}
          className={page === 'analytics' ? 'selected' : ''}
        >
          <BarChart3 />Analytics
        </button>

        <button
          onClick={() => navigate('custom')}
          className={page === 'custom' ? 'selected' : ''}
        >
          <Star />Custom Practice
        </button>

        {isAdmin && (
          <button
            onClick={() => navigate('admin')}
            className={page === 'admin' ? 'selected' : ''}
          >
            <Plus />Admin Management
          </button>
        )}

        <div className="sidebottom">
          {session ? (
            <>
              <small>{session.user.email}</small>
              <button onClick={logout}>
                <LogOut />Sign out
              </button>
            </>
          ) : (
            <button onClick={() => setShowLogin(true)}>
              <Lock />Admin sign in
            </button>
          )}
        </div>
      </aside>

      <main className="main">
        <header>
          <div>
            <span className="eyebrow">VOCABULARY LEARNSPACE</span>
            <h1>
              {({
                home: 'Dashboard',
                books: 'My Books',
                analytics: 'Progress Analytics',
                custom: 'Custom Practice',
                admin: 'Admin Management',
                study: 'Flashcard Practice'
              })[page]}
            </h1>
          </div>

          <span className="tag">
            {isAdmin ? 'ADMIN · LEARNER' : 'LEARNER'}
          </span>

          {session ? (
            <button
              className="mobile-admin-login mobile-admin-logout"
              onClick={logout}
              type="button"
            >
              <LogOut size={14} /> Sign out
            </button>
          ) : (
            <button
              className="mobile-admin-login"
              onClick={() => setShowLogin(true)}
              type="button"
            >
              <Lock size={14} /> Admin sign in
            </button>
          )}
        </header>

        {showLogin && (
          <div className="login-overlay">
            <div className="loginbox">
              <button
                className="login-close"
                onClick={() => setShowLogin(false)}
                aria-label="Close"
              >
                <X size={19} />
              </button>

              <div className="logo">WORD <b>SMART</b></div>
              <h1>Admin sign in</h1>
              <p>শুধু Admin account দিয়ে Sign in করা যাবে।</p>

              <form onSubmit={login}>
                <input
                  type="email"
                  placeholder="Admin email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  required
                />

                <input
                  type="password"
                  placeholder="Password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  required
                />

                <button className="primary" disabled={busy}>
                  {busy ? 'Signing in…' : 'Sign in'}
                </button>
              </form>

              {message && <p>{message}</p>}
            </div>
          </div>
        )}

        {message && (
          <div className="notice" onClick={() => setMessage('')}>
            {message} ×
          </div>
        )}

        {page === 'home' && <>
          <div className="welcome">
            <div>
              <h2>Keep building your word power</h2>
              <p>Pick up where you left off</p>
            </div>

            <button className="primary" onClick={() => startStudy()}>
              Continue studying →
            </button>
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
                  <div>
                    <b>{b}</b>
                    <p>
                      {allCards.filter(c => c.book === b).length} words ·{' '}
                      {new Set(
                        allCards.filter(c => c.book === b).map(c => c.section)
                      ).size} sections
                    </p>
                  </div>

                  <button onClick={() => {
                    setBook(b);
                    navigate('books');
                  }}>
                    Open →
                  </button>
                </div>
              ))}
            </div>

            <div className="panel">
              <h3>Quick practice</h3>

              <button
                className="wide red"
                onClick={() => startStudy(book, section, 'again')}
              >
                Study Again ({againCount})
              </button>

              <button
                className="wide green"
                onClick={() => navigate('analytics')}
              >
                View Analytics
              </button>
            </div>
          </div>
        </>}

        {page === 'books' && (
          <div className="panel">
            <div className="switches">
              {['Word Smart 1', 'Word Smart 2'].map(b => (
                <button
                  key={b}
                  className={book === b ? 'active' : ''}
                  onClick={() => {
                    setBook(b);
                    setSection('Section 1');
                  }}
                >
                  {b}
                </button>
              ))}
            </div>

            <h3>All the sections of {book}</h3>

            {(sections.length ? sections : ['Section 1']).map(s => {
              const arr = allCards.filter(
                c => c.book === book && c.section === s
              );

              const done = arr.filter(
                c => progress[c.id] === 'mastered'
              ).length;

              return (
                <div className="sectionrow" key={s}>
                  <div>
                    <b>{s}</b>
                    <p>
                      {arr[0]?.word || 'Awaiting uploads'} —{' '}
                      {arr.at(-1)?.word || '—'} · {arr.length} words
                    </p>

                    <div className="bar">
                      <i style={{
                        width: (arr.length ? done / arr.length * 100 : 0) + '%'
                      }} />
                    </div>

                    <small>
                      {done}/{arr.length} mastered ·{' '}
                      {arr.length ? Math.round(done / arr.length * 100) : 0}%
                    </small>
                  </div>

                  <button onClick={() => startStudy(book, s)}>
                    Study
                  </button>

                  <button
                    className="light"
                    onClick={() => startStudy(book, s, 'shuffle')}
                  >
                    <Shuffle size={16} /> Shuffle
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {page === 'analytics' && <>
          <div className="panel analytic">
            <div className="center">
              <span className="eyebrow">PROGRESS ANALYTICS</span>
              <h2>Learning Breakdown</h2>
              <p>Detailed status across all {allCards.length.toLocaleString()} words</p>
            </div>

            <div className="breakdown">
              <div className="donut" style={{ '--pct': pct + '%' }}>
                <div>
                  <b>{pct}%</b>
                  <small>MASTERED</small>
                </div>
              </div>

              <div className="legend">
                <Legend
                  color="#16845b"
                  label="Learned"
                  value={`${mastered} / ${allCards.length} · ${pct}%`}
                />

                <Legend
                  color="#e05252"
                  label="Study again"
                  value={`${againCount} words · ${
                    allCards.length
                      ? Math.round(againCount / allCards.length * 100)
                      : 0
                  }%`}
                />

                <Legend
                  color="#c6c8cf"
                  label="Unseen"
                  value={`${unseen} words · ${
                    allCards.length
                      ? Math.round(unseen / allCards.length * 100)
                      : 0
                  }%`}
                />
              </div>
            </div>

            <div className="drillprogress">
              <b>Practice sessions recorded on this device</b>
              <strong>{history.length}</strong>
            </div>

            <div className="drillprogress">
              <b>Sections fully mastered</b>
              <strong>
                {sections.length ? sections.filter(s => {
                  const a = allCards.filter(
                    c => c.book === book && c.section === s
                  );

                  return a.length && a.every(
                    c => progress[c.id] === 'mastered'
                  );
                }).length : 0}
                {' '}of {new Set(
                  allCards.map(c => c.book + '|' + c.section)
                ).size}
              </strong>
            </div>

            <button
              className="primary wide"
              onClick={() => startStudy(book, section, 'again')}
            >
              Practice {againCount} mistakes
            </button>
          </div>

          <div className="twocol">
            <div className="panel">
              <h3>Book-wise progress</h3>

              {['Word Smart 1', 'Word Smart 2'].map(b => {
                const a = allCards.filter(c => c.book === b);
                const m = a.filter(c => progress[c.id] === 'mastered').length;

                return (
                  <div className="metric" key={b}>
                    <div>
                      <b>{b}</b>
                      <span>
                        {m}/{a.length} ·{' '}
                        {a.length ? Math.round(m / a.length * 100) : 0}%
                      </span>
                    </div>

                    <div className="bar">
                      <i style={{
                        width: (a.length ? m / a.length * 100 : 0) + '%'
                      }} />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="panel">
              <h3>Recent practice history</h3>

              {history.slice(0, 12).map((h, i) => (
                <div className="drillprogress" key={`${h.at}-${i}`}>
                  <span>
                    {h.word} · {h.status === 'mastered' ? 'Learned' : 'Study Again'}
                  </span>
                  <small>{new Date(h.at).toLocaleString()}</small>
                </div>
              ))}

              {!history.length && <p>No practice history yet.</p>}
            </div>
          </div>
        </>}

        {page === 'study' && (
          <div className="studywrap">
            {!completed ? (
              <>
                <div className="studyhead">
                  <button className="light" onClick={() => window.history.back()}>
                    <ArrowLeft size={16} /> Sections
                  </button>

                  <b>{book} · {section}</b>
                  <span>{deck.length ? index + 1 : 0}/{deck.length}</span>
                </div>

                <div className="bar">
                  <i style={{
                    width: (deck.length ? (index + 1) / deck.length * 100 : 0) + '%'
                  }} />
                </div>

                {shuffle && <span className="tag">SHUFFLED ORDER</span>}
                {isReviewingMissed && <span className="tag review-tag">REVIEWING MISSED WORDS</span>}

                {current ? (
                  <>
                    <div
                      className={'flashcard ' + (flipped ? 'flipped' : '')}
                      onTouchStart={e => {
                        touchStart.current = e.touches[0].clientX;
                      }}
                      onTouchEnd={e => {
                        if (touchStart.current == null) return;

                        const dx = e.changedTouches[0].clientX - touchStart.current;

                        if (Math.abs(dx) > 65) {
                          dx < 0 ? next() : prev();
                        }

                        touchStart.current = null;
                      }}
                      onClick={() => setFlipped(v => !v)}
                    >
                      {!flipped ? (
                        <>
                          <span className="eyebrow">FRONT OF CARD</span>
                          <h2>{current.word}</h2>
                          <small>Tap card to flip · Swipe to navigate</small>
                        </>
                      ) : (
                        <>
                          <span className="eyebrow">BACK OF CARD</span>

                          {current.back_image_url ? (
                            <img
                              className="backimg"
                              src={current.back_image_url}
                              alt={`${current.word} flashcard back`}
                            />
                          ) : (
                            <div className="samplemeaning">
                              <h3>{current.word}</h3>
                              <p>
                                {current.meaning || 'Your uploaded back-side image will appear here.'}
                              </p>
                              {current.example && <i>{current.example}</i>}
                            </div>
                          )}

                          <small>Tap card to return</small>
                        </>
                      )}
                    </div>

                    {!flipped && (
                      <div className="listen-row">
                        <button
                          type="button"
                          className="listen"
                          onClick={e => {
                            e.preventDefault();
                            e.stopPropagation();
                            speak();
                          }}
                        >
                          <Volume2 /> Listen Pronunciation
                        </button>

                        <small>American pronunciation preferred</small>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="flashcard">
                    <h2>No cards in this section</h2>
                  </div>
                )}

                <div className="cardactions">
                  <button
                    className="amber"
                    disabled={!current}
                    onClick={() => mark('again')}
                  >
                    <RotateCcw /> Study Again
                  </button>

                  <button
                    className="light"
                    disabled={!current || index === 0}
                    onClick={prev}
                  >
                    <ChevronLeft /> Previous
                  </button>

                  <button
                    className="light"
                    disabled={!current}
                    onClick={next}
                  >
                    {index >= deck.length - 1 ? 'Finish' : 'Next'}
                    <ChevronRight />
                  </button>

                  <button
                    className="green"
                    disabled={!current}
                    onClick={() => mark('mastered')}
                  >
                    <Check /> Learned
                  </button>
                </div>

                <div className="center">
                  <button
                    className="link"
                    onClick={() => current && toggleBookmark(current.id)}
                  >
                    <Bookmark size={16} />
                    {isBookmarked(current?.id) ? ' Bookmarked' : ' Bookmark'}
                  </button>

                  <button
                    className="link"
                    onClick={shuffleCurrentDeck}
                    disabled={!current}
                  >
                    <Shuffle size={16} /> Shuffle this section
                  </button>
                </div>
              </>
            ) : (
              <div className="completion-card">
                <div className="completion-icon">
                  <CheckCircle2 size={48} />
                </div>

                <span className="eyebrow">PRACTICE COMPLETED</span>
                <h2>{isReviewingMissed ? 'Review Completed!' : 'Great Work!'}</h2>
                <p className="completion-subtitle">
                  You have completed <b>{originalDeck.length}</b> words in this practice session.
                </p>

                <div className="completion-stats">
                  <div className="completion-stat learned-stat">
                    <Check size={21} />
                    <strong>{completionCounts.learned}</strong>
                    <span>Learned</span>
                  </div>

                  <div className="completion-stat again-stat">
                    <RotateCcw size={21} />
                    <strong>{completionCounts.again}</strong>
                    <span>Study Again</span>
                  </div>

                  <div className="completion-stat skipped-stat">
                    <ChevronRight size={21} />
                    <strong>{completionCounts.skipped}</strong>
                    <span>Skipped</span>
                  </div>
                </div>

                <div className="completion-review">
                  <div>
                    <BookOpenCheck size={20} />
                    <div>
                      <b>Review missed words</b>
                      <small>
                        {missedCards.length} words need another look
                      </small>
                    </div>
                  </div>

                  <button
                    className="primary"
                    onClick={reviewMissedWords}
                    disabled={!missedCards.length}
                  >
                    Review Now
                  </button>
                </div>

                <div className="completion-actions">
                  <button className="green" onClick={restartPractice}>
                    <RotateCcw size={17} /> Restart Practice
                  </button>

                  <button className="light" onClick={backToSections}>
                    <ArrowLeft size={17} /> Back to Sections
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {page === 'custom' && (
          <div className="panel">
            <h3>Custom Practice Sections</h3>

            <p>
              Bookmarked words দিয়ে নিজের মতো Practice Section তৈরি করুন।
              প্রতিটি Section-এ ১০, ১৫ অথবা ২৫টি শব্দ নেয়া যাবে।
              শেষের দিকে কম শব্দ থাকলেও সেগুলো দিয়ে Section তৈরি হবে।
            </p>

            <div className="custom-available">
              <span>Available Bookmarks</span>
              <strong>{availableBookmarkCount}</strong>
            </div>

            <form className="custom-create-form" onSubmit={createCustom}>
              <label>
                Custom Section Name
                <input
                  type="text"
                  value={customName}
                  onChange={e => setCustomName(e.target.value)}
                  placeholder="যেমন: Difficult Words"
                  maxLength={60}
                  required
                />
              </label>

              <label>
                Words per Section
                <select
                  value={customWordCount}
                  onChange={e => setCustomWordCount(e.target.value)}
                >
                  <option value="10">10 Words</option>
                  <option value="15">15 Words</option>
                  <option value="25">25 Words</option>
                </select>
              </label>

              <button
                className="primary"
                type="submit"
                disabled={busy || availableBookmarkCount === 0}
              >
                <Plus size={16} />
                {busy ? 'Creating…' : 'Create Custom Section'}
              </button>

              {availableBookmarkCount === 0 && (
                <small className="custom-help">
                  নতুন Section তৈরির জন্য কোনো Available Bookmark নেই।
                </small>
              )}
            </form>

            {custom.map(s => (
              <div className="panel custom-section" key={s.id}>
                <div className="bookrow">
                  <div className="custom-section-info" style={{ flex: 1, minWidth: 0 }}>
                    {sameId(editingCustomId, s.id) ? (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, width: '100%' }}>
                        <input
                          type="text"
                          value={editingCustomName}
                          onChange={e => setEditingCustomName(e.target.value)}
                          maxLength={60}
                          autoFocus
                          aria-label="Custom Section name"
                          style={{ flex: '1 1 180px', minWidth: 0 }}
                        />
                        <button
                          type="button"
                          className="primary"
                          disabled={busy || !editingCustomName.trim()}
                          onClick={() => renameCustomSection(s.id)}
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          className="light"
                          disabled={busy}
                          onClick={cancelRenameCustomSection}
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <b>{s.name}</b>
                    )}
                    <small>
                      {(s.custom_section_cards || []).length} words
                    </small>
                  </div>

                  <div className="custom-section-actions">
                    <button
                      onClick={() => startStudy(book, s.id, 'custom')}
                      disabled={sameId(editingCustomId, s.id)}
                    >
                      Practice
                    </button>

                    <button
                      type="button"
                      className="light"
                      onClick={() => toggleCustomSection(s.id)}
                      aria-expanded={expandedCustomSections.some(id => sameId(id, s.id))}
                    >
                      {expandedCustomSections.some(id => sameId(id, s.id)) ? 'Hide words' : 'Show words'}
                    </button>

                    <button
                      type="button"
                      className="light"
                      onClick={() => startRenameCustomSection(s)}
                      disabled={busy || sameId(editingCustomId, s.id)}
                    >
                      Edit name
                    </button>

                    <button
                      className="light"
                      onClick={() => deleteCustomSection(s.id)}
                      disabled={busy}
                    >
                      Delete section
                    </button>
                  </div>
                </div>

                {expandedCustomSections.some(id => sameId(id, s.id)) && (s.custom_section_cards || [])
                  .slice()
                  .sort((a, b) => (a.position || 0) - (b.position || 0))
                  .map(link => {
                    const card = allCards.find(
                      c => sameId(c.id, link.card_id)
                    );

                    return (
                      <div className="bookrow custom-word-row" key={link.card_id}>
                        <span>{card?.word || link.card_id}</span>

                        <button
                          className="light"
                          onClick={() => removeCustomCard(s.id, link.card_id)}
                        >
                          <Trash2 size={14} /> Remove
                        </button>
                      </div>
                    );
                  })}
              </div>
            ))}

            {!custom.length && (
              <p className="empty-note">
                এখনো কোনো Custom Section তৈরি করা হয়নি
              </p>
            )}
          </div>
        )}

        {page === 'admin' && isAdmin && <>
          <div className="panel">
            <h3>Section & Flashcard Management</h3>

            <p>
              Book নির্বাচন করে Section বেছে নে। এরপর Section-এর নাম, Book এবং
              প্রতিটি Flashcard-এর শব্দ ও ছবি পরিবর্তন করতে পারবি।
            </p>

            <div className="uploadform">
              <label>
                Select Book
                <select
                  value={manageBook}
                  disabled={busy}
                  onChange={e => {
                    setManageBook(e.target.value);
                    setManageSection('');
                  }}
                >
                  {availableBooks.map(b => (
                    <option key={b} value={b}>{b}</option>
                  ))}
                </select>
              </label>

              <label>
                Select Section
                <select
                  value={manageSection}
                  disabled={busy || !managedSections.length}
                  onChange={e => setManageSection(e.target.value)}
                >
                  {!managedSections.length && (
                    <option value="">No sections available</option>
                  )}

                  {managedSections.map(s => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </label>
            </div>

            {manageSection && <>
              <div className="panel nested-panel">
                <h3>Rename Section</h3>

                <label>
                  New Section Name
                  <input
                    value={renameValue}
                    disabled={busy}
                    onChange={e => setRenameValue(e.target.value)}
                    placeholder="Enter new section name"
                  />
                </label>

                <button
                  className="primary"
                  type="button"
                  disabled={
                    busy ||
                    !renameValue.trim() ||
                    renameValue.trim() === manageSection
                  }
                  onClick={renameManagedSection}
                >
                  Rename Section
                </button>
              </div>

              <div className="panel nested-panel">
                <h3>Move Section to Another Book</h3>

                <label>
                  Destination Book
                  <select
                    value={moveBook}
                    disabled={busy}
                    onChange={e => setMoveBook(e.target.value)}
                  >
                    {availableBooks
                      .filter(b => b !== manageBook)
                      .map(b => (
                        <option key={b} value={b}>{b}</option>
                      ))}
                  </select>
                </label>

                <button
                  type="button"
                  className="primary"
                  disabled={busy || !moveBook || moveBook === manageBook}
                  onClick={moveManagedSection}
                >
                  Move Entire Section
                </button>
              </div>

              <div className="panel nested-panel">
                <h3>Delete Entire Section</h3>

                <p>
                  এই Section-এর সব Flashcard Delete হবে। অন্য Section-এ ব্যবহৃত
                  ছবি Delete করা হবে না।
                </p>

                <button
                  type="button"
                  className="amber"
                  disabled={busy}
                  onClick={deleteManagedSection}
                >
                  <Trash2 size={16} /> Delete Section
                </button>
              </div>

              <div className="managed-card-list">
                <h3>{manageBook} · {manageSection}</h3>
                <p>{managedCards.length} Flashcards</p>

                {managedCards.map(card => (
                  <div key={card.id} className="panel managed-card">
                    <div className="bookrow">
                      <b>Flashcard</b>
                      <small>{card.id}</small>
                    </div>

                    {card.back_image_url ? (
                      <img
                        src={card.back_image_url}
                        alt={`${card.word} back`}
                        className="managed-image"
                      />
                    ) : (
                      <p>No image uploaded for this card.</p>
                    )}

                    <label>
                      Word
                      <input
                        value={managedEdits[card.id] ?? card.word}
                        disabled={busy}
                        onChange={e => changeManagedWord(card.id, e.target.value)}
                      />
                    </label>

                    <label>
                      Replace Back-side Image
                      <input
                        type="file"
                        accept="image/*"
                        disabled={busy}
                        onChange={e => changeManagedFile(
                          card.id,
                          e.target.files?.[0] || null
                        )}
                      />

                      {managedFiles[card.id] && (
                        <small>Selected: {managedFiles[card.id].name}</small>
                      )}
                    </label>

                    <button
                      type="button"
                      className="primary"
                      disabled={busy}
                      onClick={() => saveManagedCard(card)}
                    >
                      {busy ? 'Saving…' : 'Save Flashcard'}
                    </button>
                  </div>
                ))}
              </div>
            </>}

            {!managedSections.length && (
              <p className="empty-note">
                এই Book-এ এখনো কোনো Section নেই
              </p>
            )}
          </div>

          <div className="panel admin-upload">
            <h3>Bulk upload · Up to 25 cards</h3>

            <p>
              শুধু Back-side image আপলোড কর। OCR ছবির লেখা থেকে শব্দ বের করবে।
              Save করার আগে শনাক্ত শব্দগুলো মিলিয়ে নে।
            </p>

            <form onSubmit={addBatch} className="uploadform">
              <label>
                Book
                <select
                  value={targetBook}
                  onChange={e => setTargetBook(e.target.value)}
                >
                  <option>Word Smart 1</option>
                  <option>Word Smart 2</option>
                </select>
              </label>

              <label>
                Section
                <input
                  value={targetSection}
                  onChange={e => setTargetSection(e.target.value)}
                />
              </label>

              <label>
                Back-side images
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  disabled={busy}
                  onChange={e => readImages(e.target.files)}
                />

                <small>
                  {ocrItems.length} images selected · Maximum 25
                </small>
              </label>

              {ocrStatus && <p>{ocrStatus}</p>}

              {ocrItems.length > 0 && (
                <div className="previewgrid">
                  {ocrItems.map((item, i) => (
                    <div key={item.id}>
                      <img src={item.preview} alt={`Image ${i + 1}`} />
                      <small>Image {i + 1} · Detected word</small>

                      <input
                        value={item.word}
                        onChange={e => changeWord(item.id, e.target.value)}
                        placeholder="OCR could not detect; type it here"
                      />

                      <button
                        type="button"
                        className="light"
                        onClick={() => removeImage(item.id)}
                      >
                        <Trash2 size={14} /> Remove
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <button
                className="primary"
                disabled={busy || !ocrItems.length}
              >
                <Upload />
                {busy ? 'Processing…' : 'Save batch'}
              </button>
            </form>
          </div>
        </>}

        <footer className="site-footer">
          <div>Developed by: Jahin Sadman Alvee</div>
          <div>© 2026 · All rights reserved</div>
        </footer>
      </main>
    </div>
  );
}

function Stat({ label, value }) {
  return (
    <div className="stat">
      <small>{label}</small>
      <b>{value}</b>
    </div>
  );
}

function Legend({ color, label, value }) {
  return (
    <div className="legendrow">
      <i style={{ background: color }} />
      <div>
        <b>{label}</b>
        <small>{value}</small>
      </div>
    </div>
  );
}

createRoot(document.getElementById('root')).render(<App />);
