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
        ? await client.auth.signUp({ email, password, options: { emailRedirectTo: window.location.href } })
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

  $("assets-list").addEventListener("click", async (event) => {
    const button = event.target.closest("[data-sync-asset], [data-sync-price]");
    if (!button) return;
    const assetId = button.dataset.syncAsset || button.dataset.syncPrice;
    const isPrice = Boolean(button.dataset.syncPrice);
    button.disabled = true;
    button.textContent = "Aggiornamento…";
    try {
      const { data, error } = isPrice
        ? await client.functions.invoke("market-data", { body: { action: "price", asset_id: assetId } })
        : await client.functions.invoke("sync-fundamentals", { body: { asset_id: assetId } });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      $("market-message").textContent = data.message || data.error || (data.status === "success"
        ? (isPrice ? "Storico prezzi aggiornato: " + data.rows_saved + " sedute." : "Aggiornati " + data.saved + " dati societari da SEC EDGAR.")
        : "Nessun dato aggiornato: " + (data.message || data.status || "risposta non disponibile") + ".");
      await loadFundamentals();
      await loadPriceHistory();
    } catch (error) {
      $("market-message").textContent = "Aggiornamento non riuscito: " + (error.message || "errore di connessione");
    } finally {
      button.disabled = false;
      button.textContent = isPrice ? "Aggiorna prezzi" : "Aggiorna SEC";
    }
  });

  $("sync-fred").addEventListener("click", async () => {
    const button = $("sync-fred");
    button.disabled = true;
    button.textContent = "Aggiornamento…";
    try {
      const { data, error } = await client.functions.invoke("market-data", { body: { action: "macro" } });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      $("fred-message").textContent = data.status === "success" ? "Aggiornate " + data.observations + " osservazioni macro da FRED." : data.message || data.status;
      await loadFred();
    } catch (error) {
      $("fred-message").textContent = "Errore FRED: " + (error.message || "connessione non riuscita");
    } finally {
      button.disabled = false;
      button.textContent = "Aggiorna FRED";
    }
  });

  $("sync-ecb").addEventListener("click", async () => {
    const button = $("sync-ecb");
    button.disabled = true;
    button.textContent = "Aggiornamento…";
    try {
      const { data, error } = await client.functions.invoke("market-data", { body: { action: "ecb" } });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      $("ecb-message").textContent = "Aggiornati " + data.series + " cambi di riferimento dalla BCE.";
      await loadEcb();
    } catch (error) {
      $("ecb-message").textContent = "Errore BCE: " + (error.message || "connessione non riuscita");
    } finally {
      button.disabled = false;
      button.textContent = "Aggiorna cambi BCE";
    }
  });

  async function loadDashboard(user) {
    const [assets, reports, ipos] = await Promise.all([
      client.from("assets").select("id,symbol,name,exchange,currency,asset_type,notes").order("created_at", { ascending: false }),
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
      '<div class="asset-row"><div><strong>' + escapeHtml(a.symbol) + '</strong><small>' + escapeHtml(a.name) + (a.notes ? ' · ' + escapeHtml(a.notes) : '') + '</small></div><div class="asset-actions"><small>' + escapeHtml(a.currency || "—") + '</small><button class="mini-button" type="button" data-sync-asset="' + escapeHtml(a.id) + '">Aggiorna SEC</button><button class="mini-button" type="button" data-sync-price="' + escapeHtml(a.id) + '">Aggiorna prezzi</button></div></div>'
    ).join("") : "Nessuno strumento inserito.";
    $("reports-list").innerHTML = reports.data.length ? reports.data.map(r =>
      '<div class="report-row"><div><strong>' + escapeHtml(r.title) + '</strong><small>' + new Date(r.researched_at).toLocaleDateString("it-IT") + '</small></div><small>' + escapeHtml(r.verdict) + '</small></div>'
    ).join("") : "Nessuna analisi ancora disponibile.";
    $("user-email").textContent = user.email || "";
    await loadFundamentals();
    await loadPriceHistory();
    await loadEcb();
    await loadFred();
  }

  async function loadFundamentals() {
    const { data, error } = await client.from("market_fundamentals")
      .select("asset_id,metric,metric_label,value,unit,period_end,source,source_url")
      .order("period_end", { ascending: false }).limit(100);
    if (error) {
      $("fundamentals-list").textContent = "Dati fondamentali non disponibili: " + error.message;
      return;
    }
    if (!data?.length) {
      $("fundamentals-list").textContent = "Nessun dato ancora acquisito. Inserisci un ticker USA nella watchlist e premi «Aggiorna SEC».";
      return;
    }
    const latest = new Map();
    for (const row of data) {
      const key = row.asset_id + ":" + row.metric;
      if (!latest.has(key)) latest.set(key, row);
    }
    const rows = [...latest.values()];
    $("fundamentals-list").innerHTML = rows.map(row =>
      '<div class="fundamental-row"><div><strong>' + escapeHtml(row.metric_label) + '</strong><small>' + escapeHtml(row.period_end) + ' · ' + escapeHtml(row.source) + '</small></div><strong>' + formatValue(row.value, row.unit) + '</strong></div>'
    ).join("");
  }

  async function loadPriceHistory() {
    const { data, error } = await client.from("price_history")
      .select("asset_id,trade_date,close,volume,currency,source")
      .order("trade_date", { ascending: false }).limit(80);
    if (error) { $("price-history-list").textContent = "Storico non disponibile: " + error.message; return; }
    if (!data?.length) { $("price-history-list").textContent = "Nessuno storico ancora disponibile. Inserisci ALPHA_VANTAGE_API_KEY nei Secrets Supabase e aggiorna i prezzi."; return; }
    $("price-history-list").innerHTML = data.slice(0,30).map(row =>
      '<div class="fundamental-row"><div><strong>' + escapeHtml(row.trade_date) + '</strong><small>' + escapeHtml(row.source) + '</small></div><strong>' + Number(row.close).toLocaleString("it-IT",{maximumFractionDigits:4}) + ' ' + escapeHtml(row.currency) + '</strong></div>'
    ).join("");
  }

  async function loadEcb() {
    const { data, error } = await client.from("macro_observations")
      .select("series,label,observation_date,value,unit,source").like("series","EXR.%")
      .order("observation_date", { ascending: false }).limit(100);
    if (error) { $("ecb-list").textContent = "Dati BCE non disponibili: " + error.message; return; }
    const latest = new Map();
    for (const row of data || []) if (!latest.has(row.series)) latest.set(row.series,row);
    const rows=[...latest.values()];
    $("ecb-list").innerHTML = rows.length ? rows.map(row =>
      '<div class="fundamental-row"><div><strong>' + escapeHtml(row.label) + '</strong><small>' + escapeHtml(row.observation_date) + '</small></div><strong>' + Number(row.value).toLocaleString("it-IT",{maximumFractionDigits:4}) + '</strong></div>'
    ).join("") : "Nessun cambio BCE acquisito. Premi «Aggiorna cambi BCE».";
  }

  async function loadFred() {
    const { data, error } = await client.from("macro_observations")
      .select("series,label,observation_date,value,unit,source")
      .like("series","FRED:%").order("observation_date", { ascending: false }).limit(100);
    if (error) { $("fred-list").textContent = "Dati FRED non disponibili: " + error.message; return; }
    const latest = new Map();
    for (const row of data || []) if (!latest.has(row.series)) latest.set(row.series,row);
    const rows=[...latest.values()];
    $("fred-list").innerHTML = rows.length ? rows.map(row =>
      '<div class="fundamental-row"><div><strong>' + escapeHtml(row.label) + '</strong><small>' + escapeHtml(row.observation_date) + ' · ' + escapeHtml(row.source) + '</small></div><strong>' + Number(row.value).toLocaleString("it-IT",{maximumFractionDigits:3}) + ' ' + escapeHtml(row.unit) + '</strong></div>'
    ).join("") : "Nessun indicatore FRED acquisito. Configura FRED_API_KEY e premi «Aggiorna FRED».";
  }

  function formatValue(value, unit) {
    const number = Number(value);
    if (!Number.isFinite(number)) return escapeHtml(value);
    if (unit === "USD/shares") return number.toLocaleString("it-IT", { maximumFractionDigits: 3 }) + " USD/azione";
    return new Intl.NumberFormat("it-IT", { notation: "compact", maximumFractionDigits: 2 }).format(number) + " USD";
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