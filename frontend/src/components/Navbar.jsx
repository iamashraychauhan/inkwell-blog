import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { useTheme } from "../hooks/index.js";
import Avatar from "./Avatar.jsx";
import { Icon } from "./Icons.jsx";

export default function Navbar({ onSearch }) {
  const { user, logout, hasRole } = useAuth();
  const [theme, toggleTheme] = useTheme();
  const [menu, setMenu] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const menuRef = useRef(null);
  const navigate = useNavigate();
  const isMac = typeof navigator !== "undefined" && /Mac/.test(navigator.platform);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    const onClick = (e) => menuRef.current && !menuRef.current.contains(e.target) && setMenu(false);
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("mousedown", onClick);
    return () => {
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("mousedown", onClick);
    };
  }, []);

  return (
    <header className={`nav ${scrolled ? "nav--scrolled" : ""}`}>
      <div className="container nav__inner">
        <Link to="/" className="brand" aria-label="Inkwell home">
          <span className="brand__mark" aria-hidden />
          <span className="brand__word">Inkwell</span>
        </Link>

        <nav className="nav__links">
          <NavLink to="/" end>Stories</NavLink>
          {hasRole("author") && <NavLink to="/dashboard">Dashboard</NavLink>}
        </nav>

        <div className="nav__actions">
          <button className="search-trigger" onClick={onSearch} aria-label="Search">
            <Icon.Search />
            <span className="search-trigger__label">Search stories</span>
            <kbd>{isMac ? "⌘" : "Ctrl"} K</kbd>
          </button>

          <button className="icon-btn" onClick={toggleTheme} aria-label="Toggle dark mode" title="Toggle theme">
            {theme === "dark" ? <Icon.Sun /> : <Icon.Moon />}
          </button>

          {hasRole("author") && (
            <Link to="/write" className="btn btn--ink btn--sm nav__write">
              <Icon.Pen /> Write
            </Link>
          )}

          {user ? (
            <div className="menu" ref={menuRef}>
              <button className="menu__trigger" onClick={() => setMenu((m) => !m)} aria-expanded={menu}>
                <Avatar user={user} size={34} />
              </button>
              {menu && (
                <div className="menu__panel" onClick={() => setMenu(false)}>
                  <div className="menu__head">
                    <strong>@{user.username}</strong>
                    <span className={`role role--${user.role}`}>{user.role}</span>
                  </div>
                  <Link to={`/u/${user.username}`}>Your profile</Link>
                  {hasRole("author") && <Link to="/dashboard">Dashboard</Link>}
                  {hasRole("editor") && <Link to="/dashboard?tab=moderation">Moderation</Link>}
                  {hasRole("admin") && <Link to="/dashboard?tab=people">People &amp; roles</Link>}
                  <Link to="/settings">Settings</Link>
                  <button onClick={() => { logout(); navigate("/"); }}>Sign out</button>
                </div>
              )}
            </div>
          ) : (
            <div className="nav__auth">
              <Link to="/login" className="link-quiet">Sign in</Link>
              <Link to="/register" className="btn btn--accent btn--sm">Join</Link>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
