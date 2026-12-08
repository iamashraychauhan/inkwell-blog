import { Link } from "react-router-dom";

export default function Footer() {
  return (
    <footer className="footer">
      <div className="container footer__inner">
        <div>
          <div className="footer__word">Inkwell<span>.</span></div>
          <p className="footer__tag">Stories worth the second read.</p>
        </div>
        <div className="footer__cols">
          <div>
            <h4>Read</h4>
            <Link to="/">Latest</Link>
            <Link to="/?ordering=-views_count">Most read</Link>
          </div>
          <div>
            <h4>Write</h4>
            <Link to="/write">New story</Link>
            <Link to="/dashboard">Dashboard</Link>
          </div>
          <div>
            <h4>Shortcuts</h4>
            <span><kbd>⌘</kbd> <kbd>K</kbd> search</span>
            <span><kbd>/</kbd> quick find</span>
          </div>
        </div>
      </div>
      <div className="container footer__base">
        <span>© {new Date().getFullYear()} Inkwell</span>
        <span>Django · DRF · PostgreSQL · React</span>
      </div>
    </footer>
  );
}
