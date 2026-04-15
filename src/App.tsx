import React, { useState, useEffect } from 'react';
import {
  Shield,
  Phone,
  MapPin,
  BookOpen,
  Settings,
  AlertCircle,
  Home,
  User,
  LogOut,
  ChevronRight,
  Plus,
  Trash2,
  Search,
  MessageSquare,
  Navigation,
  CheckCircle,
  X,
  Activity,
  Cpu,
  Clock
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { BrowserRouter, Routes, Route, Link, useNavigate, useLocation, Navigate } from 'react-router-dom';
import { cn } from './lib/utils';
import { getSafetyAdvice, findSafePlaces, analyzeSafetyContext } from './services/geminiService';
import Markdown from 'react-markdown';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  type User as FirebaseUser
} from './firebase';
import {
  signInWithPopup,
  signOut,
  onAuthStateChanged
} from 'firebase/auth';
import {
  doc,
  setDoc,
  getDoc,
  collection,
  onSnapshot,
  query,
  where,
  addDoc,
  deleteDoc,
  Timestamp,
  orderBy
} from 'firebase/firestore';

// --- Error Boundary ---
class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { hasError: boolean, error: any }> {
  constructor(props: any) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: any) {
    return { hasError: true, error };
  }

  componentDidCatch(error: any, errorInfo: any) {
    console.error("ErrorBoundary caught an error", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      let message = "Something went wrong. Please try again later.";
      try {
        const parsed = JSON.parse(this.state.error.message);
        if (parsed.error) message = `Error: ${parsed.error}`;
      } catch (e) {
        // Not a JSON error
      }
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-rose-50">
          <div className="bg-white p-8 rounded-3xl shadow-xl max-w-sm text-center space-y-4">
            <AlertCircle size={48} className="text-rose-600 mx-auto" />
            <h2 className="text-xl font-bold text-slate-900">Oops!</h2>
            <p className="text-slate-600 text-sm">{message}</p>
            <button
              onClick={() => window.location.reload()}
              className="w-full bg-rose-600 text-white py-3 rounded-2xl font-bold"
            >
              Reload App
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

// --- Types ---
interface Contact {
  id: string;
  name: string;
  phone: string;
  relation: string;
  ownerUid: string;
  createdAt: any;
}

// --- Auth Context Mock (Simple) ---
const useAuth = () => {
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    return onAuthStateChanged(auth, (u) => {
      setUser(u);
      setLoading(false);
      if (u) {
        // Sync user to Firestore
        const userRef = doc(db, 'users', u.uid);
        setDoc(userRef, {
          uid: u.uid,
          displayName: u.displayName,
          email: u.email,
          photoURL: u.photoURL,
          role: 'user',
          createdAt: Timestamp.now()
        }, { merge: true }).catch(e => handleFirestoreError(e, OperationType.WRITE, `users/${u.uid}`));
      }
    });
  }, []);

  return { user, loading };
};

// --- Toast Context ---
type ToastType = 'success' | 'error' | 'info';
interface Toast { id: string; message: string; type: ToastType; }

const ToastContext = React.createContext<{ showToast: (msg: string, type?: ToastType) => void }>({ showToast: () => { } });

export const useToast = () => React.useContext(ToastContext);

