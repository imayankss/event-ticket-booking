import { NavLink } from 'react-router-dom';
import { useAuth } from '../auth';
import { useTheme } from '../theme';

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `text-sm font-medium ${isActive ? 'text-accent' : 'text-muted hover:text-ink'}`;

export function Navbar() {
  const { user, logout } = useAuth();
  const { dark, toggle } = useTheme();
  return (
    <header className="sticky top-0 z-10 border-b border-line bg-surface/80 backdrop-blur">
      <nav className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-3 sm:gap-6">
        <span className="text-lg font-bold tracking-tight">ticket<span className="text-accent">ly</span></span>
        <NavLink to="/" end className={linkClass}>Events</NavLink>
        <NavLink to="/bookings" className={linkClass}>My Bookings</NavLink>
        {user!.role === 'admin' && <NavLink to="/admin" className={linkClass}>Organizer</NavLink>}
        <div className="ml-auto flex items-center gap-2">
          <span className="mr-2 hidden text-sm text-muted md:block">
            {user!.name} {user!.role === 'admin' && <span className="badge ml-1">admin</span>}
          </span>
          <button className="btn-ghost px-3" onClick={toggle} aria-label="Toggle dark mode">{dark ? '☀️' : '🌙'}</button>
          <button className="btn-ghost" onClick={logout}>Log out</button>
        </div>
      </nav>
    </header>
  );
}
