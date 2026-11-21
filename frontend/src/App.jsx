import { useEffect, useState } from "react";
import { ensureCsrf, getMe, login, logout } from "./api.js";

// App mínimo de prova da integração (sessão + CSRF + /api/v1/me/ + /media).
// As telas do CRM serão feitas pelo time de front; veja docs/frontend-contract.md.

const ROLE_LABELS = {
  seller: "Vendedor",
  supervisor: "Supervisor",
  configurator: "Configurador",
  developer: "Desenvolvedor",
};

function Login({ onLogin }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      onLogin(await login(username, password));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card" onSubmit={submit}>
      <h1>Entrar</h1>
      <label>
        Usuário
        <input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required />
      </label>
      <label>
        Senha
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
          required
        />
      </label>
      {error && <p className="error">{error}</p>}
      <button disabled={busy}>{busy ? "Entrando..." : "Entrar"}</button>
    </form>
  );
}

function Me({ me, onLogout }) {
  const initial = (me.name || me.username).slice(0, 1).toUpperCase();
  return (
    <div className="card">
      <div className="me">
        {me.avatar ? <img className="avatar" src={me.avatar} alt="" /> : <span className="avatar">{initial}</span>}
        <div>
          <h1>{me.name}</h1>
          <p className="muted">
            @{me.username}
            {me.email && ` · ${me.email}`}
          </p>
        </div>
      </div>
      <h2>Papéis</h2>
      <ul className="roles">
        {Object.entries(ROLE_LABELS).map(([key, label]) => (
          <li key={key} className={me.roles[key] ? "on" : "off"}>
            {me.roles[key] ? "✓" : "—"} {label}
          </li>
        ))}
      </ul>
      {me.is_superuser && <p className="muted">Superusuário</p>}
      <button onClick={onLogout}>Sair</button>
    </div>
  );
}

export default function App() {
  const [me, setMe] = useState(undefined); // undefined = carregando, null = deslogado

  useEffect(() => {
    ensureCsrf()
      .then(getMe)
      .then(setMe)
      .catch(() => setMe(null));
  }, []);

  async function handleLogout() {
    await logout();
    setMe(null);
  }

  return (
    <main>
      <header>simple-crm · front React (prova de integração)</header>
      {me === undefined && <p className="muted">Carregando...</p>}
      {me === null && <Login onLogin={setMe} />}
      {me && <Me me={me} onLogout={handleLogout} />}
    </main>
  );
}
