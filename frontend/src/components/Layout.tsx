import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { HomeIcon, Logo, PlusIcon, SearchIcon, UserIcon } from "./Icons";
import { Avatar } from "./ui";

function HeaderSearch() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const location = useLocation();
  const [q, setQ] = useState(location.pathname === "/recherche" ? params.get("q") ?? "" : "");
  useEffect(() => {
    if (location.pathname !== "/recherche") setQ("");
  }, [location.pathname]);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    navigate(`/recherche${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ""}`);
  };
  return (
    <form className="nav-search" role="search" onSubmit={submit}>
      <label className="search">
        <SearchIcon color="#6B7280" />
        <input
          aria-label="Rechercher un prompt"
          placeholder="Rechercher un prompt, un tag, un auteur…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </label>
    </form>
  );
}

function UserMenu() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const location = useLocation();
  useEffect(() => {
    setOpen(false);
  }, [location]);
  useEffect(() => {
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);
  if (!user) {
    return (
      <Link to="/connexion" className="btn btn-ghost">
        Se connecter
      </Link>
    );
  }
  return (
    <div className="menu" ref={ref}>
      <button
        className="avatar avatar-40"
        style={{ padding: 0, border: "2px solid #fff", boxShadow: "0 0 0 1px var(--border)", background: "none" }}
        aria-label="Menu du compte"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <Avatar name={user.username} size={40} />
      </button>
      {open && (
        <div className="menu-panel">
          <Link to="/profil">Mon profil</Link>
          <Link to="/profil?onglet=parametres">Paramètres et clés API</Link>
          <Link to="/playground">Playground</Link>
          {user.is_admin && <Link to="/admin">Administration</Link>}
          <button onClick={logout}>Se déconnecter</button>
        </div>
      )}
    </div>
  );
}

export function Layout() {
  const location = useLocation();
  const { user } = useAuth();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);
  const hasVoteBar = location.pathname.startsWith("/prompts/") && !location.pathname.endsWith("/modifier");
  return (
    <div className={`app${hasVoteBar ? " has-vote-bar" : ""}`}>
      <a href="#contenu" className="sr-only">Aller au contenu</a>
      <header className="nav">
        <div className="container">
          <Link to="/" className="brand">
            <Logo />
            ThePromptVerse
          </Link>
          <nav className="nav-links" aria-label="Navigation principale">
            <NavLink to="/" end>Découvrir</NavLink>
            <NavLink to="/recherche">Catégories</NavLink>
            <NavLink to="/forum">Forum</NavLink>
          </nav>
          <HeaderSearch />
          <div className="nav-actions">
            <Link to="/publier" className="btn btn-primary" style={{ height: 44, padding: "0 20px", fontSize: 15 }}>
              <PlusIcon /> Publier
            </Link>
            <UserMenu />
          </div>
        </div>
      </header>
      <main id="contenu">
        <Outlet />
      </main>
      <footer className="footer">
        <div className="container">
          <span>© {new Date().getFullYear()} ThePromptVerse · Tous droits réservés</span>
          <nav aria-label="Liens secondaires">
            <Link to="/a-propos">À propos</Link>
            <Link to="/regles">Règles de la communauté</Link>
            <Link to="/mentions-legales">Mentions légales</Link>
            <Link to="/confidentialite">Confidentialité</Link>
          </nav>
        </div>
      </footer>
      <nav className="bottom-nav" aria-label="Navigation mobile">
        <NavLink to="/" end><HomeIcon />Découvrir</NavLink>
        <NavLink to="/recherche"><SearchIcon size={22} />Recherche</NavLink>
        <NavLink to="/publier"><PlusIcon size={22} />Publier</NavLink>
        <NavLink to={user ? "/profil" : "/connexion"}><UserIcon />Profil</NavLink>
      </nav>
    </div>
  );
}
