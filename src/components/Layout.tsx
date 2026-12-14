import { NavLink, Outlet } from 'react-router-dom';
import Banners from './Banners';

const DISCLAIMER =
  'Estimates only. This app is not medical advice and is not a reliable form of birth control. Talk to a doctor for health decisions.';

const tabs = [
  { to: '/', label: 'Home', icon: '⌂' },
  { to: '/calendar', label: 'Calendar', icon: '▦' },
  { to: '/meds', label: 'Meds', icon: '✚' },
  { to: '/insights', label: 'Insights', icon: '◧' },
  { to: '/settings', label: 'Settings', icon: '⚙' },
];

export default function Layout() {
  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="sidebar-title retro">Ylya&apos;s Tracker</div>
        <nav className="sidebar-nav" aria-label="Main">
          {tabs.map((t) => (
            <NavLink key={t.to} to={t.to} end={t.to === '/'}>
              <span aria-hidden>{t.icon}</span> {t.label}
            </NavLink>
          ))}
        </nav>
      </aside>
      <div className="main-col">
        <Banners />
        <main className="content">
          <Outlet />
        </main>
        <footer className="disclaimer">{DISCLAIMER}</footer>
      </div>
      <nav className="tabbar" aria-label="Main">
        {tabs.map((t) => (
          <NavLink key={t.to} to={t.to} end={t.to === '/'}>
            <span aria-hidden>{t.icon}</span>
            <span>{t.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
