import { useEffect, useState } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import Navbar from "./components/Navbar.jsx";
import Footer from "./components/Footer.jsx";
import SearchPalette from "./components/SearchPalette.jsx";
import { useAuth } from "./context/AuthContext.jsx";
import Home from "./pages/Home.jsx";
import PostPage from "./pages/PostPage.jsx";
import Editor from "./pages/Editor.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import AuthorPage from "./pages/AuthorPage.jsx";
import { Login, Register } from "./pages/Auth.jsx";
import Settings from "./pages/Settings.jsx";
import NotFound from "./pages/NotFound.jsx";

/** Route guard: signed in, and at least `role`. */
function RequireRole({ role = "reader", children }) {
  const { user, loading, hasRole } = useAuth();
  const location = useLocation();
  if (loading) return <div className="page-loader"><span /></div>;
  if (!user) return <Navigate to="/login" state={{ from: location }} replace />;
  if (!hasRole(role)) return <NotFound forbidden />;
  return children;
}

export default function App() {
  const [paletteOpen, setPaletteOpen] = useState(false);
  const { pathname } = useLocation();

  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
      if (e.key === "/" && !["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName)) {
        e.preventDefault();
        setPaletteOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const bare = pathname === "/login" || pathname === "/register";

  return (
    <>
      {!bare && <Navbar onSearch={() => setPaletteOpen(true)} />}
      <main className={bare ? "" : "main"}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/p/:slug" element={<PostPage />} />
          <Route path="/u/:username" element={<AuthorPage />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/write" element={<RequireRole role="author"><Editor /></RequireRole>} />
          <Route path="/write/:slug" element={<RequireRole role="author"><Editor /></RequireRole>} />
          <Route path="/dashboard" element={<RequireRole role="author"><Dashboard /></RequireRole>} />
          <Route path="/settings" element={<RequireRole><Settings /></RequireRole>} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      {!bare && <Footer />}
      {paletteOpen && <SearchPalette onClose={() => setPaletteOpen(false)} />}
    </>
  );
}
