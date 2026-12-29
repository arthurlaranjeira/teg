import { useEffect, useMemo, useRef, useState } from "react";
import {
  onAuthStateChanged,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
} from "firebase/auth";
import { doc, onSnapshot, setDoc } from "firebase/firestore";
import {
  auth,
  db,
  googleProvider,
} from "./firebase";
import {
  CalendarDays, Check, ChevronLeft, ChevronRight, Circle,
  Clock3, Inbox, LayoutDashboard, ListChecks, LogOut,
  MapPin, Plus, Search, Settings, Sparkles, X,
  ArrowRight, RefreshCw, BookOpen, Eye, EyeOff,
  GraduationCap, Music, Theater, SlidersHorizontal,
  Volume2, VolumeX, Play, Pause, Trash2, Printer,
} from "lucide-react";
import "./styles/global.css";

const COLORS = [
  { name: "Azul", value: "#5279c7" },
  { name: "Verde", value: "#24845a" },
  { name: "Amarelo", value: "#d7a51f" },
  { name: "Vermelho", value: "#d64b42" },
  { name: "Laranja", value: "#e58232" },
  { name: "Roxo", value: "#8264b5" },
  { name: "Turquesa", value: "#2799a0" },
  { name: "Rosa", value: "#d66b91" },
  { name: "Cinza", value: "#818994" },
];

const WEEKDAYS = [
  { id: 1, label: "Segunda" },
  { id: 2, label: "Terça" },
  { id: 3, label: "Quarta" },
  { id: 4, label: "Quinta" },
  { id: 5, label: "Sexta" },
  { id: 6, label: "Sábado" },
  { id: 0, label: "Domingo" },
];

const todayKey = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

const addDaysKey = (days) => {
  const date = parseDate(todayKey());
  date.setDate(date.getDate() + days);
  return dateKey(date);
};

const dateKey = (date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

const parseDate = (value) => {
  if (!value) return new Date();
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
};

const formatDate = (value) =>
  value
    ? parseDate(value).toLocaleDateString("pt-BR", {
        day: "numeric",
        month: "long",
      })
    : "Sem data";

const formatLongDate = (date) =>
  date.toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

const formatMonth = (date) =>
  date.toLocaleDateString("pt-BR", {
    month: "long",
    year: "numeric",
  });

const newItem = (date = todayKey()) => ({
  id: crypto.randomUUID(),
  title: "",
  type: "task",
  date,
  time: "",
  description: "",
  location: "",
  directions: "",
  color: COLORS[0].value,
  done: false,
  createdAt: new Date().toISOString(),
});

const newLesson = () => ({
  id: crypto.randomUUID(),
  title: "",
  days: [1],
  start: "15:00",
  end: "16:00",
  location: "",
  color: COLORS[0].value,
  active: true,
  visible: true,
});

function App() {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [items, setItems] = useState([]);
  const [lessons, setLessons] = useState([]);
  const [onboardingDone, setOnboardingDone] = useState(false);
  const [dataLoading, setDataLoading] = useState(false);

  const [page, setPage] = useState("home");
  const [selectedDate, setSelectedDate] = useState(todayKey());
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState(null);
  const [lessonModal, setLessonModal] = useState(null);

  const [intro, setIntro] = useState(false);
  const [introFinished, setIntroFinished] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);

  const [clock, setClock] = useState(new Date());
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [printConfig, setPrintConfig] = useState(null);
  const introAudioRef = useRef(null);

  // Reproduz a abertura uma única vez; não reinicia nem entra em looping.
  const playIntroSound = () => {
    if (!soundEnabled) return;

    try {
      const currentAudio = introAudioRef.current;
      if (currentAudio && !currentAudio.paused && !currentAudio.ended) {
        return; // já está tocando: não reiniciar por chamadas repetidas
      }

      if (currentAudio) {
        currentAudio.pause();
        currentAudio.currentTime = 0;
      }

      const base = import.meta.env.BASE_URL || "/";
      const audioPath = `${base.endsWith("/") ? base : `${base}/`}sounds/teg-intro.mp3`;
      const audio = new Audio(audioPath);
      audio.preload = "auto";
      audio.loop = false;
      audio.volume = 0.5;
      audio.onerror = () => console.error(`Não foi possível carregar o áudio: ${audioPath}. Verifique public/sounds/teg-intro.mp3.`);
      introAudioRef.current = audio;

      const playback = audio.play();
      if (playback && typeof playback.catch === "function") {
        playback.catch((error) => console.warn("O navegador bloqueou a reprodução do áudio do Teg.", error));
      }
    } catch (error) {
      console.error("Falha ao iniciar o áudio do Teg.", error);
    }
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthLoading(false);

      if (currentUser) {
        setIntro(true);
        setIntroFinished(false);
      }
    });

    return unsubscribe;
  }, []);

  useEffect(() => {
    const interval = setInterval(() => setClock(new Date()), 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!user) {
      setItems([]);
      setLessons([]);
      setOnboardingDone(false);
      return;
    }

    setDataLoading(true);
    const reference = doc(db, "users", user.uid, "app", "data");

    const unsubscribe = onSnapshot(
      reference,
      (snapshot) => {
        if (snapshot.exists()) {
          const data = snapshot.data();
          setItems(Array.isArray(data.items) ? data.items : []);
          setLessons(Array.isArray(data.lessons) ? data.lessons : []);
          setOnboardingDone(data.onboardingDone === true);

          if (
            data.onboardingDone !== true &&
            (!Array.isArray(data.lessons) || data.lessons.length === 0)
          ) {
            setShowOnboarding(true);
          }
        } else {
          setItems([]);
          setLessons([]);
          setOnboardingDone(false);
          setShowOnboarding(true);
        }

        setDataLoading(false);
      },
      (error) => {
        console.error(error);
        setDataLoading(false);
      }
    );

    return unsubscribe;
  }, [user]);

  useEffect(() => {
    if (!intro) return;
    const timeout = setTimeout(() => {
      setIntro(false);
      setIntroFinished(true);
    }, 2500);
    return () => clearTimeout(timeout);
  }, [intro]);

  const saveData = async (next = {}) => {
    if (!user) return;

    const reference = doc(db, "users", user.uid, "app", "data");

    await setDoc(
      reference,
      {
        items,
        lessons,
        onboardingDone,
        updatedAt: new Date().toISOString(),
        ...next,
      },
      { merge: true }
    );
  };

  const saveItems = async (nextItems) => {
    setItems(nextItems);
    await saveData({ items: nextItems });
  };

  const saveLessons = async (nextLessons, done = onboardingDone) => {
    setLessons(nextLessons);
    setOnboardingDone(done);
    await saveData({
      lessons: nextLessons,
      onboardingDone: done,
    });
  };

  const addOrUpdateItem = async (item) => {
    const exists = items.some((current) => current.id === item.id);

    const nextItems = exists
      ? items.map((current) => current.id === item.id ? item : current)
      : [...items, item];

    await saveItems(nextItems);
    setModal(null);
  };

  const deleteItem = async (id) => {
    await saveItems(items.filter((item) => item.id !== id));
    setModal(null);
  };

  const toggleDone = async (id) => {
    await saveItems(
      items.map((item) =>
        item.id === id ? { ...item, done: !item.done } : item
      )
    );
  };

  const toggleLessonVisibility = async (id) => {
    const next = lessons.map((lesson) =>
      lesson.id === id
        ? { ...lesson, visible: !lesson.visible }
        : lesson
    );
    await saveLessons(next);
  };

  const toggleLessonActive = async (id) => {
    const next = lessons.map((lesson) =>
      lesson.id === id
        ? { ...lesson, active: !lesson.active }
        : lesson
    );
    await saveLessons(next);
  };

  const filteredItems = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return items;

    return items.filter((item) =>
      [item.title, item.description, item.location, item.directions]
        .filter(Boolean)
        .some((value) => value.toLowerCase().includes(term))
    );
  }, [items, search]);

  const pendingItems = filteredItems.filter((item) => !item.done);
  const sortByTime = (list) => [...list].sort((a, b) => (a.time || "").localeCompare(b.time || ""));
  const tomorrowKey = addDaysKey(1);
  const twoDaysKey = addDaysKey(2);
  const oneWeekKey = addDaysKey(7);
  const tomorrowItems = sortByTime(pendingItems.filter((item) => item.date === tomorrowKey));
  const twoDaysItems = sortByTime(pendingItems.filter((item) => item.date === twoDaysKey));
  const oneWeekItems = sortByTime(pendingItems.filter((item) => item.date === oneWeekKey));
  const reviewEndDate = addDaysKey(15);
  const upcomingItems = pendingItems
    .filter((item) => item.date && item.date >= todayKey() && item.date <= reviewEndDate)
    .sort((a, b) => a.date.localeCompare(b.date) || (a.time || "").localeCompare(b.time || ""));
  const inboxItems = pendingItems.filter((item) => !item.date);

  const handleGoogleLogin = async () => {
    playIntroSound();
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      alert(error.message);
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
    setPage("home");
  };

  const finishOnboarding = async (nextLessons) => {
    await saveLessons(nextLessons, true);
    setShowOnboarding(false);
    setPage("home");
  };

  if (authLoading) {
    return <div className="loading-screen"><div className="loading-mark">Teg</div></div>;
  }

  if (!user) {
    return <AuthScreen onGoogle={handleGoogleLogin} onStartSound={playIntroSound} />;
  }

  return (
    <>
      {intro && <IntroScreen />}

      <div
        className={`app-shell ${introFinished ? "app-entered" : ""}`}
        style={{ opacity: 1, visibility: "visible" }}
      >
        <aside className="sidebar">
          <div className="brand">
            <div className="brand-mark">T</div>
            <span>Teg</span>
          </div>

          <div className="sidebar-label">SEU ESPAÇO</div>

          <nav className="navigation">
            <NavButton active={page === "home"} icon={<LayoutDashboard size={18} />} label="Visão geral" onClick={() => setPage("home")} />
            <NavButton active={page === "inbox"} icon={<Inbox size={18} />} label="Entrada" count={inboxItems.length} onClick={() => setPage("inbox")} />
            <NavButton active={page === "calendar"} icon={<CalendarDays size={18} />} label="Calendário" onClick={() => setPage("calendar")} />
            <NavButton active={page === "lessons"} icon={<GraduationCap size={18} />} label="Aulas" count={lessons.length} onClick={() => setPage("lessons")} />
            <NavButton active={page === "review"} icon={<RefreshCw size={18} />} label="Revisão" onClick={() => setPage("review")} />
          </nav>

          <div className="sidebar-bottom">
            <div className="sidebar-user">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt=""
                  referrerPolicy="no-referrer"
                  onError={(event) => {
                    event.currentTarget.style.display = "none";
                  }}
                />
              ) : (
                <div className="user-initial">
                  {(user.displayName || user.email || "T").charAt(0).toUpperCase()}
                </div>
              )}

              <div className="user-info">
                <strong>{user.displayName || "Meu espaço"}</strong>
                <span>{user.email}</span>
              </div>

              <button className="icon-button" onClick={handleLogout} title="Sair">
                <LogOut size={17} />
              </button>
            </div>
          </div>
        </aside>

        <main className="main-area">
          <header className="topbar">
            <div className="topbar-left">
              <span className="topbar-date">{formatLongDate(clock)}</span>
            </div>

            <div className="topbar-right">
              <div className="digital-clock">
                <Clock3 size={15} />
                <span>
                  {clock.toLocaleTimeString("pt-BR", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>

              <button
                className="icon-button"
                title={soundEnabled ? "Desativar som" : "Ativar som"}
                onClick={() => setSoundEnabled(!soundEnabled)}
              >
                {soundEnabled ? <Volume2 size={17} /> : <VolumeX size={17} />}
              </button>

              <button className="primary-button" onClick={() => setModal(newItem())}>
                <Plus size={17} />
                <span>Adicionar</span>
              </button>
            </div>
          </header>

          <div className="content-area">
            <div className="content-toolbar">
              <div className="search-box">
                <Search size={17} />
                <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar no Teg..." />
                {search && <button onClick={() => setSearch("")}><X size={15} /></button>}
              </div>
            </div>

            {dataLoading && (
              <div className="sync-indicator"><span className="sync-dot" /> Sincronizando</div>
            )}

            {page === "home" && (
              <Dashboard
                user={user}
                tomorrowItems={tomorrowItems}
                twoDaysItems={twoDaysItems}
                oneWeekItems={oneWeekItems}
                lessons={lessons.filter((lesson) => lesson.active && lesson.visible)}
                onAdd={(date) => setModal(newItem(date || todayKey()))}
                onEdit={(item) => setModal({ ...item })}
                onReview={() => setPage("review")}
                onCalendar={() => setPage("calendar")}
              />
            )}

            {page === "inbox" && (
              <ItemList
                title="Entrada"
                subtitle="Ideias e tarefas que ainda precisam de um lugar."
                items={inboxItems}
                onEdit={(item) => setModal({ ...item })}
                onToggle={toggleDone}
                onAdd={() => setModal(newItem())}
              />
            )}

            {page === "calendar" && (
              <CalendarPage
                items={filteredItems}
                lessons={lessons}
                selectedDate={selectedDate}
                setSelectedDate={setSelectedDate}
                onEdit={(item) => setModal({ ...item })}
                onToggle={toggleDone}
                onAdd={(date) => setModal(newItem(date || selectedDate))}
                onToggleLesson={toggleLessonVisibility}
                onPrint={(mode, referenceDate) => setPrintConfig({ mode, referenceDate })}
              />
            )}

            {page === "lessons" && (
              <LessonsPage
                lessons={lessons}
                onAdd={() => setLessonModal(newLesson())}
                onEdit={(lesson) => setLessonModal({ ...lesson })}
                onToggleActive={toggleLessonActive}
                onToggleVisible={toggleLessonVisibility}
                onDelete={async (id) => saveLessons(lessons.filter((lesson) => lesson.id !== id))}
                onSetup={() => setShowOnboarding(true)}
              />
            )}

            {page === "review" && (
              <ReviewPage
                items={upcomingItems}
                onEdit={(item) => setModal({ ...item })}
                onToggle={toggleDone}
                onBack={() => setPage("home")}
                onStart={playIntroSound}
              />
            )}
          </div>
        </main>
      </div>

      {modal && (
        <ItemModal
          item={modal}
          onClose={() => setModal(null)}
          onSave={addOrUpdateItem}
          onDelete={deleteItem}
        />
      )}

      {lessonModal && (
        <LessonModal
          lesson={lessonModal}
          onClose={() => setLessonModal(null)}
          onSave={async (lesson) => {
            const exists = lessons.some((current) => current.id === lesson.id);
            const next = exists
              ? lessons.map((current) => current.id === lesson.id ? lesson : current)
              : [...lessons, lesson];

            await saveLessons(next, true);
            setLessonModal(null);
          }}
        />
      )}

      {showOnboarding && (
        <Onboarding
          existingLessons={lessons}
          onClose={() => setShowOnboarding(false)}
          onFinish={finishOnboarding}
        />
      )}

      {printConfig && (
        <PrintableCalendar
          config={printConfig}
          items={items}
          lessons={lessons.filter((lesson) => lesson.active && lesson.visible)}
          onClose={() => setPrintConfig(null)}
        />
      )}
    </>
  );
}

