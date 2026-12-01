(() => {
  const SUPABASE_URL = "https://uyiatkfiktmxdrzcalxb.supabase.co";
  const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_JXFR0CnNC7PzA-u27rl2hA_JG-DgfkJ";
  const ALLOWED_EMAIL = "mariolik@hotmail.it";
  const client = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
  const $ = (id) => document.getElementById(id);
  let isSignup = false;

  $("connection-status").textContent = "Servizio configurato";
  $("toggle-auth").addEventListener("click", () => {
    isSignup = !isSignup;
    $("auth-title").textContent = isSignup ? "Crea account" : "Accedi";
    $("auth-submit").textContent = isSignup ? "Crea account" : "Accedi";
    $("toggle-auth").textContent = isSignup ? "Hai già un account? Accedi" : "Primo accesso? Crea il tuo account";
    $("auth-message").textContent = "";
  });

  $("auth-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const email = $("email").value.trim().toLowerCase();
    const password = $("password").value;
    $("auth-submit").disabled = true;
    $("auth-message").textContent = "Operazione in corso…";
    try {
      if (email !== ALLOWED_EMAIL) throw new Error("Questo indirizzo email non è autorizzato.");
      const result = isSignup
        ? await client.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin } })
        : await client.auth.signInWithPassword({ email, password });
      if (result.error) throw result.error;
      if (isSignup && !result.data.session) {
        $("auth-message").textContent = "Registrazione avviata. Controlla la casella email e conferma l'indirizzo prima di accedere.";
      } else {
        $("auth-message").textContent = "";
        await renderApp();
      }
    } catch (error) {
      $("auth-message").textContent = error.message || "Errore durante l'autenticazione.";
    } finally {
      $("auth-submit").disabled = false;
    }
  });

  $("logout").addEventListener("click", async () => {
    await client.auth.signOut();
    $("app-view").hidden = true;
    $("auth-view").hidden = false;
  });

  $("asset-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const { data: { user } } = await client.auth.getUser();
    if (!user || user.email?.toLowerCase() !== ALLOWED_EMAIL) return;
    const symbol = $("asset-symbol").value.trim().toUpperCase();
    const name = $("asset-name").value.trim();
    const { error } = await client.from("assets").insert({ user_id: user.id, symbol, name, asset_type: "stock", currency: "EUR" });
    if (error) { alert(error.message); return; }
    $("asset-form").reset();
    await loadDashboard(user);
  });

  async function loadDashboard(user) {
    const [assets, reports, ipos] = await Promise.all([
      client.from("assets").select("id,symbol,name,exchange,currency").order("created_at", { ascending: false }),
      client.from("research_reports").select("id,title,verdict,researched_at").order("researched_at", { ascending: false }).limit(5),
      client.from("ipo_candidates").select("id", { count: "exact", head: true })
    ]);
    if (assets.error || reports.error || ipos.error) {
      $("assets-list").textContent = "Impossibile caricare i dati. Verifica la configurazione Supabase.";
      return;
    }
    $("asset-count").textContent = assets.data.length;
    $("report-count").textContent = reports.data.length;
    $("ipo-count").textContent = ipos.count ?? 0;
    $("assets-list").innerHTML = assets.data.length ? assets.data.map(a =>
      '<div class="asset-row"><div><strong>' + escapeHtml(a.symbol) + '</strong><small>' + escapeHtml(a.name) + '</small></div><small>' + escapeHtml(a.currency || "—") + '</small></div>'
    ).join("") : "Nessuno strumento inserito.";
    $("reports-list").innerHTML = reports.data.length ? reports.data.map(r =>
      '<div class="report-row"><div><strong>' + escapeHtml(r.title) + '</strong><small>' + new Date(r.researched_at).toLocaleDateString("it-IT") + '</small></div><small>' + escapeHtml(r.verdict) + '</small></div>'
    ).join("") : "Nessuna analisi ancora disponibile.";
    $("user-email").textContent = user.email || "";
  }

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
  }

  async function renderApp() {
    const { data: { user } } = await client.auth.getUser();
    if (!user || user.email?.toLowerCase() !== ALLOWED_EMAIL) {
      await client.auth.signOut();
      $("auth-view").hidden = false;
      $("app-view").hidden = true;
      return;
    }
    $("auth-view").hidden = true;
    $("app-view").hidden = false;
    await loadDashboard(user);
  }

  client.auth.onAuthStateChange((_event, session) => {
    if (session?.user) renderApp();
  });
  renderApp();
})();
