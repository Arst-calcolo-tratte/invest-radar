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

  $("research-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const { data: { user } } = await client.auth.getUser();
    if (!user || user.email?.toLowerCase() !== ALLOWED_EMAIL) return;
    const value = (id) => $(id).value.trim();
    const num = (id) => value(id) === "" ? null : Number(value(id));
    const risks = value("research-risks").split("\n").map(x => x.trim()).filter(Boolean);
    const sources = value("research-sources").split("\n").map(url => url.trim()).filter(url => /^https?:\/\//i.test(url)).map(url => ({ url }));
    const entryLow = num("research-entry-low"), entryHigh = num("research-entry-high");
    if (entryLow !== null && entryHigh !== null && entryLow > entryHigh) {
      $("research-message").textContent = "L'ingresso minimo non può superare quello massimo.";
      return;
    }
    const button = $("research-save");
    button.disabled = true;
    button.textContent = "Salvataggio…";
    $("research-message").textContent = "";
    try {
      const row = {
        user_id: user.id,
        asset_id: value("research-asset") || null,
        report_type: value("research-type"),
        verdict: value("research-verdict"),
        current_price: num("research-price"),
        entry_low: entryLow,
        entry_high: entryHigh,
        target_price: num("research-target"),
        invalidation_price: num("research-invalidation"),
        currency: value("research-currency") || "EUR",
        risk_level: value("research-risk") || null,
        horizon_months: num("research-horizon"),
        title: value("research-title"),
        executive_summary: value("research-summary") || null,
        investment_thesis: value("research-thesis") || null,
        risks,
        fundamentals: { notes: value("research-fundamentals") },
        technicals: { notes: value("research-technicals") },
        scenarios: { bull: value("research-bull"), base: value("research-base"), bear: value("research-bear") },
        sources
      };
      const { error } = await client.from("research_reports").insert(row);
      if (error) throw error;
      $("research-form").reset();
      $("research-currency").value = "USD";
      $("research-message").textContent = "Analisi salvata correttamente.";
      await loadDashboard(user);
    } catch (error) {
      $("research-message").textContent = "Salvataggio non riuscito: " + (error.message || "errore");
    } finally {
      button.disabled = false;
      button.textContent = "Salva analisi";
    }
  });

  $("sync-watchlist").addEventListener("click", async () => {
    const button=$("sync-watchlist"), status=$("market-message");
    button.disabled=true; const original=button.textContent; button.textContent="Aggiornamento in corso…";
    try {
      const {data:{user}}=await client.auth.getUser();
      if(!user || user.email?.toLowerCase()!==ALLOWED_EMAIL) throw new Error("Utente non autorizzato.");
      const {data:assets,error}=await client.from("assets").select("id,symbol,name,asset_type").eq("user_id",user.id).order("symbol");
      if(error) throw error;
      let pricesOk=0, pricesFail=0, secOk=0, secSkip=0, secFail=0;
      const issues=[];
      for(let i=0;i<assets.length;i++){
        const a=assets[i]; status.textContent="Prezzi "+(i+1)+"/"+assets.length+": "+a.symbol;
        try{
          const r=await client.functions.invoke("market-data",{body:{action:"price",asset_id:a.id}});
          if(r.error || r.data?.error || r.data?.status!=="success") throw new Error(r.data?.error || r.error?.message || r.data?.status || "risposta non valida");
          pricesOk++;
        }catch(e){pricesFail++;issues.push(a.symbol+" prezzi: "+(e.message||"errore"));}
        await new Promise(resolve=>setTimeout(resolve,12500));
      }
      for(let i=0;i<assets.length;i++){
        const a=assets[i]; status.textContent="Fondamentali "+(i+1)+"/"+assets.length+": "+a.symbol;
        try{
          const r=await client.functions.invoke("sync-fundamentals",{body:{asset_id:a.id}});
          if(r.error || r.data?.error) throw new Error(r.data?.error || r.error?.message || "errore");
          if(r.data?.status==="success") secOk++;
          else {secSkip++;if(r.data?.message)issues.push(a.symbol+" fondamentali: "+r.data.message);}
        }catch(e){secFail++;issues.push(a.symbol+" fondamentali: "+(e.message||"errore"));}
        await new Promise(resolve=>setTimeout(resolve,350));
      }
      await loadDashboard(user);
      status.textContent="Completato: prezzi "+pricesOk+"/"+assets.length+" (errori "+pricesFail+"); fondamentali SEC "+secOk+" (non coperti/non disponibili "+secSkip+", errori "+secFail+"). "+(issues.length?issues.slice(0,5).join(" | "):"Nessuna anomalia segnalata.")+(issues.length>5?" …":"");
    }catch(e){status.textContent="Aggiornamento interrotto: "+(e.message||"errore");}
    finally{button.disabled=false;button.textContent=original;}
  });

  $("assets-list").addEventListener("click", async (event) => {
    const button = event.target.closest("[data-generate-analysis]");
    if (!button) return;
    button.disabled = true;
    button.textContent = "Analisi…";
    const status = $("market-message");
    try {
      const { data: { user } } = await client.auth.getUser();
      if (!user || user.email?.toLowerCase() !== ALLOWED_EMAIL) throw new Error("Utente non autorizzato.");
      const assetId = button.dataset.generateAnalysis;
      const [assetResult, priceResult, factResult] = await Promise.all([
        client.from("assets").select("id,symbol,name,currency,asset_type").eq("id", assetId).single(),
        client.from("price_history").select("trade_date,close,high,low,volume,currency,source,source_url").eq("asset_id", assetId).order("trade_date", { ascending: false }).limit(100),
        client.from("market_fundamentals").select("metric,metric_label,value,unit,period_end,source_url").eq("asset_id", assetId).order("period_end", { ascending: false }).limit(150)
      ]);
      for (const result of [assetResult, priceResult, factResult]) if (result.error) throw new Error(result.error.message);
      const asset = assetResult.data;
      const prices = [...(priceResult.data || [])].sort((a,b) => a.trade_date.localeCompare(b.trade_date));
      const facts = factResult.data || [];
      const closes = prices.map(row => Number(row.close)).filter(Number.isFinite);
      const mean = values => values.length ? values.reduce((sum,value)=>sum+value,0)/values.length : null;
      const pct = (a,b) => Number.isFinite(a) && Number.isFinite(b) && b !== 0 ? (a/b-1)*100 : null;
      const last = prices.at(-1);
      const movingAverage = period => closes.length >= period ? mean(closes.slice(-period)) : null;
      const ma20 = movingAverage(20), ma50 = movingAverage(50);
      const return20 = closes.length >= 21 ? pct(closes.at(-1), closes.at(-21)) : null;
      const return60 = closes.length >= 61 ? pct(closes.at(-1), closes.at(-61)) : null;
      const dailyReturns = closes.slice(1).map((value,index)=>value/closes[index]-1).filter(Number.isFinite);
      const recentReturns = dailyReturns.slice(-60);
      const averageReturn = mean(recentReturns);
      const variance = recentReturns.length > 1 ? mean(recentReturns.map(value=>(value-averageReturn)**2)) : null;
      const annualVolatility = variance === null ? null : Math.sqrt(variance*252)*100;
      let peak = -Infinity, maxDrawdown = 0;
      for (const close of closes) { peak=Math.max(peak,close); if(peak>0) maxDrawdown=Math.min(maxDrawdown,(close/peak-1)*100); }
      const changes = closes.slice(1).map((value,index)=>value-closes[index]);
      const gains = changes.slice(-14).map(value=>Math.max(value,0));
      const losses = changes.slice(-14).map(value=>Math.max(-value,0));
      const avgGain = mean(gains), avgLoss = mean(losses);
      const rsi14 = changes.length >= 14 ? (avgLoss===0 ? 100 : 100-(100/(1+avgGain/avgLoss))) : null;
      const last20 = prices.slice(-20);
      const support20 = last20.length ? Math.min(...last20.map(row=>Number(row.low ?? row.close)).filter(Number.isFinite)) : null;
      const resistance20 = last20.length ? Math.max(...last20.map(row=>Number(row.high ?? row.close)).filter(Number.isFinite)) : null;
      const volumes = prices.slice(-20).map(row=>Number(row.volume)).filter(value=>Number.isFinite(value)&&value>0);
      const volumeAverage = mean(volumes);
      const latestVolume = Number(last?.volume);
      const volumeVsAverage = volumeAverage && Number.isFinite(latestVolume) ? (latestVolume/volumeAverage-1)*100 : null;
      const technicalLines = [
        "Sedute disponibili: "+closes.length,
        last ? "Ultima chiusura: "+last.close+" "+(last.currency||asset.currency||"")+" ("+last.trade_date+"), fonte "+last.source : "Prezzo non disponibile",
        ma20===null ? "Media mobile 20 sedute: dati insufficienti" : "Media mobile 20 sedute: "+ma20.toFixed(4),
        ma50===null ? "Media mobile 50 sedute: dati insufficienti" : "Media mobile 50 sedute: "+ma50.toFixed(4),
        return20===null ? "Rendimento 20 sedute: dati insufficienti" : "Rendimento 20 sedute: "+return20.toFixed(2)+"%",
        return60===null ? "Rendimento 60 sedute: dati insufficienti" : "Rendimento 60 sedute: "+return60.toFixed(2)+"%",
        rsi14===null ? "RSI(14): dati insufficienti" : "RSI(14): "+rsi14.toFixed(1),
        annualVolatility===null ? "Volatilità annualizzata: dati insufficienti" : "Volatilità storica annualizzata (finestra max 60 sedute): "+annualVolatility.toFixed(1)+"%",
        "Massimo drawdown osservato nel campione: "+maxDrawdown.toFixed(2)+"%",
        support20===null || !Number.isFinite(support20) ? "Supporto indicativo 20 sedute: n.d." : "Minimo 20 sedute (supporto indicativo): "+support20.toFixed(4),
        resistance20===null || !Number.isFinite(resistance20) ? "Massimo 20 sedute (resistenza indicativa): n.d." : "Massimo 20 sedute (resistenza indicativa): "+resistance20.toFixed(4),
        volumeVsAverage===null ? "Volume vs media 20 sedute: non disponibile" : "Ultimo volume vs media 20 sedute: "+volumeVsAverage.toFixed(1)+"%"
      ];
      const grouped = new Map();
      for (const fact of facts) { if(!grouped.has(fact.metric)) grouped.set(fact.metric,[]); grouped.get(fact.metric).push(fact); }
      const fundamentalLines = [];
      const metricValues = {};
      for (const [metric,rows] of grouped) {
        rows.sort((a,b)=>b.period_end.localeCompare(a.period_end));
        const current=rows[0], previous=rows.find(row=>row.period_end<current.period_end);
        const growth=previous ? pct(Number(current.value),Number(previous.value)) : null;
        metricValues[metric]=Number(current.value);
        fundamentalLines.push(current.metric_label+": "+Number(current.value).toLocaleString("it-IT")+" "+current.unit+" ("+current.period_end+")"+(growth===null?"":"; variazione vs ultimo periodo disponibile "+growth.toFixed(2)+"%"));
      }
      const derived=[];
      const revenue=metricValues.revenue, netIncome=metricValues.net_income, cashFlow=metricValues.operating_cash_flow;
      if(Number.isFinite(revenue)&&revenue>0&&Number.isFinite(netIncome)) derived.push("Margine netto calcolato: "+(netIncome/revenue*100).toFixed(2)+"%");
      if(Number.isFinite(revenue)&&revenue>0&&Number.isFinite(cashFlow)) derived.push("Margine di cassa operativo calcolato: "+(cashFlow/revenue*100).toFixed(2)+"%");
      if(Number.isFinite(metricValues.total_assets)&&metricValues.total_assets>0&&Number.isFinite(metricValues.total_liabilities)) derived.push("Passività / totale attivo: "+(metricValues.total_liabilities/metricValues.total_assets*100).toFixed(2)+"%");
      fundamentalLines.push(...derived);
      const gaps=[];
      if(!prices.length) gaps.push("storico prezzi assente");
      if(prices.length<50) gaps.push("meno di 50 sedute");
      if(!facts.length) gaps.push("fondamentali SEC assenti");
      if(!Number.isFinite(revenue)||!Number.isFinite(netIncome)) gaps.push("dati di conto economico incompleti");
      if(!Number.isFinite(metricValues.operating_cash_flow)) gaps.push("cash flow operativo non disponibile");
      const sourceUrls=[...new Set([...prices,...facts].map(row=>row.source_url).filter(Boolean))];
      const summary="Analisi quantitativa preliminare di "+asset.symbol+": "+prices.length+" sedute e "+facts.length+" osservazioni fondamentali. "+(gaps.length?"Copertura incompleta: "+gaps.join("; ")+". ":"")+
        "Gli indicatori tecnici descrivono il campione storico e non costituiscono previsioni. Non è stato calcolato un fair value perché mancano dati completi e comparabili su prezzo/azioni, stime e multipli.";
      const risks=[...gaps];
      if(rsi14!==null&&rsi14>=70) risks.push("RSI elevato: possibile eccesso di acquisti nel breve periodo, non segnale autonomo.");
      if(rsi14!==null&&rsi14<=30) risks.push("RSI basso: possibile eccesso di vendite nel breve periodo, non segnale autonomo.");
      if(annualVolatility!==null&&annualVolatility>=40) risks.push("Volatilità storica elevata nel campione.");
      if(maxDrawdown<=-20) risks.push("Drawdown storico del campione superiore al 20%.");
      const payload={
        user_id:user.id,asset_id:asset.id,report_type:asset.asset_type==="etf"?"etf":asset.asset_type==="ipo"?"ipo":asset.asset_type==="stock"?"equity":"market",
        verdict:"watch",title:"Analisi quantitativa — "+asset.symbol+" — "+new Date().toLocaleDateString("it-IT"),
        executive_summary:summary,currency:last?.currency||asset.currency||"EUR",current_price:last?Number(last.close):null,
        fundamentals:{notes:fundamentalLines.length?fundamentalLines.join("\n"):"Nessun dato SEC disponibile."},
        technicals:{notes:technicalLines.join("\n"),method:"Indicatori calcolati sulle chiusure giornaliere presenti in archivio; volatilità annualizzata su 252 sedute."},
        risks,scenarios:{
          bull:"Scenario non stimato: servono previsioni documentate su ricavi, margini, flussi di cassa e multipli.",
          base:"Scenario non stimato: nessuna proiezione del prezzo viene inventata.",
          bear:"Scenario non stimato: completare analisi fondamentale, debito, liquidità e rischi specifici."
        },sources:sourceUrls.map(url=>({url}))
      };
      const {error:saveError}=await client.from("research_reports").insert(payload);
      if(saveError) throw new Error("Salvataggio report fallito: "+saveError.message);
      status.textContent="Analisi quantitativa salvata. Verdetto: monitorare. "+gaps.length+" lacune informative da completare.";
      await loadDashboard(user);
    } catch(error) {
      status.textContent="Analisi non riuscita: "+(error.message||"errore imprevisto");
    } finally {
      button.disabled=false;
      button.textContent="Analizza dati";
    }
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
      $("fred-message").textContent = data.status === "success" ? "Aggiornate " + data.observations + " osservazioni macro da FRED." : (data.error || data.message || (data.failures || []).join(" · ") || data.status);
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
      $("ecb-message").textContent = "Aggiornate " + data.series + " serie BCE (" + (data.observations || 0) + " osservazioni).";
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
      client.from("research_reports").select("id,title,verdict,report_type,executive_summary,investment_thesis,current_price,entry_low,entry_high,target_price,invalidation_price,currency,risk_level,horizon_months,risks,fundamentals,technicals,scenarios,sources,researched_at,assets(symbol,name)", { count: "exact" }).order("researched_at", { ascending: false }).limit(50),
      client.from("ipo_candidates").select("id", { count: "exact", head: true })
    ]);
    if (assets.error || reports.error || ipos.error) {
      $("assets-list").textContent = "Impossibile caricare i dati. Verifica la configurazione Supabase.";
      return;
    }
    $("asset-count").textContent = assets.data.length;
    $("research-asset").innerHTML = '<option value="">Analisi generale / mercato</option>' + assets.data.map(a => '<option value="' + escapeHtml(a.id) + '">' + escapeHtml(a.symbol + " — " + a.name) + '</option>').join("");
    $("report-count").textContent = reports.count ?? reports.data.length;
    $("ipo-count").textContent = ipos.count ?? 0;
    $("assets-list").innerHTML = assets.data.length ? assets.data.map(a =>
      '<div class="asset-row"><div><strong>' + escapeHtml(a.symbol) + '</strong><small>' + escapeHtml(a.name) + (a.notes ? ' · ' + escapeHtml(a.notes) : '') + '</small></div><div class="asset-actions"><small>' + escapeHtml(a.currency || "—") + '</small><button class="mini-button" type="button" data-sync-asset="' + escapeHtml(a.id) + '">Aggiorna SEC</button><button class="mini-button" type="button" data-sync-price="' + escapeHtml(a.id) + '">Aggiorna prezzi</button><button class="mini-button" type="button" data-generate-analysis="' + escapeHtml(a.id) + '">Analizza dati</button></div></div>'
    ).join("") : "Nessuno strumento inserito.";
    const verdictLabels = { buy:"ACQUISTARE", wait:"ATTENDERE", hold:"MANTENERE", take_profit:"PRESA DI PROFITTO", avoid:"EVITARE", watch:"MONITORARE" };
    const riskLabels = { low:"Basso", medium:"Medio", high:"Alto", very_high:"Molto alto" };
    const fmt = (v, currency) => v == null ? "—" : Number(v).toLocaleString("it-IT", { maximumFractionDigits: 4 }) + " " + escapeHtml(currency || "");
    const bulletList = (items) => Array.isArray(items) && items.length ? "<ul>" + items.map(x => "<li>" + escapeHtml(typeof x === "string" ? x : (x.url || JSON.stringify(x))) + "</li>").join("") + "</ul>" : "<p>Non specificato</p>";
    $("reports-list").innerHTML = reports.data.length ? reports.data.map(r => {
      const assetLabel = r.assets ? r.assets.symbol + " · " + r.assets.name : "Analisi generale";
      return '<details class="report-card"><summary><div><strong>' + escapeHtml(r.title) + '</strong><small>' + escapeHtml(assetLabel) + ' · ' + new Date(r.researched_at).toLocaleDateString("it-IT") + '</small></div><span class="verdict verdict-' + escapeHtml(r.verdict) + '">' + escapeHtml(verdictLabels[r.verdict] || r.verdict) + '</span></summary><div class="report-detail">' +
        (r.executive_summary ? '<p>' + escapeHtml(r.executive_summary) + '</p>' : '') +
        '<div class="report-levels"><span>Prezzo<strong>' + fmt(r.current_price, r.currency) + '</strong></span><span>Ingresso<strong>' + fmt(r.entry_low, r.currency) + ' – ' + fmt(r.entry_high, r.currency) + '</strong></span><span>Target<strong>' + fmt(r.target_price, r.currency) + '</strong></span><span>Invalidazione<strong>' + fmt(r.invalidation_price, r.currency) + '</strong></span></div>' +
        (r.investment_thesis ? '<h4>Tesi</h4><p>' + escapeHtml(r.investment_thesis) + '</p>' : '') +
        '<h4>Rischi</h4>' + bulletList(r.risks) +
        '<h4>Fondamentali</h4><p>' + escapeHtml(r.fundamentals?.notes || "Non specificato") + '</p><h4>Analisi tecnica</h4><p>' + escapeHtml(r.technicals?.notes || "Non specificato") + '</p>' +
        '<h4>Scenari</h4><div class="scenario-grid"><p><b>Rialzista</b><br>' + escapeHtml(r.scenarios?.bull || "—") + '</p><p><b>Centrale</b><br>' + escapeHtml(r.scenarios?.base || "—") + '</p><p><b>Ribassista</b><br>' + escapeHtml(r.scenarios?.bear || "—") + '</p></div>' +
        '<p class="hint">Rischio: ' + escapeHtml(riskLabels[r.risk_level] || "Non specificato") + ' · Orizzonte: ' + escapeHtml(r.horizon_months || "—") + ' mesi</p>' +
        (Array.isArray(r.sources) && r.sources.length ? '<h4>Fonti</h4>' + bulletList(r.sources) : '') + '</div></details>';
    }).join("") : "Nessuna analisi ancora disponibile.";
    $("user-email").textContent = user.email || "";
    await loadFundamentals();
    await loadPriceHistory();
    await loadEcb();
    await loadFred();
  }

  $("ipo-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const button=$("ipo-save"), message=$("ipo-message");
    button.disabled=true; button.textContent="Salvataggio…"; message.textContent="";
    try {
      const {data:{user}}=await client.auth.getUser();
      if(!user || user.email?.toLowerCase()!==ALLOWED_EMAIL) throw new Error("Utente non autorizzato.");
      const value=id=>$(id).value.trim();
      const valuation=value("ipo-valuation")===""?null:Number(value("ipo-valuation"));
      if(valuation!==null && (!Number.isFinite(valuation)||valuation<0)) throw new Error("Valutazione non valida.");
      const sources=value("ipo-sources").split("\\n").map(x=>x.trim()).filter(x=>/^https?:\\/\\//i.test(x)).map(url=>({url}));
      const row={
        user_id:user.id,company_name:value("ipo-company"),ticker:value("ipo-ticker")||null,
        exchange:value("ipo-exchange")||null,expected_listing_date:value("ipo-date")||null,
        status:value("ipo-status"),expected_valuation:valuation,currency:value("ipo-currency")||null,
        investment_thesis:value("ipo-thesis")||null,sources,last_reviewed_at:new Date().toISOString()
      };
      const {error}=await client.from("ipo_candidates").insert(row);
      if(error) throw error;
      $("ipo-form").reset();
      message.textContent="Società IPO aggiunta all'archivio.";
      await loadIpos(user);
      const {count}=await client.from("ipo_candidates").select("id",{count:"exact",head:true});
      $("ipo-count").textContent=count??"—";
    } catch(error) { message.textContent="Salvataggio IPO non riuscito: "+(error.message||"errore"); }
    finally {button.disabled=false;button.textContent="Aggiungi IPO";}
  });

  async function loadIpos(user) {
    const {data,error}=await client.from("ipo_candidates")
      .select("id,company_name,ticker,exchange,expected_listing_date,status,expected_valuation,currency,investment_thesis,risks,sources,last_reviewed_at,created_at")
      .order("expected_listing_date",{ascending:true,nullsFirst:false}).limit(100);
    if(error){$("ipo-list").textContent="Archivio IPO non disponibile: "+error.message;return;}
    const labels={rumored:"Rumor",announced:"Annunciata",filed:"Deposito presentato",priced:"Prezzo definito",listed:"Quotata",withdrawn:"Ritirata",monitoring:"Monitoraggio"};
    $("ipo-list").innerHTML=data?.length?data.map(item=>{
      const date=item.expected_listing_date?new Date(item.expected_listing_date+"T00:00:00").toLocaleDateString("it-IT"):"Data non comunicata";
      const valuation=item.expected_valuation==null?"Valutazione n.d.":Number(item.expected_valuation).toLocaleString("it-IT")+" "+(item.currency||"");
      const links=Array.isArray(item.sources)?item.sources.filter(x=>x?.url&&/^https?:\\/\\//i.test(x.url)).map(x=>'<a href="'+escapeHtml(x.url)+'" target="_blank" rel="noopener noreferrer">Fonte</a>').join(" · "):"";
      return '<article class="ipo-row"><div><strong>'+escapeHtml(item.company_name)+'</strong><small>'+escapeHtml([item.ticker,item.exchange,date].filter(Boolean).join(" · "))+'</small><small>'+escapeHtml(valuation)+' · '+escapeHtml(labels[item.status]||item.status)+'</small>'+(item.investment_thesis?'<p>'+escapeHtml(item.investment_thesis)+'</p>':"")+(links?'<small>'+links+'</small>':"")+'</div><button class="mini-button" type="button" data-delete-ipo="'+escapeHtml(item.id)+'">Elimina</button></article>';
    }).join(""):"Nessuna IPO nell'archivio. Aggiungi le società che vuoi seguire e allega sempre una fonte.";
  }

  $("ipo-list").addEventListener("click",async event=>{
    const button=event.target.closest("[data-delete-ipo]");if(!button)return;
    if(!window.confirm("Eliminare questa IPO dall'archivio?"))return;
    button.disabled=true;
    try{
      const {data:{user}}=await client.auth.getUser();
      if(!user||user.email?.toLowerCase()!==ALLOWED_EMAIL)throw new Error("Utente non autorizzato.");
      const {error}=await client.from("ipo_candidates").delete().eq("id",button.dataset.deleteIpo);
      if(error)throw error;
      await loadIpos(user);
      const {count}=await client.from("ipo_candidates").select("id",{count:"exact",head:true});
      $("ipo-count").textContent=count??"—";
    }catch(error){$("ipo-message").textContent="Eliminazione non riuscita: "+(error.message||"errore");}
  });

  $("sync-ipo-filings").addEventListener("click",async()=>{
    const button=$("sync-ipo-filings"),message=$("ipo-message");
    button.disabled=true;button.textContent="Ricerca SEC…";message.textContent="";
    try{
      const {data,error}=await client.functions.invoke("sync-ipo-filings",{body:{}});
      if(error)throw error;
      if(data?.error)throw new Error(data.error);
      message.textContent="SEC: "+(data.new_or_updated??0)+" depositi S-1/F-1 acquisiti negli ultimi "+(data.days_checked??0)+" indici disponibili."+(data.failures?.length?" "+data.failures.join(" · "):"");
      await loadIpoFilings();
    }catch(error){message.textContent="Ricerca SEC non riuscita: "+(error.message||"errore");}
    finally{button.disabled=false;button.textContent="Cerca depositi SEC";}
  });

  async function loadIpoFilings(){
    const {data,error}=await client.from("ipo_filings")
      .select("id,cik,company_name,form_type,filed_date,accession,filing_url,source")
      .order("filed_date",{ascending:false}).limit(100);
    if(error){$("ipo-filings-list").textContent="Depositi SEC non disponibili: "+error.message;return;}
    $("ipo-filings-list").innerHTML=data?.length?data.map(row=>
      '<article class="ipo-row"><div><strong>'+escapeHtml(row.company_name)+'</strong><small>'+escapeHtml(row.form_type)+' · '+escapeHtml(row.filed_date)+' · CIK '+escapeHtml(row.cik)+'</small><small>'+escapeHtml(row.accession)+' · '+escapeHtml(row.source)+'</small></div><a class="mini-button" href="'+escapeHtml(row.filing_url)+'" target="_blank" rel="noopener noreferrer">Apri prospetto</a></article>'
    ).join(""):"Nessun deposito S-1/F-1 acquisito. Premi «Cerca depositi SEC» per controllare gli ultimi indici disponibili.";
  }

  async function loadFundamentals() {
    const { data, error } = await client.from("market_fundamentals")
      .select("asset_id,metric,metric_label,value,unit,period_end,source,source_url,assets(symbol,currency)")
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
      '<div class="fundamental-row"><div><strong>' + escapeHtml(row.metric_label) + '</strong><small>' + escapeHtml(row.period_end) + ' · ' + escapeHtml(row.source) + '</small></div><strong>' + formatValue(row.value, row.unit, row.assets?.currency || 'USD') + '</strong></div>'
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

  function formatValue(value, unit, currency = "USD") {
    const number = Number(value);
    if (!Number.isFinite(number)) return escapeHtml(value);
    if (unit === "USD/shares" || unit === "EUR/shares") return number.toLocaleString("it-IT", { maximumFractionDigits: 3 }) + " " + unit.replace("/shares","") + "/azione";
    if (unit === "%") return number.toLocaleString("it-IT", { maximumFractionDigits: 2 }) + "%";
    const currencyCode = /^(USD|EUR|GBP|CHF|DKK|JPY|CAD|AUD|TWD)$/.test(unit || "") ? unit : currency;
    return new Intl.NumberFormat("it-IT", { notation: "compact", maximumFractionDigits: 2 }).format(number) + " " + currencyCode;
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