function IntroScreen() {
  return (
    <div className="intro-screen">
      <div className="intro-landscape">
        <div className="intro-sun" />
        <div className="intro-cloud intro-cloud-a" />
        <div className="intro-cloud intro-cloud-b" />
        <div className="intro-hill intro-hill-a" />
        <div className="intro-hill intro-hill-b" />
        <div className="intro-hill intro-hill-c" />
      </div>

      <div className="intro-content">
        <div className="intro-name">Teg</div>
        <div className="intro-subtitle">um lugar para organizar o que importa</div>
        <div className="intro-loader"><span /></div>
      </div>
    </div>
  );
}

function NavButton({ active, icon, label, count, onClick }) {
  return (
    <button className={`nav-button ${active ? "active" : ""}`} onClick={onClick}>
      {icon}
      <span>{label}</span>
      {count > 0 && <small>{count}</small>}
    </button>
  );
}

function AuthScreen({ onGoogle, onStartSound }) {
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    setMessage("");
    setLoading(true);
    if (mode !== "reset") onStartSound?.();

    try {
      if (mode === "register") {
        await createUserWithEmailAndPassword(auth, email, password);
      } else if (mode === "reset") {
        await sendPasswordResetEmail(auth, email);
        setMessage("Enviamos um link de recuperação para seu e-mail.");
      } else {
        await signInWithEmailAndPassword(auth, email, password);
      }
    } catch (err) {
      const errors = {
        "auth/invalid-email": "Digite um e-mail válido.",
        "auth/user-not-found": "Não encontramos essa conta.",
        "auth/wrong-password": "Senha incorreta.",
        "auth/invalid-credential": "E-mail ou senha incorretos.",
        "auth/email-already-in-use": "Esse e-mail já possui uma conta.",
        "auth/weak-password": "A senha precisa ter pelo menos 6 caracteres.",
        "auth/too-many-requests": "Muitas tentativas. Aguarde um pouco.",
      };
      setError(errors[err.code] || "Não foi possível entrar. Tente novamente.");
    }

    setLoading(false);
  };

  return (
    <div className="auth-screen">
      <div className="auth-card">
        <div className="auth-brand"><span className="brand-mark">T</span><span>Teg</span></div>

        <div className="auth-heading">
          <div className="auth-eyebrow"><Sparkles size={14} /> SEU ESPAÇO PESSOAL</div>
          <h1>
            {mode === "login" ? "Que bom ter você de volta." : mode === "register" ? "Vamos começar." : "Vamos recuperar seu acesso."}
          </h1>
          <p>
            {mode === "login" ? "Entre para encontrar tudo o que você organizou." : mode === "register" ? "Crie seu espaço e comece a organizar suas ideias." : "Enviaremos um link para redefinir sua senha."}
          </p>
        </div>

        <form className="auth-form" onSubmit={submit}>
          <label>
            E-mail
            <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="seu@email.com" autoComplete="email" required />
          </label>

          {mode !== "reset" && (
            <label>
              Senha
              <div className="password-field">
                <input type={showPassword ? "text" : "password"} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Sua senha" autoComplete={mode === "register" ? "new-password" : "current-password"} minLength={6} required />
                <button type="button" onClick={() => setShowPassword(!showPassword)}>
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </label>
          )}

          {error && <div className="auth-error">{error}</div>}
          {message && <div className="auth-success">{message}</div>}

          {mode === "login" && <button type="button" className="forgot-password" onClick={() => setMode("reset")}>Esqueci minha senha</button>}

          <button className="auth-submit" disabled={loading}>
            {loading ? "Aguarde..." : mode === "login" ? "Entrar" : mode === "register" ? "Criar conta" : "Enviar link"}
            {!loading && <ArrowRight size={17} />}
          </button>
        </form>

        <div className="auth-divider"><span /> ou <span /></div>

        <button className="google-button" onClick={onGoogle}>
          <GoogleIcon /> Continuar com Google
        </button>

        <div className="auth-switch">
          {mode === "login" && <>Ainda não tem conta? <button onClick={() => setMode("register")}>Criar conta</button></>}
          {mode === "register" && <>Já tem uma conta? <button onClick={() => setMode("login")}>Entrar</button></>}
          {mode === "reset" && <button onClick={() => setMode("login")}>Voltar para o login</button>}
        </div>

        <div className="auth-footer">Um lugar para organizar o que importa.</div>
      </div>
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48">
      <path fill="#4285F4" d="M43.6 24.5c0-1.5-.1-3-.4-4.4H24v8.3h11a9.4 9.4 0 0 1-4.1 6.2v5.1h6.7c3.9-3.6 6-8.9 6-15.2z" />
      <path fill="#34A853" d="M24 44c5.5 0 10.2-1.8 13.6-4.9l-6.7-5.1c-1.8 1.2-4.1 2-6.9 2-5.3 0-9.8-3.6-11.4-8.4H5.7v5.3C9.1 39.5 16 44 24 44z" />
      <path fill="#FBBC05" d="M12.6 27.6a12 12 0 0 1 0-7.2v-5.3H5.7a20 20 0 0 0 0 17.8z" />
      <path fill="#EA4335" d="M24 12c3 0 5.7 1 7.8 3.1l5.9-5.9C34.1 5.8 29.4 4 24 4 16 4 9.1 8.5 5.7 15.1l6.9 5.3C14.2 15.6 18.7 12 24 12z" />
    </svg>
  );
}

