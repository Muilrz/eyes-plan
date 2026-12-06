import { CalendarDays, CalendarRange, Eye, HeartPulse, History as HistoryIcon, Settings as SettingsIcon, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ActionError } from './components/ui';
import { useClock } from './hooks/useClock';
import Today from './pages/Today';
import Schedule from './pages/Schedule';
import History from './pages/History';
import Settings from './pages/Settings';
import { localClock } from './services/timeEngine';
import { useEyeCare } from './stores/useEyeCare';

const navigation = [
  { id: 'today', label: '今日用药', icon: HeartPulse },
  { id: 'schedule', label: '疗程计划', icon: CalendarRange },
  { id: 'history', label: '历史记录', icon: HistoryIcon },
  { id: 'settings', label: '设置', icon: SettingsIcon },
] as const;

type Page = typeof navigation[number]['id'];
type InstallEvent = Event & { prompt: () => Promise<unknown> };

function getPage(id: string): Page {
  return navigation.find((item) => item.id === id)?.id ?? 'today';
}

export default function App() {
  const now = useClock();
  const { data, storageError } = useEyeCare();
  const [route, setRoute] = useState(() => location.hash.slice(1));
  const [routePage, anchor] = route.split('/');
  const page = getPage(routePage);
  const [installEvent, setInstallEvent] = useState<InstallEvent>();
  const [notice, setNotice] = useState<{ text: string; error: boolean }>();
  const dateLabel = new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' }).format(now);

  useEffect(() => {
    const handleRoute = () => setRoute(location.hash.slice(1));
    const captureInstall = (event: Event) => {
      event.preventDefault();
      setInstallEvent(event as InstallEvent);
    };
    const installed = () => setInstallEvent(undefined);
    window.addEventListener('hashchange', handleRoute);
    window.addEventListener('beforeinstallprompt', captureInstall);
    window.addEventListener('appinstalled', installed);
    return () => {
      window.removeEventListener('hashchange', handleRoute);
      window.removeEventListener('beforeinstallprompt', captureInstall);
      window.removeEventListener('appinstalled', installed);
    };
  }, []);

  useEffect(() => {
    const destination = anchor ? document.getElementById(anchor) : null;
    if (destination) destination.scrollIntoView({ block: 'start' });
    else window.scrollTo(0, 0);
  }, [routePage, anchor]);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = data.prefs.theme;
    root.dataset.font = data.prefs.font;
    const color = window.matchMedia('(prefers-color-scheme: dark)');
    const update = () => {
      const dark = data.prefs.theme === 'dark' || (data.prefs.theme === 'system' && color.matches);
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#23141d' : '#fff0f5');
    };
    update();
    color.addEventListener('change', update);
    return () => color.removeEventListener('change', update);
  }, [data.prefs.theme, data.prefs.font]);

  useEffect(() => {
    if (!notice || notice.error) return;
    const timer = window.setTimeout(() => setNotice(undefined), 3500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  async function run(action: () => Promise<void>, message?: string) {
    try {
      await action();
      if (message) setNotice({ text: message, error: false });
      return true;
    } catch (error) {
      setNotice({ text: error instanceof Error ? error.message : '操作失败，请重试。', error: true });
      return false;
    }
  }

  const props = { data, now, run };
  return <ActionError.Provider value={notice?.error ? notice : undefined}>
    <header className="app-header">
      <div className="shell header-inner">
        <a href="#today" className="brand" aria-label="EyeCare 首页">
          <span className="brand-mark"><Eye size={25} strokeWidth={2.1} /></span>
          <span><strong>EyeCare<span className="brand-dot">.</span></strong><small>术后用药管理</small></span>
        </a>
        <div className="local-date"><CalendarDays size={18} /><span>{dateLabel}</span><time>{localClock(now)}</time></div>
      </div>
    </header>
    <main className="shell main-content" id="main-content">
      {storageError && <p className="alert" role="alert">{storageError}</p>}
      {page === 'today' && <Today {...props} />}
      {page === 'schedule' && <Schedule {...props} />}
      {page === 'history' && <History {...props} />}
      {page === 'settings' && <Settings {...props} install={installEvent && (() => {
        void run(async () => { await installEvent.prompt(); setInstallEvent(undefined); });
      })} />}
    </main>
    <nav className="bottom-nav" aria-label="主要导航">
      <div className="nav-inner">
        {navigation.map(({ id, label, icon: Icon }) => <a href={'#' + id} key={id} aria-current={id === page ? 'page' : undefined}>
          <span className="nav-icon"><Icon size={23} strokeWidth={id === page ? 2.5 : 1.9} /></span><span>{label}</span>
        </a>)}
      </div>
    </nav>
    {notice && <div className={'toast ' + (notice.error ? 'error' : '')} role={notice.error ? 'alert' : 'status'}>
      <span>{notice.text}</span><button type="button" className="icon-button compact" aria-label="关闭消息" onClick={() => setNotice(undefined)}><X size={17} /></button>
    </div>}
  </ActionError.Provider>;
}