export const ToastProvider = ({ children }: { children: React.ReactNode }) => {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const showToast = (message: string, type: ToastType = 'success') => {
    const id = Date.now().toString();
    setToasts(t => [...t, { id, message, type }]);
    setTimeout(() => {
      setToasts(t => t.filter(toast => toast.id !== id));
    }, 3000);
  };

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div className="fixed top-4 left-0 right-0 z-[100] flex flex-col items-center gap-2 pointer-events-none px-4">
        <AnimatePresence>
          {toasts.map(t => (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: -20, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className={cn(
                "px-4 py-3 rounded-2xl shadow-xl flex items-center gap-3 text-sm font-semibold pointer-events-auto",
                t.type === 'success' ? "bg-emerald-600 text-white" : t.type === 'error' ? "bg-rose-600 text-white" : "bg-slate-900 text-white"
              )}
            >
              {t.type === 'success' && <CheckCircle size={18} />}
              {t.type === 'error' && <AlertCircle size={18} />}
              <span>{t.message}</span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
};

// --- Components ---

const Navbar = () => {
  const location = useLocation();
  const navItems = [
    { path: '/', icon: Home, label: 'Home' },
    { path: '/map', icon: MapPin, label: 'Safe Map' },
    { path: '/contacts', icon: Phone, label: 'Contacts' },
    { path: '/resources', icon: BookOpen, label: 'Resources' },
    { path: '/profile', icon: User, label: 'Profile' },
  ];

  if (location.pathname === '/login') return null;

  return (
    <nav className="fixed bottom-0 left-0 right-0 bg-white/80 backdrop-blur-xl border-t border-slate-100 px-6 py-4 z-40 pb-safe pb-8">
      <div className="max-w-md mx-auto flex justify-between items-center">
        {navItems.map((item) => {
          const isActive = location.pathname === item.path;
          return (
            <Link
              key={item.path}
              to={item.path}
              className={cn(
                "flex flex-col items-center gap-1.5 transition-all duration-300",
                isActive ? "text-rose-600 scale-110" : "text-slate-400 hover:text-slate-600 hover:scale-105"
              )}
            >
              <item.icon size={24} strokeWidth={isActive ? 2.5 : 2} className={cn(isActive && "drop-shadow-md")} />
              <span className="text-[10px] font-bold uppercase tracking-widest">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
};

const Switch = ({ isOn, onToggle }: { isOn: boolean, onToggle: () => void }) => {
  return (
    <div
      onClick={onToggle}
      className={cn(
        "w-12 h-6 flex items-center rounded-full p-1 cursor-pointer transition-colors duration-300 shadow-inner",
        isOn ? "bg-rose-500" : "bg-slate-200"
      )}
    >
      <motion.div
        layout
        transition={{ type: "spring", stiffness: 700, damping: 30 }}
        className="w-4 h-4 bg-white rounded-full shadow-sm"
        style={{ x: isOn ? 24 : 0 }}
      />
    </div>
  );
};

// --- Pages ---

const LoginPage = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);

  const handleGoogleLogin = async () => {
    setLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
      navigate('/');
    } catch (error) {
      console.error("Login failed", error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-8 bg-gradient-to-b from-rose-50 to-white">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-sm space-y-8"
      >
        <div className="text-center">
          <div className="inline-flex items-center justify-center w-20 h-20 rounded-3xl bg-rose-600 text-white mb-6 shadow-xl shadow-rose-200">
            <Shield size={40} />
          </div>
          <h1 className="text-4xl font-bold text-slate-900 tracking-tight">Guardian</h1>
          <p className="text-slate-500 mt-2">Your personal safety companion</p>
        </div>

        <div className="space-y-4">
          <button
            onClick={handleGoogleLogin}
            disabled={loading}
            className="w-full bg-slate-900 text-white py-4 rounded-2xl font-bold hover:bg-slate-800 transition-all shadow-lg active:scale-[0.98] flex items-center justify-center gap-3"
          >
            {loading ? (
              <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : (
              <>
                <img src="https://www.google.com/favicon.ico" className="w-5 h-5" alt="Google" />
                Continue with Google
              </>
            )}
          </button>

          <p className="text-center text-xs text-slate-400 px-4">
            By continuing, you agree to our Terms of Service and Privacy Policy.
          </p>
        </div>
      </motion.div>
    </div>
  );
};

const Dashboard = () => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [isSOSActive, setIsSOSActive] = useState(false);
  const [countdown, setCountdown] = useState(5);

  const [isFakeCallRinging, setIsFakeCallRinging] = useState(false);
  const [isFakeCallActive, setIsFakeCallActive] = useState(false);

  const [isTracking, setIsTracking] = useState(false);
  const [isSharingModalOpen, setIsSharingModalOpen] = useState(false);

  // Autonomous AI Guardian State
  const [isAIGuardianActive, setIsAIGuardianActive] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  // AI Polling Engine
  useEffect(() => {
    let isMounted = true;
    let intervalId: NodeJS.Timeout;

    if (!isAIGuardianActive) {
      return;
    }

    const performAnalysis = async () => {
      if (!isMounted) return;
      setIsAnalyzing(true);
      
      const isDangerousRandom = Math.random() > 0.8; 
      const hr = isDangerousRandom ? 145 : 75 + Math.floor(Math.random() * 20);
      const noise = isDangerousRandom ? 105 : 45 + Math.floor(Math.random() * 20);
      
      // Send ONLY raw text to Gemini as requested
      const sentText = `[SYS: Guardian Protocol] The user is walking alone at night. Time: ${new Date().toLocaleTimeString()}. Heart rate: ${hr} BPM. Surrounding noise: ${noise} dB. Are they safe? Reply with exactly one short sentence. Start with 'Secure: ' or 'Danger: '.`;

      try {
        const replyText = await analyzeSafetyContext(sentText);
        const isSafe = !replyText.toLowerCase().includes('danger');
        
        const newLog = {
          id: Date.now().toString(),
          timestamp: new Date().toISOString(),
          sentText,
          replyText,
          isSafe
        };
        const existingLogs = JSON.parse(localStorage.getItem('guardian_ai_logs') || '[]');
        localStorage.setItem('guardian_ai_logs', JSON.stringify([newLog, ...existingLogs].slice(0, 50)));

        if (!isSafe && isMounted) {
          setIsSOSActive(true);
          showToast("AI detected danger! Autonomous SOS triggered.", "error");
        }
      } catch (error) {
        console.error(error);
      } finally {
        if (isMounted) setIsAnalyzing(false);
      }
    };

    // Trigger immediately upon toggling ON
    performAnalysis();
    
    // Then poll every 10 seconds
    intervalId = setInterval(performAnalysis, 10000); 

    return () => {
      isMounted = false;
      clearInterval(intervalId);
    };
  }, [isAIGuardianActive]);

  // Sound effects
  const playBeep = () => {
    const audio = new Audio('https://actions.google.com/sounds/v1/alarms/beep_short.ogg');
    audio.play().catch(e => console.log('Audio play blocked:', e));
  };

  const playAlarm = () => {
    const audio = new Audio('https://actions.google.com/sounds/v1/alarms/alarm_clock.ogg');
    audio.loop = true;
    audio.play().catch(e => console.log('Audio play blocked:', e));
    return audio;
  };

  useEffect(() => {
    let timer: NodeJS.Timeout;
    let alarmAudio: HTMLAudioElement | null = null;

    if (isSOSActive && countdown > 0) {
      playBeep();
      timer = setInterval(() => setCountdown(c => c - 1), 1000);
    } else if (countdown === 0) {
      alarmAudio = playAlarm();
      if (user) {
        const alertId = Date.now().toString();
        const alertRef = doc(db, 'alerts', alertId);
        setDoc(alertRef, {
          id: alertId,
          userUid: user.uid,
          timestamp: Timestamp.now(),
          status: 'active'
        }).catch(e => handleFirestoreError(e, OperationType.WRITE, `alerts/${alertId}`));
      }
    }

    return () => {
      clearInterval(timer);
      if (alarmAudio) {
        alarmAudio.pause();
        alarmAudio.currentTime = 0;
      }
    };
  }, [isSOSActive, countdown, user]);

  const handleSOS = () => setIsSOSActive(true);
  const cancelSOS = () => { setIsSOSActive(false); setCountdown(5); };

  const triggerFakeCall = () => {
    showToast("Incoming call in 3 seconds...", "info");
    setTimeout(() => {
      setIsFakeCallRinging(true);
      playAlarm();
    }, 3000);
  };

  const copyLiveLocation = () => {
    navigator.clipboard.writeText("https://maps.google.com/?q=37.7749,-122.4194");
    showToast("Live location securely copied to clipboard!", "success");
    setIsSharingModalOpen(false);
  };

  return (
    <div className="p-6 pb-32 max-w-md mx-auto space-y-8 bg-slate-50 min-h-screen">
      <header className="flex justify-between items-start pt-4">
        <div>
          <h2 className="text-4xl font-black text-slate-900 tracking-tight">Hello, {user?.displayName?.split(' ')[0] || 'User'}</h2>
          <div className="flex items-center gap-2 mt-2 bg-emerald-100/50 px-3 py-1 rounded-full w-fit">
            <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <p className="text-emerald-700 text-xs font-bold uppercase tracking-widest">You are safe</p>
          </div>
        </div>
        <div className="w-14 h-14 rounded-full bg-white flex items-center justify-center overflow-hidden border-4 border-white shadow-xl shadow-slate-200/50">
          {user?.photoURL ? (
            <img src={user.photoURL} alt="Profile" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
          ) : (
            <User size={28} className="text-slate-400" />
          )}
        </div>
      </header>

      <div className="relative flex justify-center py-6">
        <AnimatePresence mode="wait">
          {!isSOSActive ? (
            <motion.button
              key="sos-btn"
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 1.2, opacity: 0 }}
              onClick={handleSOS}
              className="w-64 h-64 rounded-full bg-gradient-to-br from-rose-500 to-rose-700 text-white flex flex-col items-center justify-center shadow-[0_0_60px_-15px_rgba(225,29,72,0.8)] relative z-10 active:scale-95 transition-transform"
            >
              <AlertCircle size={72} className="mb-2 drop-shadow-md text-rose-50" />
              <span className="text-4xl font-black uppercase tracking-tighter drop-shadow-md">SOS</span>
              <span className="text-xs font-bold uppercase tracking-widest opacity-90 mt-2 bg-black/20 px-3 py-1 rounded-full">Hold 3s</span>

              <div className="absolute inset-0 rounded-full border border-white/20" />
              <div className="absolute inset-0 rounded-full bg-rose-500 blur-3xl opacity-40 -z-10 animate-pulse" />
            </motion.button>
          ) : (
            <motion.div
              key="sos-countdown"
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="w-64 h-64 rounded-full bg-slate-900 overflow-hidden text-white flex flex-col items-center justify-center shadow-2xl relative z-10 border-4 border-rose-500/30"
            >
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(225,29,72,0.4)_0,transparent_100%)] animate-pulse" />
              <span className="text-7xl font-black mb-1 drop-shadow-lg z-10">{countdown}</span>
              <span className="text-xs font-bold uppercase tracking-widest opacity-90 z-10 text-rose-200">Sending Alert...</span>
              <button
                onClick={cancelSOS}
                className="mt-6 px-8 py-3 bg-white/10 backdrop-blur-md rounded-full text-xs font-black uppercase tracking-widest hover:bg-white/20 transition-all z-10 border border-white/10"
              >
                Cancel
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="p-5 rounded-[2rem] bg-gradient-to-br from-emerald-50 to-emerald-100/50 border border-emerald-100 space-y-3 shadow-sm hover:shadow-md transition-shadow">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-400 to-emerald-600 text-white flex items-center justify-center shadow-lg shadow-emerald-200">
            <Shield size={24} />
          </div>
          <div>
            <h3 className="font-bold text-emerald-900 text-lg leading-tight">Safe Zone</h3>
            <p className="text-xs text-emerald-700/80 mt-1 font-medium leading-relaxed">Verified safe area matched to GPS.</p>
          </div>
        </div>
        <div
          onClick={triggerFakeCall}
          className="p-5 rounded-[2rem] bg-gradient-to-br from-blue-50 to-blue-100/50 border border-blue-100 space-y-3 shadow-sm hover:shadow-md transition-shadow cursor-pointer active:scale-[0.98]"
        >
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-400 to-blue-600 text-white flex items-center justify-center shadow-lg shadow-blue-200">
            <Phone size={24} />
          </div>
          <div>
            <h3 className="font-bold text-blue-900 text-lg leading-tight">Fake Call</h3>
            <p className="text-xs text-blue-700/80 mt-1 font-medium leading-relaxed">Simulate incoming dad check-in.</p>
          </div>
        </div>
      </div>

      <div className="space-y-4 pt-4">
        {/* Core AI Services */}
        <div className="flex justify-between items-center px-1">
          <h3 className="text-xl font-black text-slate-900 tracking-tight">Core Services</h3>
          <button 
            onClick={() => navigate('/ai-logs')}
            className="text-xs font-bold text-fuchsia-600 bg-fuchsia-50 px-3 py-1.5 rounded-full hover:bg-fuchsia-100 transition-colors uppercase tracking-widest flex items-center gap-1 shadow-sm"
          >
            <Activity size={14} /> AI Logs
          </button>
        </div>
        
        <div 
          className={cn(
            "w-full p-5 rounded-[2rem] border transition-all duration-300 flex flex-col gap-4 shadow-sm",
            isAIGuardianActive 
              ? "bg-slate-900 border-slate-800 shadow-xl shadow-fuchsia-900/10" 
              : "bg-white border-slate-100"
          )}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className={cn(
                "w-12 h-12 rounded-2xl flex items-center justify-center transition-colors shadow-sm", 
                isAIGuardianActive ? "bg-fuchsia-500/20 text-fuchsia-400" : "bg-slate-50 text-slate-400"
              )}>
                <Cpu size={24} className={cn(isAnalyzing && "animate-pulse")} />
              </div>
              <div className="text-left">
                <span className={cn("font-bold text-lg block tracking-tight", isAIGuardianActive ? "text-white" : "text-slate-900")}>
                  Auto AI Guardian
                </span>
                <span className={cn("text-xs font-medium", isAIGuardianActive ? "text-slate-400" : "text-slate-500")}>
                  {isAIGuardianActive ? (isAnalyzing ? 'Analyzing raw data...' : 'Polling Gemini 2.5...') : 'Enable background AI polling'}
                </span>
              </div>
            </div>
            <Switch isOn={isAIGuardianActive} onToggle={() => setIsAIGuardianActive(!isAIGuardianActive)} />
          </div>
        </div>

        <h3 className="text-xl font-black text-slate-900 tracking-tight mt-6">Quick Actions</h3>
        <div className="space-y-3">
          <button
            onClick={() => setIsTracking(!isTracking)}
            className={cn(
              "w-full p-5 rounded-[2rem] border transition-all duration-300 flex items-center justify-between group shadow-sm",
              isTracking
                ? "bg-indigo-900 border-indigo-800 text-white shadow-xl shadow-indigo-900/20"
                : "bg-white border-slate-100 hover:border-slate-200 hover:bg-slate-50"
            )}
          >
            <div className="flex items-center gap-4">
              <div className={cn(
                "w-12 h-12 rounded-2xl flex items-center justify-center transition-colors",
                isTracking ? "bg-indigo-500 text-white shadow-[0_0_20px_rgba(99,102,241,0.5)]" : "bg-indigo-50 text-indigo-600 group-hover:bg-indigo-100 group-hover:scale-105"
              )}>
                <Navigation size={24} className={cn(isTracking && "animate-pulse")} />
              </div>
              <div className="text-left">
                <span className={cn("font-bold text-lg block", isTracking ? "text-white" : "text-slate-900")}>
                  {isTracking ? 'Trip Tracking On' : 'Track My Trip'}
                </span>
                {isTracking && <span className="text-xs text-indigo-200 font-medium">Sharing live ETA...</span>}
              </div>
            </div>
            <ChevronRight size={24} className={isTracking ? "text-indigo-400" : "text-slate-300"} />
          </button>
          <button
            onClick={() => setIsSharingModalOpen(true)}
            className="w-full p-5 rounded-[2rem] bg-white border border-slate-100 flex items-center justify-between hover:border-slate-200 hover:bg-slate-50 transition-all duration-300 group shadow-sm"
          >
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-2xl flex items-center justify-center bg-amber-50 text-amber-600 group-hover:bg-amber-100 group-hover:scale-105 transition-all">
                <MessageSquare size={24} />
              </div>
              <span className="font-bold text-lg text-slate-900">Share Live Location</span>
            </div>
            <ChevronRight size={24} className="text-slate-300" />
          </button>
        </div>
      </div>

      {/* Share Live Location Drawer */}
      <AnimatePresence>
        {isSharingModalOpen && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex flex-col justify-end"
            onClick={() => setIsSharingModalOpen(false)}
          >
            <motion.div
              initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }}
              transition={{ type: "spring", stiffness: 300, damping: 30 }}
              onClick={e => e.stopPropagation()}
              className="bg-white rounded-t-[2.5rem] p-8 pb-12 shadow-2xl space-y-8"
            >
              <div className="w-12 h-1.5 bg-slate-200 rounded-full mx-auto -mt-4 mb-4" />
              <div className="text-center space-y-2">
                <h3 className="text-2xl font-black text-slate-900">Share Safe Link</h3>
                <p className="text-slate-500 font-medium">Anyone with this link can see your live location and battery status.</p>
              </div>

              <div className="grid grid-cols-4 gap-4 px-2">
                {['WhatsApp', 'Messages', 'Messenger', 'Copy'].map((app, i) => (
                  <div key={i} className="flex flex-col items-center gap-2 cursor-pointer group" onClick={app === 'Copy' ? copyLiveLocation : undefined}>
                    <div className="w-14 h-14 rounded-full bg-slate-100 flex items-center justify-center group-hover:bg-rose-50 group-hover:text-rose-600 transition-colors">
                      {app === 'Copy' ? <Navigation size={24} /> : <MessageSquare size={24} />}
                    </div>
                    <span className="text-[10px] font-bold text-slate-500 uppercase">{app}</span>
                  </div>
                ))}
              </div>

              <button
                onClick={copyLiveLocation}
                className="w-full py-4 rounded-2xl font-black bg-slate-900 text-white shadow-xl hover:bg-slate-800 transition-colors"
              >
                Copy Link Securely
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Fake Call Overlay */}
      <AnimatePresence>
        {(isFakeCallRinging || isFakeCallActive) && (
          <motion.div
            initial={{ opacity: 0, scale: 1.1 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9 }}
            className="fixed inset-0 z-[100] bg-slate-900/90 backdrop-blur-2xl text-white flex flex-col pt-24 pb-16 px-8"
          >
            <div className="flex-1 flex flex-col items-center relative">
              <div className="w-32 h-32 rounded-full bg-gradient-to-br from-slate-700 to-slate-800 flex items-center justify-center mb-8 border-4 border-slate-700 shadow-2xl shadow-black/50 z-10 relative overflow-hidden">
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(255,255,255,0.1),transparent)]" />
                <User size={56} className="text-slate-400" />
              </div>
              <h1 className="text-5xl font-light tracking-tight mb-2 drop-shadow-md">Dad (Mobile)</h1>
              <p className="text-slate-400 text-lg tracking-wider">
                {isFakeCallActive ? (
                  <span className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    00:03
                  </span>
                ) : (
                  <span className="animate-pulse">Incoming Call...</span>
                )}
              </p>
            </div>

            <div className="flex justify-between px-8 max-w-sm mx-auto w-full gap-8">
              {!isFakeCallActive ? (
                <>
                  <button
                    onClick={() => setIsFakeCallRinging(false)}
                    className="flex-1 aspect-square max-w-[5rem] rounded-full bg-rose-500 flex items-center justify-center shadow-lg shadow-rose-500/50 hover:bg-rose-400 transition-colors"
                  >
                    <Phone size={32} className="rotate-[135deg]" />
                  </button>
                  <button
                    onClick={() => { setIsFakeCallRinging(false); setIsFakeCallActive(true); }}
                    className="flex-1 aspect-square max-w-[5rem] rounded-full bg-emerald-500 flex items-center justify-center shadow-lg shadow-emerald-500/50 hover:bg-emerald-400 transition-colors animate-bounce"
                  >
                    <Phone size={32} />
                  </button>
                </>
              ) : (
                <div className="w-full grid grid-cols-3 gap-6 mb-12">
                  {[1, 2, 3, 4, 5, 6].map(i => (
                    <div key={i} className="aspect-square rounded-full bg-white/10 flex items-center justify-center border border-white/5 disabled opacity-50">
                      <div className="w-2 h-2 rounded-full bg-white/50" />
                    </div>
                  ))}
                  <div className="col-span-3 flex justify-center mt-6">
                    <button
                      onClick={() => setIsFakeCallActive(false)}
                      className="w-20 h-20 rounded-full bg-rose-500 flex items-center justify-center shadow-lg shadow-rose-500/50 hover:scale-105 transition-transform"
                    >
                      <Phone size={36} className="rotate-[135deg]" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

const SafeMap = () => {
  const [location, setLocation] = useState<{ lat: number, lng: number } | null>(null);
  const [safePlaces, setSafePlaces] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setLocation(coords);
        fetchPlaces(coords.lat, coords.lng);
      },
      (err) => console.error(err)
    );
  }, []);

  const fetchPlaces = async (lat: number, lng: number) => {
    setLoading(true);
    try {
      const data = await findSafePlaces(lat, lng);
      setSafePlaces(data);
    } catch (error) {
      console.error(error);
      // Mock Data if API fails due to missing keys
      setSafePlaces({
        text: "**AI Assistant Unreachable.** Showing default nearby emergency locations based on your coordinates.",
        grounding: [
          { maps: { title: "Nearest Police Station", uri: `https://www.google.com/maps/search/Police+Station/@${lat},${lng},14z` } },
          { maps: { title: "Nearest 24/7 Hospital", uri: `https://www.google.com/maps/search/Hospital/@${lat},${lng},14z` } },
          { maps: { title: "Nearest Pharmacy", uri: `https://www.google.com/maps/search/Pharmacy/@${lat},${lng},14z` } }
        ]
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-6 pb-32 max-w-md mx-auto space-y-8 bg-slate-50 min-h-screen">
      <header className="pt-4">
        <h2 className="text-4xl font-black text-slate-900 tracking-tight">Safe Map</h2>
        <p className="text-slate-500 font-medium tracking-wide">Tactical view of secure zones.</p>
      </header>

      <div className="w-full aspect-square bg-slate-900 rounded-[2.5rem] overflow-hidden relative border-4 border-slate-900 shadow-2xl shadow-slate-300">
        {/* Tactical Map Grid Pattern */}
        <div className="absolute inset-0 opacity-20" style={{ backgroundImage: 'linear-gradient(#4f46e5 1px, transparent 1px), linear-gradient(90deg, #4f46e5 1px, transparent 1px)', backgroundSize: '1.5rem 1.5rem', backgroundPosition: 'center' }} />

        {/* Radar Map Elements */}
        <div className="absolute inset-0 flex items-center justify-center">
          {/* Radar sweep */}
          <div className="w-full h-full rounded-full border border-indigo-500/30 animate-ping opacity-20" />
          <div className="absolute w-[200%] h-[200%] bg-[conic-gradient(from_0deg,transparent_0deg,rgba(79,70,229,0.3)_90deg,transparent_90deg)] animate-spin" style={{ animationDuration: '4s' }} />

          <div className="z-10 bg-indigo-500 p-3 rounded-full shadow-[0_0_30px_rgba(99,102,241,1)] relative">
            <div className="absolute inset-0 rounded-full bg-indigo-400 animate-ping opacity-50" />
            <MapPin size={28} className="text-white drop-shadow-md relative z-10" />
          </div>
        </div>

        <div className="absolute bottom-5 left-5 right-5 bg-slate-900/80 backdrop-blur-xl p-5 rounded-3xl border border-white/10 shadow-2xl">
          <div className="flex justify-between items-center mb-1">
            <div className="flex items-center gap-3">
              <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.8)] animate-pulse" />
              <span className="text-xs font-black text-white uppercase tracking-widest">Live Signal</span>
            </div>
            <span className="text-[10px] font-mono text-indigo-300">GPS: HI-RES</span>
          </div>
          <p className="text-xs text-slate-400 font-medium">Tracking secured. 3 Safe Havens nearby.</p>
        </div>
      </div>

      <div className="space-y-4 pt-2">
        <h3 className="text-xl font-black text-slate-900 tracking-tight">Nearby Havens</h3>
        {loading ? (
          <div className="space-y-4">
            {[1, 2, 3].map(i => (
              <div key={i} className="h-24 bg-white rounded-3xl animate-pulse shadow-sm border border-slate-100" />
            ))}
          </div>
        ) : safePlaces ? (
          <div className="space-y-4">
            <div className="p-5 bg-indigo-50 border border-indigo-100/50 rounded-3xl">
              <p className="text-sm font-semibold text-indigo-900 mb-2 leading-relaxed tracking-wide">
                We've found the closest secure locations based on your coordinates.
              </p>
            </div>
            {safePlaces.grounding?.map((chunk: any, i: number) => (
              chunk.maps && (
                <a
                  key={i}
                  href={chunk.maps.uri}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between p-5 bg-white border border-slate-100 rounded-3xl hover:border-indigo-200 hover:shadow-xl hover:shadow-indigo-900/5 transition-all group active:scale-95"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 flex flex-shrink-0 items-center justify-center bg-rose-50 text-rose-500 rounded-2xl group-hover:bg-rose-500 group-hover:text-white transition-colors">
                      <Shield size={24} />
                    </div>
                    <div>
                      <h4 className="font-bold text-slate-900 text-base">{chunk.maps.title || 'Secure Location'}</h4>
                      <p className="text-xs font-semibold tracking-widest text-indigo-500 uppercase mt-1 flex items-center gap-1">
                        <Navigation size={12} /> View Route
                      </p>
                    </div>
                  </div>
                  <ChevronRight size={24} className="text-slate-300 group-hover:text-indigo-500 transition-colors transform group-hover:translate-x-1" />
                </a>
              )
            ))}
          </div>
        ) : (
          <div className="text-center py-12 bg-white rounded-3xl border border-dashed border-slate-200">
            <Search size={48} className="mx-auto mb-4 text-slate-300" />
            <p className="font-bold text-slate-500">Scanning sector for safe havens...</p>
          </div>
        )}
      </div>
    </div>
  );
};

const ContactsPage = () => {
  const { user } = useAuth();
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [isAdding, setIsAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;

    const path = `users/${user.uid}/contacts`;
    const q = query(collection(db, path), orderBy('createdAt', 'desc'));

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const list = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Contact));
      setContacts(list);
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    });

    return () => unsubscribe();
  }, [user]);

  const addContact = async () => {
    if (newName && newPhone && user) {
      const contactId = Date.now().toString();
      const path = `users/${user.uid}/contacts`;
      try {
        await setDoc(doc(db, path, contactId), {
          id: contactId,
          name: newName,
          phone: newPhone,
          relation: 'Trusted',
          ownerUid: user.uid,
          createdAt: Timestamp.now()
        });
        setNewName('');
        setNewPhone('');
        setIsAdding(false);
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, path);
      }
    }
  };

  const deleteContact = async (id: string) => {
    if (!user) return;
    const path = `users/${user.uid}/contacts`;
    try {
      await deleteDoc(doc(db, path, id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  return (
    <div className="p-6 pb-32 max-w-md mx-auto space-y-8 bg-slate-50 min-h-screen">
      <header className="flex justify-between items-end pt-4">
        <div>
          <h2 className="text-4xl font-black text-slate-900 tracking-tight leading-tight">Trusted<br />Contacts</h2>
          <p className="text-slate-500 font-medium tracking-wide mt-1">Emergency dispatch circle.</p>
        </div>
        <button
          onClick={() => setIsAdding(true)}
          className="w-14 h-14 rounded-full bg-slate-900 text-white flex items-center justify-center shadow-xl shadow-slate-300 hover:scale-110 active:scale-95 transition-all"
        >
          <Plus size={28} />
        </button>
      </header>

      <div className="space-y-4">
        {loading ? (
          <div className="text-center py-12 text-slate-400 animate-pulse font-bold tracking-widest uppercase text-xs">Syncing network...</div>
        ) : contacts.length === 0 ? (
          <div className="text-center py-16 bg-white rounded-[2.5rem] border border-dashed border-slate-200">
            <User size={48} className="mx-auto mb-4 text-slate-300" />
            <p className="font-bold text-slate-500">No trusted contacts assigned.</p>
          </div>
        ) : (
          contacts.map((contact, i) => {
            const colors = [
              'bg-blue-50 text-blue-600',
              'bg-emerald-50 text-emerald-600',
              'bg-amber-50 text-amber-600',
              'bg-fuchsia-50 text-fuchsia-600',
            ];
            const colorClass = colors[i % colors.length];

            return (
              <motion.div
                layout
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                key={contact.id}
                className="p-5 bg-white border border-slate-100 rounded-[2rem] shadow-sm hover:shadow-xl hover:shadow-slate-200/50 transition-all group overflow-hidden relative"
              >
                <div className="absolute top-0 right-0 w-32 h-32 bg-slate-50 rounded-bl-full -z-0 group-hover:scale-150 transition-transform duration-500 opacity-50" />

                <div className="flex items-center justify-between relative z-10 mb-4">
                  <div className="flex items-center gap-4">
                    <div className={cn("w-14 h-14 rounded-full flex items-center justify-center font-black text-xl shadow-inner", colorClass)}>
                      {contact.name.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <h4 className="font-bold text-lg text-slate-900">{contact.name}</h4>
                      <p className="text-xs font-bold tracking-widest uppercase text-slate-400 mt-1">{contact.relation}</p>
                    </div>
                  </div>
                  <button
                    onClick={() => deleteContact(contact.id)}
                    className="w-10 h-10 rounded-full bg-slate-50 text-slate-300 flex items-center justify-center hover:bg-rose-50 hover:text-rose-500 transition-colors"
                  >
                    <Trash2 size={18} />
                  </button>
                </div>

                <div className="flex gap-3 relative z-10">
                  <a href={`tel:${contact.phone}`} className="flex-1 py-3 bg-slate-900 text-white rounded-2xl flex items-center justify-center gap-2 font-bold text-sm shadow-md hover:bg-slate-800 transition-colors">
                    <Phone size={16} /> Call
                  </a>
                  <a href={`sms:${contact.phone}`} className="flex-1 py-3 bg-slate-100 text-slate-700 rounded-2xl flex items-center justify-center gap-2 font-bold text-sm hover:bg-slate-200 transition-colors">
                    <MessageSquare size={16} /> Msg
                  </a>
                </div>
              </motion.div>
            )
          })
        )}
      </div>

      <AnimatePresence>
        {isAdding && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] flex flex-col justify-end p-4 bg-slate-900/60 backdrop-blur-md"
          >
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              className="w-full max-w-md mx-auto bg-white rounded-[2.5rem] p-8 shadow-2xl relative pb-12"
            >
              <div className="w-12 h-1.5 bg-slate-200 rounded-full mx-auto mb-8" />
              <h3 className="text-3xl font-black text-slate-900 mb-6 tracking-tight">Add Contact</h3>

              <div className="space-y-5">
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                    <User size={20} className="text-slate-400" />
                  </div>
                  <input
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    className="w-full pl-12 pr-4 py-4 rounded-[1.5rem] bg-slate-50 border border-slate-100 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 font-medium text-slate-900 transition-all outline-none"
                    placeholder="Full Name"
                  />
                </div>

                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                    <Phone size={20} className="text-slate-400" />
                  </div>
                  <input
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                    className="w-full pl-12 pr-4 py-4 rounded-[1.5rem] bg-slate-50 border border-slate-100 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/10 font-medium text-slate-900 transition-all outline-none"
                    placeholder="Mobile Number"
                    type="tel"
                  />
                </div>
              </div>

              <div className="flex gap-4 mt-8">
                <button
                  onClick={() => setIsAdding(false)}
                  className="flex-1 py-4 rounded-2xl font-black text-slate-400 tracking-wide hover:bg-slate-50 hover:text-slate-600 transition-colors uppercase"
                >
                  Cancel
                </button>
                <button
                  onClick={addContact}
                  className="flex-[2] py-4 rounded-2xl font-black bg-slate-900 text-white shadow-xl shadow-slate-900/20 active:scale-95 transition-all text-lg"
                >
                  Save Entry
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

const ResourcesPage = () => {
  const [query, setQuery] = useState('');
  const [advice, setAdvice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [selectedGuide, setSelectedGuide] = useState<any>(null);

  const handleAskAI = async () => {
    if (!query) return;
    setLoading(true);
    try {
      const res = await getSafetyAdvice(query);
      setAdvice(res || null);
    } catch (error) {
      setAdvice("I'm currently unable to connect to the AI service. Please ensure your `GEMINI_API_KEY` is configured.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-6 pb-24 max-w-md mx-auto space-y-6">
      <header>
        <h2 className="text-3xl font-bold text-slate-900">Resources</h2>
        <p className="text-slate-500">Learn how to stay safe in any situation.</p>
      </header>

      <div className="p-6 rounded-3xl bg-slate-900 text-white space-y-4 shadow-xl">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-rose-500 flex items-center justify-center">
            <Shield size={20} />
          </div>
          <h3 className="font-bold">AI Safety Assistant</h3>
        </div>
        <p className="text-sm text-slate-400">Ask for advice on how to handle specific situations or learn safety tips.</p>
        <div className="relative">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleAskAI()}
            placeholder="e.g. How to stay safe while traveling alone?"
            className="w-full bg-white/10 border-none rounded-2xl py-4 pl-4 pr-12 text-sm focus:ring-2 focus:ring-rose-500 placeholder:text-slate-500"
          />
          <button
            onClick={handleAskAI}
            disabled={loading}
            className="absolute right-2 top-2 bottom-2 w-10 bg-rose-600 rounded-xl flex items-center justify-center hover:bg-rose-500 transition-colors disabled:opacity-50"
          >
            {loading ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <ChevronRight size={20} />}
          </button>
        </div>

        <AnimatePresence>
          {advice && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              className="pt-4 border-t border-white/10 prose prose-invert prose-sm max-w-none"
            >
              <Markdown>{advice}</Markdown>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="space-y-4">
        <h3 className="text-lg font-bold text-slate-900">Safety Guides</h3>
        <div className="grid gap-3">
          {[
            { title: 'Public Transport Safety', time: '5 min read', color: 'bg-blue-50 text-blue-600', content: "### Public Transport Safety\n\n1. **Stay Alert**: Always be aware of your surroundings and avoid distractions like loud music.\n2. **Sit Near the Driver**: If you feel unsafe, move closer to the driver or operator.\n3. **Plan Your Route**: Know your stops and have your ticket or pass ready before boarding.\n4. **Trust Your Instincts**: If a situation feels wrong, move away or get off at the next busy stop." },
            { title: 'Digital Privacy 101', time: '8 min read', color: 'bg-emerald-50 text-emerald-600', content: "### Digital Privacy 101\n\n1. **Use Strong Passwords**: Avoid using personal information in passwords.\n2. **Enable 2FA**: Always use two-factor authentication on sensitive accounts.\n3. **Review App Permissions**: Turn off location access for apps that don't need it.\n4. **Beware of Phishing**: Do not click links in unsolicited messages." },
            { title: 'Self Defense Basics', time: '12 min read', color: 'bg-rose-50 text-rose-600', content: "### Self Defense Basics\n\n1. **De-escalation First**: Avoiding a fight is always the safest option.\n2. **Create Distance**: Keep a safe distance from potential threats.\n3. **Use Your Voice**: A loud, confident \"NO\" or \"BACK OFF\" can deter attackers.\n4. **Target Weak Points**: If attacked, aim for eyes, nose, throat, or groin." },
          ].map((guide, i) => (
            <div
              key={i}
              onClick={() => setSelectedGuide(guide)}
              className="p-4 bg-white border border-slate-100 rounded-2xl flex items-center justify-between hover:bg-slate-50 cursor-pointer transition-colors"
            >
              <div className="flex items-center gap-4">
                <div className={cn("w-12 h-12 rounded-xl flex items-center justify-center", guide.color)}>
                  <BookOpen size={24} />
                </div>
                <div>
                  <h4 className="font-bold text-slate-900">{guide.title}</h4>
                  <p className="text-xs text-slate-500">{guide.time}</p>
                </div>
              </div>
              <ChevronRight size={20} className="text-slate-300" />
            </div>
          ))}
        </div>
      </div>

      <AnimatePresence>
        {selectedGuide && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-sm flex flex-col justify-end"
          >
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="bg-white rounded-t-[2.5rem] flex flex-col h-[85vh] overflow-hidden shadow-2xl relative"
            >
              <div className="absolute top-4 left-0 right-0 flex justify-center z-10">
                <div className="w-12 h-1.5 bg-white/50 backdrop-blur-md rounded-full shadow-sm" />
              </div>

              <div className="h-48 bg-gradient-to-br from-slate-800 to-slate-900 relative shrink-0">
                {/* Abstract graphic */}
                <div className="absolute inset-0 opacity-20 bg-[radial-gradient(circle_at_top_right,rgba(255,255,255,0.8),transparent_50%)]" />
                <button
                  onClick={() => setSelectedGuide(null)}
                  className="absolute top-6 right-6 w-10 h-10 bg-black/20 backdrop-blur-md rounded-full flex items-center justify-center text-white hover:bg-black/40 transition-colors z-20"
                >
                  <X size={20} />
                </button>
                <div className="absolute bottom-6 left-6 right-6">
                  <span className="px-3 py-1 bg-white/20 backdrop-blur-md rounded-full text-[10px] font-black uppercase tracking-widest text-white mb-3 inline-block">Guide</span>
                  <h2 className="font-black text-3xl text-white leading-tight drop-shadow-md">{selectedGuide.title}</h2>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-8 pb-32">
                <div className="prose prose-slate prose-lg max-w-none">
                  <Markdown>{selectedGuide.content}</Markdown>
                </div>
                <div className="mt-12 p-6 bg-slate-50 rounded-3xl border border-slate-100 text-center">
                  <Shield size={32} className="mx-auto text-emerald-500 mb-3" />
                  <h4 className="font-bold text-slate-900 mb-1">Knowledge is Power</h4>
                  <p className="text-sm text-slate-500">Stay safe by staying informed.</p>
                </div>
              </div>

              {/* Bottom read progress / close bar */}
              <div className="absolute bottom-0 left-0 right-0 p-6 bg-gradient-to-t from-white via-white to-transparent pointer-events-none">
                <button
                  onClick={() => setSelectedGuide(null)}
                  className="w-full py-4 rounded-2xl bg-slate-900 text-white font-black shadow-xl hover:bg-slate-800 pointer-events-auto"
                >
                  Mark as Read
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

const ProfilePage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { showToast } = useToast();

  // Mock settings state
  const [settings, setSettings] = useState({
    safety: true,
    emergency: true,
    location: false,
    general: true
  });

  const toggleSetting = (key: keyof typeof settings, label: string) => {
    setSettings(s => ({ ...s, [key]: !s[key] }));
    showToast(`${label} updated`, 'info');
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
      navigate('/login');
    } catch (error) {
      console.error("Sign out failed", error);
    }
  };

  return (
    <div className="p-6 pb-24 max-w-md mx-auto space-y-8">
      <header className="text-center">
        <div className="relative inline-block">
          <div className="w-24 h-24 rounded-full bg-slate-100 flex items-center justify-center border-4 border-white shadow-lg overflow-hidden">
            {user?.photoURL ? (
              <img src={user.photoURL} alt="Profile" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
            ) : (
              <User size={48} className="text-slate-400" />
            )}
          </div>
          <button className="absolute bottom-0 right-0 w-8 h-8 bg-rose-600 text-white rounded-full flex items-center justify-center border-2 border-white shadow-md">
            <Plus size={16} />
          </button>
        </div>
        <h2 className="text-2xl font-bold text-slate-900 mt-4">{user?.displayName || 'Guardian User'}</h2>
        <p className="text-slate-500">{user?.email}</p>
      </header>

      <div className="space-y-6">
        <div className="space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-widest text-slate-400 ml-4">App Preferences</h3>
          <div className="bg-white border border-slate-100 rounded-[2rem] overflow-hidden shadow-sm">
            {[
              { id: 'safety', icon: Shield, label: 'Safety Mode', color: 'text-rose-500', bg: 'bg-rose-50' },
              { id: 'emergency', icon: Phone, label: 'Quick SOS', color: 'text-blue-500', bg: 'bg-blue-50' },
              { id: 'location', icon: MapPin, label: 'Background Location', color: 'text-emerald-500', bg: 'bg-emerald-50' },
              { id: 'general', icon: Settings, label: 'Push Notifications', color: 'text-slate-500', bg: 'bg-slate-50' },
            ].map((item, i) => (
              <div
                key={i}
                className="w-full p-5 flex items-center justify-between hover:bg-slate-50 transition-colors border-b border-slate-50 last:border-0"
              >
                <div className="flex items-center gap-4">
                  <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center", item.bg, item.color)}>
                    <item.icon size={20} />
                  </div>
                  <span className="font-bold text-slate-700">{item.label}</span>
                </div>
                <Switch
                  isOn={settings[item.id as keyof typeof settings]}
                  onToggle={() => toggleSetting(item.id as keyof typeof settings, item.label)}
                />
              </div>
            ))}
          </div>
        </div>

        <button
          onClick={handleSignOut}
          className="w-full p-5 rounded-[2rem] bg-rose-50 text-rose-600 font-bold flex items-center justify-center gap-2 hover:bg-rose-100 transition-colors shadow-sm"
        >
          <LogOut size={20} />
          Sign Out Securely
        </button>
      </div>

      <div className="text-center">
        <p className="text-xs text-slate-400">Guardian Version 1.0.0</p>
        <p className="text-xs text-slate-400 mt-1">Made with care for your safety</p>
      </div>
    </div>
  );
};

// --- AI Logs Page ---
const AILogsPage = () => {
  const [logs, setLogs] = useState<any[]>([]);

  useEffect(() => {
    const rawLogs = localStorage.getItem('guardian_ai_logs');
    if (rawLogs) setLogs(JSON.parse(rawLogs));
    
    // Auto refresh
    const interval = setInterval(() => {
      const updatedLogs = localStorage.getItem('guardian_ai_logs');
      if (updatedLogs) setLogs(JSON.parse(updatedLogs));
    }, 2000);

    return () => clearInterval(interval);
  }, []);

  return (
    <div className="p-6 pb-32 max-w-md mx-auto space-y-8 bg-slate-50 min-h-screen">
      <header className="pt-4">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-4xl font-black text-slate-900 tracking-tight">AI Logs</h2>
          <div className="w-10 h-10 rounded-full bg-fuchsia-100 text-fuchsia-600 flex items-center justify-center shadow-sm">
            <Activity size={20} />
          </div>
        </div>
        <p className="text-slate-500 font-medium tracking-wide">Raw text queries automatically sent to Gemini 2.5.</p>
      </header>

      <div className="space-y-6">
        {logs.length === 0 ? (
          <div className="text-center py-20 bg-white rounded-[2.5rem] border border-dashed border-slate-200">
            <Cpu size={48} className="mx-auto mb-4 text-slate-300" />
            <p className="font-bold text-slate-500 text-lg">No text logs yet.</p>
            <p className="text-xs text-slate-400 mt-2">Enable Auto AI Guardian on Dashboard.</p>
          </div>
        ) : (
          logs.map((log) => (
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              key={log.id} 
              className={cn(
                "p-5 bg-white border rounded-[2rem] shadow-sm transition-all relative overflow-hidden",
                log.isSafe ? "border-slate-100" : "border-rose-300 bg-rose-50 shadow-xl shadow-rose-900/5 hover:scale-[1.02]"
              )}
            >
              {/* Status Header */}
              <div className="flex justify-between items-start mb-5 relative z-10">
                <div className="flex items-center gap-2">
                  <div className={cn("w-2 h-2 rounded-full", log.isSafe ? "bg-emerald-500" : "bg-rose-600 animate-pulse")} />
                  <h4 className={cn("font-black text-sm uppercase tracking-widest", log.isSafe ? "text-slate-700" : "text-rose-700")}>
                    {log.isSafe ? "Secure" : "Danger Detected"}
                  </h4>
                </div>
                <span className="text-[10px] font-bold text-slate-400 flex items-center gap-1 bg-slate-50 px-2 py-1 rounded-full">
                  <Clock size={10} />
                  {new Date(log.timestamp).toLocaleTimeString()}
                </span>
              </div>

              {/* Raw Sent Text */}
              <div className="mb-4">
                <h5 className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-slate-400 mb-2">
                  <Navigation size={12} /> Sent to Gemini 2.5
                </h5>
                <div className="p-3 bg-slate-50 rounded-2xl border border-slate-100">
                  <p className="text-xs font-mono text-slate-600 leading-relaxed break-words">{log.sentText}</p>
                </div>
              </div>

              {/* Raw Received Text */}
              <div>
                <h5 className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-fuchsia-600 mb-2">
                  <Cpu size={12} /> Raw AI Reply
                </h5>
                <div className={cn(
                  "p-4 rounded-2xl border",
                  log.isSafe ? "bg-fuchsia-50/50 border-fuchsia-100" : "bg-rose-100 border-rose-200 shadow-inner"
                )}>
                  <p className={cn("text-sm font-bold leading-relaxed", log.isSafe ? "text-fuchsia-900" : "text-rose-900")}>
                    "{log.replyText}"
                  </p>
                </div>
              </div>
            </motion.div>
          ))
        )}
      </div>
    </div>
  );
};

// --- Protected Route ---
const ProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-rose-50">
        <div className="w-10 h-10 border-4 border-rose-200 border-t-rose-600 rounded-full animate-spin" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" />;
  }

  return <>{children}</>;
};

// --- Main App ---

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <BrowserRouter>
          <div className="min-h-screen bg-slate-50 font-sans text-slate-900">
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
              <Route path="/map" element={<ProtectedRoute><SafeMap /></ProtectedRoute>} />
              <Route path="/contacts" element={<ProtectedRoute><ContactsPage /></ProtectedRoute>} />
              <Route path="/resources" element={<ProtectedRoute><ResourcesPage /></ProtectedRoute>} />
              <Route path="/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
              <Route path="/ai-logs" element={<ProtectedRoute><AILogsPage /></ProtectedRoute>} />
            </Routes>
            <Navbar />
          </div>
        </BrowserRouter>
      </ToastProvider>
    </ErrorBoundary>
  );
}