function Dashboard({ user, tomorrowItems, twoDaysItems, oneWeekItems, lessons, onAdd, onEdit, onReview, onCalendar }) {
  const buckets = [
    { key: addDaysKey(1), title: "Para amanhã", items: tomorrowItems },
    { key: addDaysKey(2), title: "Daqui a dois dias", items: twoDaysItems },
    { key: addDaysKey(7), title: "Daqui a uma semana", items: oneWeekItems },
  ];

  return (
    <div className="page-content page-enter">
      <section className="welcome-section">
        <div>
          <div className="eyebrow">SEU DIA, NO SEU RITMO</div>
          <h1>Olá, {user.displayName?.split(" ")[0] || "por aqui"}.</h1>
          <p>Um olhar simples sobre o que está chegando.</p>
        </div>
        <div className="welcome-illustration">
          <div className="illustration-sun" />
          <div className="illustration-cloud cloud-one" />
          <div className="illustration-cloud cloud-two" />
          <div className="illustration-hill hill-one" />
          <div className="illustration-hill hill-two" />
        </div>
      </section>

      <style>{`
        .teg-agenda-grid { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:16px; margin-top:22px; }
        .teg-agenda-card { min-width:0; min-height:250px; padding:20px; border:1px solid var(--border-color, #e8e8e5); border-radius:18px; background:var(--panel-bg, #fff); box-shadow:0 5px 20px rgba(25,35,45,.035); }
        .teg-agenda-card-head { padding-bottom:15px; margin-bottom:12px; border-bottom:1px solid var(--border-color, #ecece8); }
        .teg-agenda-card-head h2 { margin:0; font-size:17px; font-weight:650; }
        .teg-agenda-card-head p { margin:5px 0 0; color:var(--muted-text, #858b91); font-size:12px; }
        .teg-agenda-entry { display:flex; align-items:flex-start; gap:10px; padding:11px 0; border-bottom:1px solid rgba(120,130,140,.12); }
        .teg-agenda-entry:last-child { border-bottom:0; }
        .teg-agenda-dot { flex:0 0 8px; width:8px; height:8px; margin-top:6px; border-radius:50%; }
        .teg-agenda-entry-main { min-width:0; flex:1; }
        .teg-agenda-entry-title { display:block; width:100%; padding:0; border:0; background:none; color:inherit; text-align:left; font:inherit; font-size:13px; font-weight:600; cursor:pointer; overflow-wrap:anywhere; }
        .teg-agenda-entry-meta { display:flex; flex-wrap:wrap; gap:8px; margin-top:5px; color:var(--muted-text, #858b91); font-size:11px; }
        .teg-agenda-kind { display:inline-block; margin-top:6px; padding:3px 7px; border-radius:5px; background:rgba(90,110,130,.08); color:var(--muted-text, #737b83); font-size:9px; letter-spacing:.06em; text-transform:uppercase; }
        .teg-agenda-empty { padding:24px 4px; color:var(--muted-text, #92979c); font-size:12px; line-height:1.6; }
        .teg-agenda-add { display:flex; align-items:center; gap:6px; margin-top:12px; padding:0; border:0; background:none; color:var(--accent, #5279c7); font:inherit; font-size:12px; cursor:pointer; }
        @media (max-width: 900px) { .teg-agenda-grid { grid-template-columns:1fr; } .teg-agenda-card { min-height:0; } }
      `}</style>

      <section className="teg-agenda-grid" aria-label="Próximos compromissos">
        {buckets.map((bucket) => {
          const weekday = parseDate(bucket.key).toLocaleDateString("pt-BR", { weekday: "long" });
          const dateLabel = parseDate(bucket.key).toLocaleDateString("pt-BR", { day: "numeric", month: "long" });
          const dayNumber = parseDate(bucket.key).getDay();
          const dayLessons = lessons
            .filter((lesson) => Array.isArray(lesson.days) && lesson.days.includes(dayNumber))
            .sort((a, b) => (a.start || "").localeCompare(b.start || ""));
          const hasAnything = bucket.items.length > 0 || dayLessons.length > 0;

          return (
            <section className="teg-agenda-card" key={bucket.key}>
              <div className="teg-agenda-card-head">
                <h2>{bucket.title}</h2>
                <p>{weekday}, {dateLabel}</p>
              </div>
              {!hasAnything ? (
                <div className="teg-agenda-empty">Nada programado para este dia. Um espaço livre também é bem-vindo.</div>
              ) : (
                <div>
                  {bucket.items.map((item) => (
                    <div className="teg-agenda-entry" key={item.id}>
                      <span className="teg-agenda-dot" style={{ background: item.color || "#5279c7" }} />
                      <div className="teg-agenda-entry-main">
                        <button className="teg-agenda-entry-title" onClick={() => onEdit(item)}>{item.title || "Sem título"}</button>
                        <div className="teg-agenda-entry-meta">
                          {item.time && <span>{item.time}</span>}
                          {item.location && <span>{item.location}</span>}
                        </div>
                        <span className="teg-agenda-kind">{item.type === "event" ? "Evento" : "Tarefa"}</span>
                      </div>
                    </div>
                  ))}
                  {dayLessons.map((lesson) => (
                    <div className="teg-agenda-entry" key={lesson.id}>
                      <span className="teg-agenda-dot" style={{ background: lesson.color || "#5279c7" }} />
                      <div className="teg-agenda-entry-main">
                        <span className="teg-agenda-entry-title" style={{ cursor: "default" }}>{lesson.title || "Aula"}</span>
                        <div className="teg-agenda-entry-meta">
                          <span>{lesson.start}–{lesson.end}</span>
                          {lesson.location && <span>{lesson.location}</span>}
                        </div>
                        <span className="teg-agenda-kind">Aula</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <button className="teg-agenda-add" onClick={() => onAddForDate(bucket.key, onAdd)}><Plus size={14} /> Adicionar neste dia</button>
            </section>
          );
        })}
      </section>

      <section className="review-banner">
        <div className="review-banner-icon"><RefreshCw size={21} /></div>
        <div><strong>Um momento para revisar.</strong><p>Veja seus próximos compromissos e reorganize o que precisar.</p></div>
        <button className="secondary-button" onClick={onReview}>Revisar <ArrowRight size={16} /></button>
      </section>
      <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 12 }}>
        <button className="text-button" onClick={onCalendar}>Abrir calendário <ArrowRight size={15} /></button>
      </div>
    </div>
  );
}

function onAddForDate(date, onAdd) {
  // O callback do dashboard abre o formulário padrão; a data é aplicada no seletor do calendário.
  onAdd(date);
}

function ItemList({ title, subtitle, items, onEdit, onToggle, onAdd }) {
  return (
    <div className="page-content page-enter">
      <div className="page-heading">
        <div><h1>{title}</h1><p>{subtitle}</p></div>
        <button className="primary-button" onClick={() => onAdd(selectedDate)}><Plus size={17} /> Adicionar</button>
      </div>
      <section className="panel">
        {items.length === 0 ? (
          <EmptyState title="Tudo em seu lugar." text="Não há itens pendentes nesta seção." icon={<Inbox size={20} />} action="Adicionar item" onClick={onAdd} />
        ) : (
          <div className="item-list">{items.map((item) => <ItemRow key={item.id} item={item} onEdit={onEdit} onToggle={onToggle} />)}</div>
        )}
      </section>
    </div>
  );
}

function ReviewPage({ items = [], onEdit, onToggle, onBack, onStart }) {
  const [started, setStarted] = useState(false);
  const today = todayKey();
  const tomorrow = addDaysKey(1);
  const day2 = addDaysKey(2);
  const day3 = addDaysKey(3);
  const day5 = addDaysKey(5);
  const day6 = addDaysKey(6);
  const day10 = addDaysKey(10);
  const day11 = addDaysKey(11);
  const day15 = addDaysKey(15);
  const groups = [
    { title: "Hoje", subtitle: "O que ainda está por acontecer", start: today, end: today },
    { title: "Para amanhã", subtitle: "A prioridade mais próxima", start: tomorrow, end: tomorrow },
    { title: "Daqui a dois dias", subtitle: "Prepare-se com antecedência", start: day2, end: day2 },
    { title: "Nos próximos 3 a 5 dias", subtitle: "O que começa a se aproximar", start: day3, end: day5 },
    { title: "Daqui a 6 a 10 dias", subtitle: "Planejamento da próxima semana", start: day6, end: day10 },
    { title: "Daqui a 11 a 15 dias", subtitle: "O horizonte seguinte", start: day11, end: day15 },
  ].map((group) => ({ ...group, items: items.filter((item) => item.date >= group.start && item.date <= group.end) }));
  const total = groups.reduce((sum, group) => sum + group.items.length, 0);

  if (!started) {
    return (
      <div className="intro-screen review-opening-screen" style={{ position: "fixed", inset: 0, zIndex: 1500, display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
        <style>{`
          .review-opening-screen .intro-content { position:relative; z-index:2; width:min(560px, calc(100% - 40px)); padding:28px; text-align:center; }
          .review-opening-screen .intro-name { font-size:clamp(42px, 7vw, 68px); }
          .review-opening-screen .review-opening-eyebrow { margin:24px 0 12px; font-size:10px; letter-spacing:.2em; opacity:.72; }
          .review-opening-screen .intro-subtitle { max-width:420px; margin:0 auto; line-height:1.7; }
          .review-opening-screen .review-start-button { display:inline-flex; align-items:center; justify-content:center; gap:10px; margin-top:30px; padding:14px 24px; border:1px solid rgba(255,255,255,.55); border-radius:999px; background:rgba(255,255,255,.18); color:inherit; font:inherit; cursor:pointer; backdrop-filter:blur(12px); transition:transform .22s ease, background .22s ease; }
          .review-opening-screen .review-start-button:hover { transform:translateY(-2px); background:rgba(255,255,255,.28); }
          .review-opening-screen .review-back-link { display:block; margin:17px auto 0; padding:8px; border:0; background:transparent; color:inherit; opacity:.72; font:inherit; font-size:12px; cursor:pointer; }
        `}</style>
        <div className="intro-landscape"><div className="intro-sun" /><div className="intro-cloud intro-cloud-a" /><div className="intro-cloud intro-cloud-b" /><div className="intro-hill intro-hill-a" /><div className="intro-hill intro-hill-b" /><div className="intro-hill intro-hill-c" /></div>
        <div className="intro-content">
          <div className="intro-name">Teg</div><div className="review-opening-eyebrow">UM MOMENTO PARA VOCÊ</div>
          <div className="intro-subtitle">Uma pausa para olhar os próximos 15 dias, organizar prioridades e abrir espaço para o que importa.</div>
          <button className="review-start-button" type="button" onClick={() => { try { onStart?.(); } catch (error) { console.error("Falha ao iniciar o áudio da revisão.", error); } setStarted(true); }}>Começar revisão <ArrowRight size={17} /></button>
          <button className="review-back-link" type="button" onClick={onBack}>Voltar para a visão geral</button>
        </div>
      </div>
    );
  }

  return (
    <div className="page-content page-enter" style={{ display:"block", position:"relative", width:"100%", minHeight:"calc(100vh - 150px)", maxWidth:1050, margin:"0 auto", padding:"28px 24px 48px", boxSizing:"border-box", opacity:1, visibility:"visible", color:"var(--text, #242424)", animation:"reviewSessionIn .55s ease both" }}>
      <style>{`
        @keyframes reviewSessionIn { from { opacity:0; transform:translateY(14px); } to { opacity:1; transform:translateY(0); } }
        .review-session-heading { margin:0 auto 34px; max-width:650px; text-align:center; }
        .review-session-heading h1 { margin:8px 0; font-size:clamp(28px,4vw,40px); }
        .review-session-heading p { margin:0; color:var(--muted-text,#858b91); line-height:1.65; }
        .review-priority-group { margin:0 0 30px; animation:reviewGroupIn .7s cubic-bezier(.2,.75,.25,1) both; }
        @keyframes reviewGroupIn { from { opacity:0; transform:translateY(18px); } to { opacity:1; transform:translateY(0); } }
        .review-priority-heading { display:flex; align-items:center; gap:14px; margin:0 0 12px; }
        .review-priority-heading h2 { margin:0; font-size:20px; }
        .review-priority-heading p { margin:4px 0 0; color:var(--muted-text,#858b91); font-size:12px; }
        .review-priority-count { display:grid; place-items:center; min-width:30px; height:30px; padding:0 8px; border-radius:10px; background:rgba(82,121,199,.11); color:#5279c7; font-size:12px; font-weight:700; }
        .review-session-card { display:flex; align-items:flex-start; gap:14px; padding:17px 18px; margin-bottom:10px; border:1px solid var(--border-color,#e8e8e5); border-radius:15px; background:var(--panel-bg,#fff); animation:reviewCardIn .55s ease both; }
        @keyframes reviewCardIn { from { opacity:0; transform:translateY(10px); } to { opacity:1; transform:translateY(0); } }
        .review-session-date { width:46px; flex:0 0 46px; text-align:center; padding:7px 0; border-radius:10px; background:rgba(82,121,199,.09); }
        .review-session-date strong { display:block; font-size:21px; line-height:1.1; }
        .review-session-date span { display:block; margin-top:4px; font-size:10px; text-transform:uppercase; color:var(--muted-text,#858b91); }
        .review-session-body { min-width:0; flex:1; }
        .review-session-body strong { display:block; font-size:14px; }
        .review-session-meta { display:flex; flex-wrap:wrap; gap:10px; margin-top:6px; color:var(--muted-text,#858b91); font-size:12px; }
        .review-session-description { margin:8px 0 0; color:var(--muted-text,#858b91); font-size:12px; line-height:1.5; }
        .review-session-actions { display:flex; gap:6px; }
        .review-session-actions button { width:34px; height:34px; display:grid; place-items:center; border:1px solid var(--border-color,#e8e8e5); border-radius:9px; background:transparent; color:inherit; cursor:pointer; }
        .review-priority-empty { padding:15px 18px; border:1px dashed var(--border-color,#e8e8e5); border-radius:14px; color:var(--muted-text,#858b91); font-size:13px; }
        @media(max-width:620px) { .review-session-card { gap:9px; padding:13px; } .review-session-actions { flex-direction:column; } }
      `}</style>
      <div className="review-session-heading"><div className="eyebrow">REVISÃO POR PRIORIDADE · 15 DIAS</div><h1>Vamos olhar com calma.</h1><p>{total} compromisso{total === 1 ? "" : "s"} pendente{total === 1 ? "" : "s"} nos próximos 15 dias. Primeiro o que está mais perto; depois, o que vem adiante.</p></div>
      {groups.map((group, groupIndex) => (
        <section className="review-priority-group" key={group.title} style={{ animationDelay:`${groupIndex * 110}ms` }}>
          <div className="review-priority-heading"><div style={{flex:1}}><h2>{group.title}</h2><p>{group.subtitle}</p></div><span className="review-priority-count">{group.items.length}</span></div>
          {group.items.length === 0 ? <div className="review-priority-empty">Nenhum compromisso neste período.</div> : group.items.map((item, index) => (
            <article className="review-session-card" key={item.id} style={{ animationDelay:`${groupIndex * 110 + index * 55}ms` }}>
              <div className="review-session-date"><strong>{parseDate(item.date).getDate()}</strong><span>{parseDate(item.date).toLocaleDateString("pt-BR", { month:"short" })}</span></div>
              <span style={{width:8,height:8,flex:"0 0 8px",marginTop:8,borderRadius:"50%",background:item.color || "#5279c7"}} />
              <div className="review-session-body"><strong>{item.title || "Sem título"}</strong><div className="review-session-meta"><span>{formatDate(item.date)}</span><span>{item.time || "Sem horário"}</span>{item.location && <span>{item.location}</span>}</div>{item.description && <p className="review-session-description">{item.description}</p>}</div>
              <div className="review-session-actions"><button type="button" title="Editar" onClick={() => onEdit(item)}><Settings size={15}/></button><button type="button" title="Concluir" onClick={() => onToggle(item.id)}><Check size={15}/></button></div>
            </article>
          ))}
        </section>
      ))}
      <div style={{display:"flex",justifyContent:"center",marginTop:22}}><button className="secondary-button" onClick={onBack}><ChevronLeft size={16}/> Voltar para a visão geral</button></div>
    </div>
  );
}

function EmptyState({ title, text, icon, action, onClick }) {
  return (
    <div className="empty-state">
      <div className="empty-icon">{icon}</div>
      <strong>{title}</strong>
      <p>{text}</p>
      {action && onClick && <button className="text-button" onClick={onClick}><Plus size={16} />{action}</button>}
    </div>
  );
}

function ItemRow({ item, compact, onEdit, onToggle }) {
  return (
    <div className={`item-row ${compact ? "compact" : ""}`}>
      <button className="item-check" onClick={() => onToggle(item.id)} title="Concluir"><Circle size={19} /></button>
      <div className="item-color" style={{ background: item.color }} />
      <button className="item-content" onClick={() => onEdit(item)}>
        <strong>{item.title}</strong>
        <div className="item-meta">
          {item.date && <span>{formatDate(item.date)}</span>}
          {item.time && <span>{item.time}</span>}
          {item.location && <span><MapPin size={13} />{item.location}</span>}
        </div>
      </button>
      <button className="item-edit-button" onClick={() => onEdit(item)} title="Editar"><ChevronRight size={17} /></button>
    </div>
  );
}

function LessonsPage({ lessons, onAdd, onEdit, onToggleActive, onToggleVisible, onDelete, onSetup }) {
  return (
    <div className="page-content page-enter">
      <div className="page-heading">
        <div><h1>Aulas</h1><p>Organize sua rotina semanal uma única vez.</p></div>
        <button className="primary-button" onClick={onAdd}><Plus size={17} /> Nova aula</button>
      </div>

      <div className="lessons-intro">
        <div className="lessons-intro-icon"><GraduationCap size={23} /></div>
        <div><strong>Uma rotina que se repete.</strong><p>Suas aulas aparecem automaticamente no calendário, semana após semana.</p></div>
        <button className="text-button" onClick={onSetup}>Configurar rotina</button>
      </div>

      {lessons.length === 0 ? (
        <section className="panel">
          <EmptyState title="Sua semana ainda está em branco." text="Cadastre aulas, atividades ou compromissos recorrentes." icon={<BookOpen size={20} />} action="Cadastrar primeira aula" onClick={onAdd} />
        </section>
      ) : (
        <div className="lessons-grid">
          {lessons.map((lesson) => (
            <div className={`lesson-card ${!lesson.active ? "lesson-inactive" : ""}`} key={lesson.id}>
              <div className="lesson-card-top">
                <div className="lesson-color-dot" style={{ background: lesson.color }} />
                <div className="lesson-card-title"><strong>{lesson.title}</strong><span>{lesson.active ? "Ativa" : "Desativada"}</span></div>
                <button className="icon-button" onClick={() => onEdit(lesson)} title="Editar"><Settings size={16} /></button>
              </div>

              <div className="lesson-time"><Clock3 size={15} /> {lesson.start} – {lesson.end}</div>
              <div className="lesson-days">{lesson.days.map((day) => WEEKDAYS.find((d) => d.id === day)?.label.slice(0, 3)).join(" · ")}</div>
              {lesson.location && <div className="lesson-location"><MapPin size={14} /> {lesson.location}</div>}

              <div className="lesson-card-footer">
                <button className={`visibility-toggle ${lesson.visible ? "is-visible" : ""}`} onClick={() => onToggleVisible(lesson.id)}>
                  {lesson.visible ? <Eye size={15} /> : <EyeOff size={15} />}
                  {lesson.visible ? "Visível no calendário" : "Oculta no calendário"}
                </button>
                <button className="lesson-active-toggle" onClick={() => onToggleActive(lesson.id)}>
                  {lesson.active ? "Desativar" : "Ativar"}
                </button>
              </div>
              <button className="lesson-delete" title="Excluir aula" onClick={() => {
                if (confirm(`Excluir "${lesson.title}"?`)) onDelete(lesson.id);
              }}><Trash2 size={14} /></button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function LessonModal({ lesson, onClose, onSave }) {
  const [form, setForm] = useState({ ...lesson });

  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  const toggleDay = (day) => {
    const days = form.days.includes(day)
      ? form.days.filter((value) => value !== day)
      : [...form.days, day];

    update("days", days);
  };

  const submit = (event) => {
    event.preventDefault();
    if (!form.title.trim() || form.days.length === 0) return;
    onSave({ ...form, title: form.title.trim() });
  };

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className="item-modal lesson-modal" onMouseDown={(event) => event.stopPropagation()}>
        <div className="modal-header">
          <div><div className="eyebrow">ROTINA SEMANAL</div><h2>{lesson.title ? "Editar aula" : "Adicionar aula"}</h2></div>
          <button className="icon-button" onClick={onClose}><X size={18} /></button>
        </div>

        <form onSubmit={submit}>
          <label className="form-label">Nome da aula ou atividade
            <input value={form.title} onChange={(event) => update("title", event.target.value)} placeholder="Ex.: Teatro" required />
          </label>

          <div className="form-label">Dias da semana
            <div className="weekday-picker">
              {WEEKDAYS.map((day) => (
                <button type="button" key={day.id} className={form.days.includes(day.id) ? "weekday-selected" : ""} onClick={() => toggleDay(day.id)}>
                  {day.label.slice(0, 3)}
                </button>
              ))}
            </div>
          </div>

          <div className="form-row">
            <label className="form-label">Início
              <input type="time" value={form.start} onChange={(event) => update("start", event.target.value)} required />
            </label>
            <label className="form-label">Término
              <input type="time" value={form.end} onChange={(event) => update("end", event.target.value)} required />
            </label>
          </div>

          <label className="form-label">Local
            <input value={form.location || ""} onChange={(event) => update("location", event.target.value)} placeholder="Ex.: sala de música, escola..." />
          </label>

          <div className="form-label">Cor
            <div className="color-picker">
              {COLORS.map((color) => (
                <button type="button" key={color.value} title={color.name} className={form.color === color.value ? "color-selected" : ""} style={{ background: color.value }} onClick={() => update("color", color.value)} />
              ))}
            </div>
          </div>

          <div className="lesson-modal-options">
            <label><input type="checkbox" checked={form.active} onChange={(event) => update("active", event.target.checked)} /> Aula ativa</label>
            <label><input type="checkbox" checked={form.visible} onChange={(event) => update("visible", event.target.checked)} /> Mostrar no calendário</label>
          </div>

          <div className="modal-footer">
            <div className="modal-footer-right">
              <button type="button" className="secondary-button" onClick={onClose}>Cancelar</button>
              <button className="primary-button" type="submit"><Check size={16} /> Salvar aula</button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

function Onboarding({ existingLessons, onClose, onFinish }) {
  const [step, setStep] = useState(0);
  const [drafts, setDrafts] = useState(existingLessons.length ? [...existingLessons] : []);
  const [current, setCurrent] = useState(newLesson());

  const saveCurrent = () => {
    if (!current.title.trim() || current.days.length === 0) return;
    setDrafts((items) => [...items, { ...current, id: crypto.randomUUID() }]);
    setCurrent(newLesson());
    setStep(1);
  };

  const toggleDay = (day) => {
    setCurrent((lesson) => ({
      ...lesson,
      days: lesson.days.includes(day)
        ? lesson.days.filter((value) => value !== day)
        : [...lesson.days, day],
    }));
  };

  return (
    <div className="modal-backdrop onboarding-backdrop">
      <div className="onboarding-card">
        <div className="onboarding-landscape">
          <div className="onboarding-sun" />
          <div className="onboarding-cloud onboarding-cloud-a" />
          <div className="onboarding-cloud onboarding-cloud-b" />
          <div className="onboarding-hill onboarding-hill-a" />
          <div className="onboarding-hill onboarding-hill-b" />
        </div>

        <div className="onboarding-content">
          <div className="onboarding-step">COMEÇANDO COM CALMA · {step + 1}/2</div>
          <h2>{step === 0 ? "Vamos organizar sua semana?" : "Sua rotina está tomando forma."}</h2>
          <p>{step === 0 ? "Cadastre suas aulas e atividades recorrentes. Elas aparecerão automaticamente no calendário." : "Você pode adicionar outras aulas agora ou ajustar tudo depois na aba Aulas."}</p>

          {step === 0 && (
            <div className="onboarding-form">
              <label className="form-label">Nome
                <input value={current.title} onChange={(event) => setCurrent({ ...current, title: event.target.value })} placeholder="Ex.: Escola, Teatro, Piano..." />
              </label>

              <div className="form-label">Dias
                <div className="weekday-picker">
                  {WEEKDAYS.map((day) => (
                    <button type="button" key={day.id} className={current.days.includes(day.id) ? "weekday-selected" : ""} onClick={() => toggleDay(day.id)}>{day.label.slice(0, 3)}</button>
                  ))}
                </div>
              </div>

              <div className="form-row">
                <label className="form-label">Início
                  <input type="time" value={current.start} onChange={(event) => setCurrent({ ...current, start: event.target.value })} />
                </label>
                <label className="form-label">Término
                  <input type="time" value={current.end} onChange={(event) => setCurrent({ ...current, end: event.target.value })} />
                </label>
              </div>

              <label className="form-label">Local
                <input value={current.location} onChange={(event) => setCurrent({ ...current, location: event.target.value })} placeholder="Opcional" />
              </label>
            </div>
          )}

          {step === 1 && (
            <div className="onboarding-summary">
              {drafts.length === 0 ? (
                <div className="onboarding-empty">Ainda não há aulas cadastradas.</div>
              ) : drafts.map((lesson) => (
                <div className="onboarding-lesson" key={lesson.id}>
                  <span className="lesson-color-dot" style={{ background: lesson.color }} />
                  <div><strong>{lesson.title}</strong><small>{lesson.days.map((day) => WEEKDAYS.find((d) => d.id === day)?.label.slice(0, 3)).join(" · ")} · {lesson.start}–{lesson.end}</small></div>
                </div>
              ))}
              <button className="text-button" onClick={() => setStep(0)}><Plus size={16} /> Adicionar outra aula</button>
            </div>
          )}

          <div className="onboarding-actions">
            <button className="onboarding-skip" onClick={() => onFinish(drafts)}>Fazer depois</button>
            {step === 0 ? (
              <button className="primary-button" onClick={saveCurrent} disabled={!current.title.trim() || current.days.length === 0}>Adicionar aula <ArrowRight size={16} /></button>
            ) : (
              <button className="primary-button" onClick={() => onFinish(drafts)}>Concluir <Check size={16} /></button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function CalendarPage({ items, lessons, selectedDate, setSelectedDate, onEdit, onToggle, onAdd, onToggleLesson, onPrint }) {
  const [month, setMonth] = useState(parseDate(selectedDate));
  const [showLessonFilters, setShowLessonFilters] = useState(false);
  const [viewMode, setViewMode] = useState("month");
  const [showPrintMenu, setShowPrintMenu] = useState(false);

  const year = month.getFullYear();
  const monthNumber = month.getMonth();
  const startOffset = (new Date(year, monthNumber, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(year, monthNumber + 1, 0).getDate();
  const cells = [];
  for (let i = 0; i < startOffset; i++) cells.push(null);
  for (let day = 1; day <= daysInMonth; day++) cells.push(dateKey(new Date(year, monthNumber, day)));
  while (cells.length < 42) cells.push(null);

  const visibleLessons = lessons.filter((lesson) => lesson.active && lesson.visible);
  const lessonsForDate = (key) => {
    const date = parseDate(key);
    return visibleLessons.filter((lesson) => lesson.days.includes(date.getDay())).sort((a,b) => (a.start || "").localeCompare(b.start || ""));
  };
  const weekStart = parseDate(selectedDate);
  weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));
  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const date = new Date(weekStart);
    date.setDate(weekStart.getDate() + i);
    return date;
  });
  const shiftWeek = (amount) => {
    const date = parseDate(selectedDate);
    date.setDate(date.getDate() + amount * 7);
    setSelectedDate(dateKey(date));
    setMonth(new Date(date.getFullYear(), date.getMonth(), 1));
  };
  const visibleEntriesFor = (key) => {
    const dayItems = items.filter((item) => item.date === key).sort((a,b) => (a.time || "").localeCompare(b.time || ""));
    const dayLessons = lessonsForDate(key);
    return { dayItems, dayLessons };
  };

  return (
    <div className="page-content page-enter">
      <style>{`
        .calendar-tools { flex-wrap: wrap; }
        .calendar-print-actions { position:relative; margin-left:auto; }
        .calendar-print-menu { position:absolute; z-index:30; right:0; top:calc(100% + 8px); width:220px; padding:6px; border:1px solid var(--border,#e5e8ed); border-radius:12px; background:var(--panel,#fff); box-shadow:0 12px 32px #17203320; }
        .calendar-print-menu button { display:flex; width:100%; align-items:center; gap:9px; padding:11px 10px; border:0; border-radius:8px; background:transparent; color:inherit; text-align:left; cursor:pointer; }
        .calendar-print-menu button:hover { background:var(--surface,#f3f5f8); }
        .calendar-view-switch { display:flex; gap:4px; padding:4px; border:1px solid var(--border,#e5e8ed); border-radius:10px; background:var(--surface,#f5f6f8); }
        .calendar-view-switch button { border:0; border-radius:7px; padding:7px 13px; background:transparent; color:inherit; cursor:pointer; }
        .calendar-view-switch button.active { background:var(--panel,#fff); box-shadow:0 1px 4px #17203318; font-weight:650; }
        .week-panel { overflow:hidden; }
        .week-toolbar { display:flex; align-items:center; justify-content:space-between; gap:12px; padding:17px 19px; border-bottom:1px solid var(--border,#e8eaee); }
        .week-toolbar h2 { margin:0; font-size:17px; text-transform:capitalize; }
        .week-navigation { display:flex; align-items:center; gap:7px; }
        .week-scroll { overflow-x:auto; }
        .screen-week-grid { display:grid; grid-template-columns:repeat(7,minmax(155px,1fr)); min-width:1090px; }
        .screen-week-day { min-height:390px; padding:12px 10px 14px; border-right:1px solid var(--border,#e8eaee); background:var(--panel,#fff); }
        .screen-week-day:last-child { border-right:0; }
        .screen-week-day.today { background:var(--surface,#f7f9fc); }
        .screen-week-day.selected { box-shadow:inset 0 3px 0 var(--accent,#5279c7); }
        .screen-week-day-head { display:flex; align-items:center; justify-content:space-between; gap:5px; margin-bottom:12px; }
        .screen-week-day-head button { border:0; background:transparent; color:inherit; text-align:left; cursor:pointer; }
        .screen-week-day-head strong { display:block; font-size:12px; font-weight:650; }
        .screen-week-day-head span { display:block; margin-top:3px; color:var(--muted,#7b8490); font-size:12px; }
        .screen-week-add { display:grid; place-items:center; width:25px; height:25px; border:1px solid var(--border,#e5e8ed); border-radius:7px; background:transparent; color:inherit; cursor:pointer; }
        .screen-week-entry { display:flex; gap:7px; margin:7px 0; padding:8px 7px; border:1px solid var(--border,#e8eaee); border-left:3px solid var(--entry-color,#5279c7); border-radius:7px; background:var(--surface,#fafbfc); }
        .screen-week-entry-main { min-width:0; }
        .screen-week-entry strong { display:block; overflow-wrap:anywhere; font-size:11px; line-height:1.35; }
        .screen-week-entry small { display:block; margin-top:4px; color:var(--muted,#7b8490); font-size:10px; line-height:1.3; }
        .screen-week-empty { padding:10px 3px; color:var(--muted,#9aa1aa); font-size:11px; }
        @media(max-width:700px) { .calendar-print-actions { margin-left:0; } .week-toolbar { align-items:flex-start; flex-direction:column; } }
      `}</style>
      <div className="page-heading">
        <div><h1>Calendário</h1><p>Um panorama do seu tempo.</p></div>
        <button className="primary-button" onClick={onAdd}><Plus size={17} /> Adicionar</button>
      </div>

      <div className="calendar-filter-bar calendar-tools">
        <button className="secondary-button" onClick={() => setShowLessonFilters(!showLessonFilters)}><SlidersHorizontal size={16} /> Filtrar aulas <ChevronRight size={15} /></button>
        <span>{visibleLessons.length} aulas visíveis</span>
        <div className="calendar-view-switch" aria-label="Visualização do calendário">
          <button className={viewMode === "month" ? "active" : ""} onClick={() => setViewMode("month")}>Mês</button>
          <button className={viewMode === "week" ? "active" : ""} onClick={() => setViewMode("week")}>Semana</button>
        </div>
        <div className="calendar-print-actions">
          <button className="secondary-button" onClick={() => setShowPrintMenu((value) => !value)}><Printer size={15} /> Imprimir <ChevronRight size={14} /></button>
          {showPrintMenu && <div className="calendar-print-menu">
            <button onClick={() => { onPrint("month", dateKey(month)); setShowPrintMenu(false); }}><CalendarDays size={15} /> Calendário do mês</button>
            <button onClick={() => { onPrint("week", selectedDate); setShowPrintMenu(false); }}><CalendarDays size={15} /> Semana · segunda a domingo</button>
            <button onClick={() => { onPrint("workweek", selectedDate); setShowPrintMenu(false); }}><CalendarDays size={15} /> Semana · segunda a sexta</button>
          </div>}
        </div>
      </div>

      {showLessonFilters && (
        <div className="lesson-filter-panel">
          {lessons.length === 0 ? <span>Cadastre aulas na aba Aulas para filtrá-las aqui.</span> : lessons.map((lesson) => (
            <label key={lesson.id} className="lesson-filter">
              <span className="lesson-color-dot" style={{ background: lesson.color }} />
              <span>{lesson.title}</span>
              <input type="checkbox" checked={lesson.visible} disabled={!lesson.active} onChange={() => onToggleLesson(lesson.id)} />
            </label>
          ))}
        </div>
      )}

      {viewMode === "month" ? (
        <div className="calendar-layout">
          <section className="panel month-panel">
            <div className="month-toolbar">
              <button className="icon-button" onClick={() => setMonth(new Date(year, monthNumber - 1, 1))}><ChevronLeft size={18} /></button>
              <h2>{formatMonth(month)}</h2>
              <button className="icon-button" onClick={() => setMonth(new Date(year, monthNumber + 1, 1))}><ChevronRight size={18} /></button>
            </div>
            <div className="calendar-weekdays">{["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"].map((day) => <span key={day}>{day}</span>)}</div>
            <div className="month-grid">
              {cells.map((key, index) => {
                if (!key) return <div className="calendar-cell empty" key={`empty-${index}`} />;
                const dayItems = items.filter((item) => item.date === key);
                const dayLessons = lessonsForDate(key);
                const isToday = key === todayKey();
                const isSelected = key === selectedDate;
                return <button key={key} className={`calendar-cell ${isToday ? "today" : ""} ${isSelected ? "selected" : ""}`} onClick={() => setSelectedDate(key)}>
                  <span className="calendar-day">{parseDate(key).getDate()}</span>
                  <div className="calendar-dots">{dayItems.slice(0, 3).map((item) => <span key={item.id} style={{ background: item.color }} />)}{dayLessons.slice(0, 3).map((lesson) => <span key={lesson.id} style={{ background: lesson.color }} />)}</div>
                  {(dayItems.length + dayLessons.length) > 0 && <small>{dayItems.length + dayLessons.length}</small>}
                </button>;
              })}
            </div>
          </section>
          <section className="panel selected-day-panel">
            <div className="panel-heading"><div><h2>{formatDate(selectedDate)}</h2><p>{items.filter((item) => item.date === selectedDate).length + lessonsForDate(selectedDate).length} itens</p></div><button className="primary-button small-button" onClick={() => onAdd(selectedDate)}><Plus size={16} /></button></div>
            {lessonsForDate(selectedDate).map((lesson) => <div className="calendar-lesson-row" key={lesson.id}><div className="item-color" style={{ background: lesson.color }} /><div className="calendar-lesson-content"><strong>{lesson.title}</strong><span>{lesson.start} – {lesson.end}</span>{lesson.location && <small><MapPin size={12} /> {lesson.location}</small>}</div><span className="lesson-tag">Aula</span></div>)}
            {items.filter((item) => item.date === selectedDate).sort((a,b) => (a.time || "").localeCompare(b.time || "")).map((item) => <ItemRow key={item.id} item={item} onEdit={onEdit} onToggle={onToggle} />)}
            {items.every((item) => item.date !== selectedDate) && lessonsForDate(selectedDate).length === 0 && <EmptyState title="Um dia livre." text="Você pode deixar assim ou adicionar algo." icon={<CalendarDays size={20} />} action="Adicionar item" onClick={onAdd} />}
          </section>
        </div>
      ) : (
        <section className="panel week-panel">
          <div className="week-toolbar">
            <div className="week-navigation"><button className="icon-button" onClick={() => shiftWeek(-1)}><ChevronLeft size={18} /></button><h2>{formatDate(dateKey(weekDays[0]))} – {formatDate(dateKey(weekDays[6]))}</h2><button className="icon-button" onClick={() => shiftWeek(1)}><ChevronRight size={18} /></button></div>
            <button className="text-button" onClick={() => { setSelectedDate(todayKey()); setMonth(new Date()); }}>Hoje</button>
          </div>
          <div className="week-scroll"><div className="screen-week-grid">
            {weekDays.map((date) => {
              const key = dateKey(date);
              const { dayItems, dayLessons } = visibleEntriesFor(key);
              return <div className={`screen-week-day ${key === todayKey() ? "today" : ""} ${key === selectedDate ? "selected" : ""}`} key={key}>
                <div className="screen-week-day-head"><button onClick={() => setSelectedDate(key)}><strong>{date.toLocaleDateString("pt-BR", { weekday: "long" })}</strong><span>{date.getDate()} {date.toLocaleDateString("pt-BR", { month: "short" })}</span></button><button className="screen-week-add" title={`Adicionar em ${formatDate(key)}`} onClick={() => { setSelectedDate(key); onAdd(key); }}><Plus size={14} /></button></div>
                {dayLessons.map((lesson) => <div className="screen-week-entry" style={{ "--entry-color": lesson.color }} key={`lesson-${lesson.id}`}><div className="screen-week-entry-main"><strong>{lesson.title}</strong><small>{lesson.start || ""}{lesson.end ? ` – ${lesson.end}` : ""}{lesson.location ? ` · ${lesson.location}` : ""} · Aula</small></div></div>)}
                {dayItems.map((item) => <div className="screen-week-entry" style={{ "--entry-color": item.color }} key={item.id}><button className="item-check" onClick={() => onToggle(item.id)} title="Concluir"><Circle size={15} /></button><div className="screen-week-entry-main"><button onClick={() => onEdit(item)} style={{ padding:0, border:0, background:"transparent", color:"inherit", textAlign:"left", cursor:"pointer" }}><strong>{item.title}</strong></button><small>{item.time ? `${item.time} · ` : ""}{item.type === "event" ? "Compromisso" : item.type === "idea" ? "Ideia" : "Tarefa"}{item.location ? ` · ${item.location}` : ""}</small></div></div>)}
                {dayItems.length === 0 && dayLessons.length === 0 && <div className="screen-week-empty">Sem itens</div>}
              </div>;
            })}
          </div></div>
        </section>
      )}
    </div>
  );
}

function PrintableCalendar({ config, items, lessons, onClose }) {
  const reference = parseDate(config.referenceDate);
  const monthStart = new Date(reference.getFullYear(), reference.getMonth(), 1);
  const monthEnd = new Date(reference.getFullYear(), reference.getMonth() + 1, 0);
  const monday = new Date(reference);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const days = config.mode === "month"
    ? Array.from({ length: monthEnd.getDate() }, (_, i) => new Date(reference.getFullYear(), reference.getMonth(), i + 1))
    : Array.from({ length: config.mode === "workweek" ? 5 : 7 }, (_, i) => { const d = new Date(monday); d.setDate(monday.getDate() + i); return d; });
  const title = config.mode === "month" ? formatMonth(reference) : `${formatDate(dateKey(days[0]))} – ${formatDate(dateKey(days[days.length - 1]))}`;
  const entriesFor = (date) => {
    const key = dateKey(date);
    const dateItems = items.filter((item) => item.date === key).map((item) => ({ ...item, start: item.time || "", kind: item.type === "event" ? "Compromisso" : item.type === "idea" ? "Ideia" : "Tarefa" }));
    const dateLessons = lessons.filter((lesson) => lesson.active && lesson.visible && lesson.days.includes(date.getDay())).map((lesson) => ({ ...lesson, start: lesson.start || "", end: lesson.end || "", kind: "Aula" }));
    return [...dateLessons, ...dateItems].sort((a, b) => a.start.localeCompare(b.start));
  };
  return (
    <div className="print-overlay">
      <style>{`
        .print-overlay { position: fixed; inset: 0; z-index: 99999; background: white; color: #20242b; overflow: auto; font-family: Arial, sans-serif; }
        .print-controls { position: sticky; top: 0; display:flex; gap:10px; justify-content:flex-end; padding:14px 24px; background:#f3f5f8; border-bottom:1px solid #ddd; }
        .print-controls button { padding:9px 14px; border:1px solid #ccd2dc; border-radius:8px; background:white; cursor:pointer; }
        .print-document { max-width:1000px; margin:28px auto; padding:0 28px 35px; }
        .print-heading { display:flex; justify-content:space-between; align-items:flex-end; border-bottom:2px solid #5279c7; padding-bottom:14px; margin-bottom:20px; }
        .print-heading h1 { margin:0; font-size:28px; font-weight:700; text-transform:capitalize; }
        .print-heading p { margin:6px 0 0; color:#68717d; font-size:12px; }
        .print-brand { font-size:20px; font-weight:800; color:#5279c7; }
        .print-month-grid { display:grid; grid-template-columns:repeat(7,minmax(0,1fr)); border-top:1px solid #d9dee6; border-left:1px solid #d9dee6; }
        .print-weekday { padding:9px 4px; text-align:center; background:#f1f4f8; font-size:11px; font-weight:bold; border-right:1px solid #d9dee6; border-bottom:1px solid #d9dee6; }
        .print-month-cell { min-height:92px; padding:7px; border-right:1px solid #d9dee6; border-bottom:1px solid #d9dee6; }
        .print-month-cell b { font-size:12px; } .print-month-cell.empty { background:#fafbfc; }
        .print-entry { margin-top:5px; padding-left:5px; border-left:3px solid var(--entry-color,#5279c7); font-size:9px; line-height:1.35; overflow-wrap:anywhere; }
        .print-entry strong { display:block; } .print-entry span { color:#69717d; }
        .print-week-grid { display:grid; grid-template-columns:repeat(7,minmax(0,1fr)); border-top:1px solid #d9dee6; border-left:1px solid #d9dee6; }
        .print-week-grid.workweek { grid-template-columns:repeat(5,minmax(0,1fr)); }
        .print-week-column { display:flex; flex-direction:column; min-height:390px; border-right:1px solid #d9dee6; border-bottom:1px solid #d9dee6; min-width:0; }
        .print-week-column-head { padding:10px 7px; background:#f1f4f8; border-bottom:1px solid #d9dee6; text-align:center; text-transform:capitalize; }
        .print-week-column-head strong { display:block; font-size:12px; }
        .print-week-column-head span { display:block; margin-top:3px; color:#68717d; font-size:11px; }
        .print-week-entries { padding:7px; }
        .print-list-entry { padding:6px 0; border-bottom:1px solid #edf0f4; font-size:10px; line-height:1.35; overflow-wrap:anywhere; }
        .print-list-entry:last-child { border-bottom:0; }
        .print-list-entry .time { display:block; color:#5b6572; font-size:9px; }
        .print-list-entry strong { display:block; margin-top:2px; }
        .print-list-entry .place { display:block; color:#69717d; font-size:9px; }
        .print-writing-space { flex:1; min-height:125px; margin:4px 7px 8px; background:repeating-linear-gradient(to bottom, transparent 0, transparent 25px, #e9edf2 26px, transparent 27px); }
        @media print { @page { size:landscape; margin:9mm; } body * { visibility:hidden !important; } .print-overlay,.print-overlay * { visibility:visible !important; } .print-overlay { position:absolute; inset:0; overflow:visible; } .print-controls { display:none !important; } .print-document { margin:0; max-width:none; padding:0; } .print-month-cell { min-height:75px; } .print-week-column { min-height:155mm; break-inside:avoid; } .print-week-entries { padding:5px; } .print-list-entry { font-size:9px; } .print-writing-space { min-height:70px; } }
      `}</style>
      <div className="print-controls"><button onClick={onClose}>Voltar</button><button onClick={() => window.print()}><Printer size={14} /> Imprimir / salvar PDF</button></div>
      <div className="print-document">
        <header className="print-heading"><div><h1>{title}</h1><p>{config.mode === "month" ? "Calendário mensal" : config.mode === "week" ? "Planejamento semanal · segunda a domingo" : "Planejamento semanal · segunda a sexta"}</p></div><div className="print-brand">Teg</div></header>
        {config.mode === "month" ? (
          <div className="print-month-grid">
            { ["Segunda","Terça","Quarta","Quinta","Sexta","Sábado","Domingo"].map((day) => <div className="print-weekday" key={day}>{day}</div>)}
            {Array.from({ length: (monthStart.getDay() + 6) % 7 }, (_, i) => <div className="print-month-cell empty" key={`pad-${i}`} />)}
            {days.map((date) => <div className="print-month-cell" key={dateKey(date)}><b>{date.getDate()}</b>{entriesFor(date).map((entry) => <div className="print-entry" style={{"--entry-color":entry.color}} key={entry.id}><strong>{entry.start}{entry.end ? `–${entry.end}` : ""} {entry.title}</strong><span>{entry.kind}{entry.location ? ` · ${entry.location}` : ""}</span></div>)}</div>)}
          </div>
        ) : (
          <div className={`print-week-grid ${config.mode === "workweek" ? "workweek" : ""}`}>
            {days.map((date) => <section className="print-week-column" key={dateKey(date)}>
              <header className="print-week-column-head"><strong>{date.toLocaleDateString("pt-BR", { weekday: "long" })}</strong><span>{date.toLocaleDateString("pt-BR", { day: "numeric", month: "short" })}</span></header>
              <div className="print-week-entries">{entriesFor(date).map((entry) => <div className="print-list-entry" key={entry.id}>
                <span className="time">{entry.start}{entry.end ? ` – ${entry.end}` : ""}</span>
                <strong style={{borderLeft:`3px solid ${entry.color}`,paddingLeft:6}}>{entry.title} · {entry.kind}</strong>
                {entry.location && <span className="place">{entry.location}</span>}
              </div>)}</div>
              <div className="print-writing-space" aria-label="Espaço para anotações manuscritas" />
            </section>)}
          </div>
        )}
      </div>
    </div>
  );
}
function ItemModal({ item, onClose, onSave, onDelete }) {
  const [form, setForm] = useState({ ...item });
  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));

  const submit = (event) => {
    event.preventDefault();
    if (!form.title.trim()) return;
    onSave({ ...form, title: form.title.trim() });
  };

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className="item-modal" onMouseDown={(event) => event.stopPropagation()}>
        <div className="modal-header">
          <div><div className="eyebrow">{item.title ? "EDITAR ITEM" : "NOVO ITEM"}</div><h2>{item.title ? "Vamos ajustar." : "O que você quer guardar?"}</h2></div>
          <button className="icon-button" onClick={onClose}><X size={18} /></button>
        </div>

        <form onSubmit={submit}>
          <label className="form-label">Título
            <input value={form.title} onChange={(event) => update("title", event.target.value)} placeholder="O que precisa ser lembrado?" autoFocus required />
          </label>

          <div className="form-row">
            <label className="form-label">Tipo
              <select value={form.type} onChange={(event) => update("type", event.target.value)}>
                <option value="task">Tarefa</option><option value="event">Compromisso</option><option value="idea">Ideia</option>
              </select>
            </label>
            <label className="form-label">Data
              <input type="date" value={form.date || ""} onChange={(event) => update("date", event.target.value)} />
            </label>
            <label className="form-label">Horário
              <input type="time" value={form.time || ""} onChange={(event) => update("time", event.target.value)} />
            </label>
          </div>

          <label className="form-label">Descrição
            <textarea value={form.description || ""} onChange={(event) => update("description", event.target.value)} placeholder="Detalhes, observações ou contexto..." rows={3} />
          </label>

          <label className="form-label">Local
            <input value={form.location || ""} onChange={(event) => update("location", event.target.value)} placeholder="Onde?" />
          </label>

          <label className="form-label">Instruções
            <textarea value={form.directions || ""} onChange={(event) => update("directions", event.target.value)} placeholder="Como chegar, o que levar ou outras informações..." rows={2} />
          </label>

          <div className="form-label">Cor
            <div className="color-picker">{COLORS.map((color) => <button type="button" key={color.value} title={color.name} className={form.color === color.value ? "color-selected" : ""} style={{ background: color.value }} onClick={() => update("color", color.value)} />)}</div>
          </div>

          <div className="modal-footer">
            {item.title && <button type="button" className="delete-button" onClick={() => onDelete(item.id)}>Excluir</button>}
            <div className="modal-footer-right">
              <button type="button" className="secondary-button" onClick={onClose}>Cancelar</button>
              <button className="primary-button" type="submit"><Check size={16} /> Salvar</button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

export default App;

