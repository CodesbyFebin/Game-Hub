"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Gamepad2, Gift, Server, Trophy, CalendarDays, Radio, ShoppingCart, Plug, Bot,
  Search, ChevronRight, Sparkles, Send, X, Coins, Star, Heart, CheckCircle2,
  Headphones, Zap, Filter, Clock, Volume2, ShieldAlert, Menu, LogOut
} from "lucide-react";
import { PAGES, screenFromPath } from "@/lib/pages";
import {
  GAMES, CATEGORIES, LOW_RAM_BUDGETS, filterGames, getEvents, isEventToday,
  isEventUpcoming, formatEventWhen, type Game
} from "@/lib/catalog";
import { APP_VERSION, BUILD_STAMP } from "@/lib/build-info";

type SessionUser = { id: string; name: string; email: string; role: string };
type ChatMsg = { id: string; channel: string; user: string; text: string; createdAt: string };
type AiMessage = { role: "user" | "assistant"; content: string };
type ApiError = Error & { status?: number };

const CHANNELS = ["general", "game-chat", "clips-and-highlights", "builds-and-loadouts", "lfg-party"];
const PEOPLE = ["CyberVex", "LunaPixel", "RogueZen", "PixelDrift", "EchoMira"];
const PROVIDERS = ["Steam", "Epic Games", "GOG", "Xbox", "PlayStation", "EA", "Ubisoft", "Riot", "Battle.net", "Roblox", "Minecraft", "Twitch", "YouTube", "Discord"];
const TABS = ["Today", "Upcoming", "My Events"];

async function api<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, body === undefined
    ? { credentials: "same-origin" }
    : { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(payload.error || "Request failed.") as ApiError;
    err.status = res.status;
    throw err;
  }
  return payload as T;
}

function Badge({ children }: { children: React.ReactNode }) {
  return <span className="badge">{children}</span>;
}

function Head({ kicker, title, sub }: { kicker: string; title: string; sub: string }) {
  return (
    <section className="section-head">
      <span className="eyebrow">{kicker}</span>
      <h1>{title}</h1>
      <p>{sub}</p>
    </section>
  );
}

function GameCover({ game, onOpen, onFav, favorite }: { game: Game; onOpen: () => void; onFav: () => void; favorite: boolean }) {
  return (
    <article className="gamecard">
      <button className={"cover palette" + game.palette} onClick={onOpen} aria-label={"Details for " + game.title}>
        <span className="covermark">{game.mark}</span>
        <span className="covertitle">{game.title}</span>
        {game.free && <span className="freebadge">FREE TO PLAY</span>}
      </button>
      <div className="gamecard-info">
        <div>
          <strong>{game.title}</strong>
          <small>{game.source} · {game.category} · {game.minRamGb} GB RAM</small>
        </div>
        <button className={favorite ? "iconbtn heart selected" : "iconbtn heart"} onClick={onFav} aria-label={favorite ? "Remove from wishlist" : "Add to wishlist"} aria-pressed={favorite}>
          <Heart size={18} fill={favorite ? "currentColor" : "none"} />
        </button>
      </div>
    </article>
  );
}

export default function GameHubApp() {
  const pathname = usePathname();
  const screen = screenFromPath(pathname ?? "/home") ?? "home";

  const [now, setNow] = useState<Date | null>(null);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [query, setQuery] = useState("");
  const [genre, setGenre] = useState("All");
  const [ramBudget, setRamBudget] = useState<number>(4);
  const [favs, setFavs] = useState<number[]>([]);
  const [detail, setDetail] = useState<Game | null>(null);
  const [tab, setTab] = useState("Today");
  const [joined, setJoined] = useState<string[]>([]);
  const [cart, setCart] = useState<number[]>([]);
  const [channel, setChannel] = useState("general");
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [aiInput, setAiInput] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const [aiMessages, setAiMessages] = useState<AiMessage[]>([{ role: "assistant", content: "Welcome to GameHub AI. Ask me for game tips, build ideas or challenge strategies." }]);
  const [menu, setMenu] = useState(false);
  const [notice, setNotice] = useState("");
  const modalRef = useRef<HTMLDivElement>(null);
  const lastFocusRef = useRef<Element | null>(null);

  // Clock for IST event scheduling — set after mount to avoid hydration drift.
  useEffect(() => {
    const tick = () => setNow(new Date());
    const first = window.setTimeout(tick, 0);
    const timer = window.setInterval(tick, 60_000);
    return () => { window.clearTimeout(first); window.clearInterval(timer); };
  }, []);

  // Session + persisted user data.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const me = await api<{ user: SessionUser | null }>("/api/auth/me");
        if (cancelled) return;
        setUser(me.user);
        if (me.user) {
          const [w, c, r] = await Promise.all([
            api<{ gameIds: number[] }>("/api/wishlist"),
            api<{ gameIds: number[] }>("/api/cart"),
            api<{ eventIds: string[] }>("/api/rsvps")
          ]);
          if (cancelled) return;
          setFavs(w.gameIds ?? []);
          setCart(c.gameIds ?? []);
          setJoined(r.eventIds ?? []);
        }
      } catch {
        if (!cancelled) setUser(null);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // Chat history for the selected channel (messages are cleared on sign-out).
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    api<{ messages: ChatMsg[] }>("/api/messages?channel=" + encodeURIComponent(channel))
      .then((p) => { if (!cancelled) setMessages(p.messages ?? []); })
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, [user, channel]);

  // Dialog accessibility: focus on open, trap Tab, Esc to close, restore focus.
  useEffect(() => {
    if (!detail) return;
    lastFocusRef.current = document.activeElement;
    const node = modalRef.current;
    const focusables = () =>
      node
        ? Array.from(node.querySelectorAll<HTMLElement>("button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])"))
            .filter((el) => !el.hasAttribute("disabled"))
        : [];
    focusables()[0]?.focus();
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") { setDetail(null); return; }
      if (e.key !== "Tab") return;
      const items = focusables();
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      (lastFocusRef.current as HTMLElement | null)?.focus?.();
    };
  }, [detail]);

  const games = useMemo(
    () => filterGames(GAMES, {
      query,
      category: genre,
      freeOnly: screen === "discover",
      maxRamGb: screen === "lowram" ? ramBudget : undefined
    }),
    [query, genre, screen, ramBudget]
  );

  const events = useMemo(() => (now ? getEvents(now) : []), [now]);

  const visibleEvents = useMemo(() => {
    if (!now) return [];
    let list = events;
    if (screen === "gta-live") list = list.filter((e) => e.title.includes("GTA"));
    if (tab === "Today") list = list.filter((e) => isEventToday(e, now));
    else if (tab === "Upcoming") list = list.filter((e) => isEventUpcoming(e, now));
    else list = list.filter((e) => joined.includes(e.id));
    return list;
  }, [events, tab, screen, now, joined]);

  function say(message: string) {
    setNotice(message);
    window.setTimeout(() => setNotice((current) => (current === message ? "" : current)), 4500);
  }

  async function toggleFav(id: number) {
    if (!user) {
      setFavs((a) => (a.includes(id) ? a.filter((x) => x !== id) : [...a, id]));
      say("Sign in to save your wishlist across devices.");
      return;
    }
    const before = favs;
    setFavs((a) => (a.includes(id) ? a.filter((x) => x !== id) : [...a, id]));
    try {
      const p = await api<{ gameIds: number[] }>("/api/wishlist", { gameId: id });
      setFavs(p.gameIds);
    } catch (err) {
      setFavs(before);
      say(err instanceof Error ? err.message : "Could not update wishlist.");
    }
  }

  async function toggleCart(id: number) {
    if (!user) {
      setCart((v) => (v.includes(id) ? v.filter((x) => x !== id) : [...v, id]));
      say("Sign in to save your cart.");
      return;
    }
    const before = cart;
    setCart((v) => (v.includes(id) ? v.filter((x) => x !== id) : [...v, id]));
    try {
      const p = await api<{ gameIds: number[] }>("/api/cart", { gameId: id });
      setCart(p.gameIds);
    } catch (err) {
      setCart(before);
      say(err instanceof Error ? err.message : "Could not update cart.");
    }
  }

  async function clearCart() {
    if (!user) { setCart([]); return; }
    let ids = cart;
    for (const id of [...cart]) {
      try {
        const p = await api<{ gameIds: number[] }>("/api/cart", { gameId: id });
        ids = p.gameIds;
      } catch { break; }
    }
    setCart(ids);
  }

  async function join(eventId: string) {
    if (!user) { say("Sign in to RSVP for events."); return; }
    const before = joined;
    setJoined((a) => (a.includes(eventId) ? a.filter((x) => x !== eventId) : [...a, eventId]));
    try {
      const p = await api<{ eventIds: string[] }>("/api/rsvps", { eventId });
      setJoined(p.eventIds);
      say(p.eventIds.includes(eventId) ? "RSVP saved to your account." : "RSVP removed.");
    } catch (err) {
      setJoined(before);
      say(err instanceof Error ? err.message : "Could not update RSVP.");
    }
  }

  async function sendChat(e: FormEvent) {
    e.preventDefault();
    const text = chatInput.trim();
    if (!text) return;
    if (!user) { say("Sign in to send messages in GameHub Connect."); return; }
    setChatInput("");
    try {
      const p = await api<{ message: ChatMsg }>("/api/messages", { channel, body: text });
      setMessages((a) => [...a, p.message]);
    } catch (err) {
      setChatInput(text);
      say(err instanceof Error ? err.message : "Message not sent.");
    }
  }

  async function askAI(e: FormEvent) {
    e.preventDefault();
    const text = aiInput.trim();
    if (!text || aiBusy) return;
    const next = [...aiMessages, { role: "user" as const, content: text }];
    setAiMessages(next);
    setAiInput("");
    setAiBusy(true);
    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: next.filter((m) => m.role === "user" || m.role === "assistant").slice(-12) })
      });
      const payload = await res.json().catch(() => ({}));
      if (res.status === 401) {
        setAiMessages((a) => [...a, { role: "assistant", content: "Sign in to use GameHub AI." }]);
        return;
      }
      setAiMessages((a) => [...a, { role: "assistant", content: res.ok ? payload.reply : (payload.error || "Chat unavailable.") }]);
    } catch {
      setAiMessages((a) => [...a, { role: "assistant", content: "The AI service could not be reached." }]);
    } finally {
      setAiBusy(false);
    }
  }

  async function logout() {
    try {
      await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" });
    } catch { /* session cookie will expire on its own */ }
    setUser(null);
    setFavs([]);
    setCart([]);
    setJoined([]);
    setMessages([]);
    say("Signed out.");
  }

  const isLibrary = ["library", "library-all", "lowram", "discover"].includes(screen);
  const libraryTitle = screen === "discover" ? "Free Games & Discovery" : screen === "lowram" ? "LowRAM Library" : screen === "library-all" ? "All Games" : "Game Library";
  const librarySub = screen === "discover"
    ? "Free-to-play titles only, from the 8-game sample catalog. Ownership and installs are not verified."
    : screen === "lowram"
      ? "Titles whose demo minimum RAM fits your budget. Estimates are illustrative, not hardware scans."
      : screen === "library-all"
        ? "Every title in the sample catalog (8 games). Real account imports arrive in RC2."
        : "Browse an illustrative game catalog. Ownership, installs and connected accounts are not verified.";
  const initials = (user?.name || "Guest").slice(0, 2).toUpperCase();

  return (
    <div className="app">
      <header className="topbar">
        <Link className="brand" href="/home">
          <span className="brand-logo"><Gamepad2 /></span>
          <span><strong>GameHub <em>PRO</em></strong><small>The All-in-One Gaming Platform</small></span>
        </Link>
        <nav className="toplinks" aria-label="Top navigation">
          {PAGES.filter((p) => ["home", "library", "servers", "arena", "events", "marketplace", "ai"].includes(p.id)).map((p) => (
            <Link className={screen === p.id ? "active" : ""} href={p.path} key={p.id}>{p.label}</Link>
          ))}
        </nav>
        <div className="topright">
          <label className="searchbox">
            <Search size={17} />
            <input aria-label="Search games" placeholder="Search games and more..." value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          <button className="iconbtn mobilenav" onClick={() => setMenu((v) => !v)} aria-label="Open navigation"><Menu /></button>
          {user ? (
            <button className="iconbtn" onClick={logout} aria-label="Sign out" title={"Signed in as " + user.email}><LogOut size={18} /></button>
          ) : (
            <Link className="outline" href="/login">Sign in</Link>
          )}
          <span className="avatar" aria-hidden="true">{initials}<span className="online" /></span>
        </div>
      </header>

      <div className="layout">
        <aside className={menu ? "sidebar show" : "sidebar"}>
          <section className="profile panel">
            <span className="avatar large">{initials}<span className="online" /></span>
            <div>
              <b>{user ? user.name : "Guest player"}</b>
              <small>{user ? user.email : "Not signed in"}</small>
            </div>
            <div className="xp"><i /></div>
            <small className="muted">{user ? "Wishlist, cart and RSVPs save to your account." : "Sign in to save your wishlist, cart and RSVPs."}</small>
          </section>
          <nav className="sidenav" aria-label="Main navigation">
            {PAGES.map((p) => (
              <Link key={p.id} href={p.path} onClick={() => setMenu(false)} className={screen === p.id ? "active" : ""}>
                <p.icon size={18} />{p.label}{p.id === "events" && <span className="tag">DEMO</span>}
              </Link>
            ))}
          </nav>
          <div className="wallet panel">
            <b>Demo wallet</b>
            <div><Coins size={20} />GH 12,540</div>
            <div><Sparkles size={20} />AI 3,250</div>
            <small>Illustrative only · not spendable</small>
          </div>
        </aside>

        <main id="content" className="maincontent">
          {screen === "home" && (
            <>
              <section className="hero">
                <div>
                  <Badge>FEATURED · DESIGN PREVIEW</Badge>
                  <h1>Welcome to <span>GameHub</span></h1>
                  <p>Play. Connect. Stream. Earn inspiration. Your gaming world, unified.</p>
                  <div className="actions">
                    <Link className="primary" href="/library">Explore library <ChevronRight size={17} /></Link>
                    <Link className="outline" href="/events">View events</Link>
                  </div>
                </div>
                <div className="heroart"><Gamepad2 size={90} /><Sparkles size={38} /></div>
              </section>
              <div className="stats">
                {[["8", "Demo games"], ["5", "Sample events"], ["14", "Provider examples"], ["1", "AI assistant"]].map(([n, l]) => (
                  <div className="stat panel" key={l}><b>{n}</b><span>{l}</span></div>
                ))}
              </div>
              <section className="sectionrow"><h2><Zap /> Quick Access</h2></section>
              <div className="quickgrid">
                {PAGES.filter((p) => ["library", "discover", "arena", "servers", "social", "live", "marketplace", "ai"].includes(p.id)).map((p) => (
                  <Link className="quick panel" href={p.path} key={p.id}><p.icon />{p.label}</Link>
                ))}
              </div>
              <div className="sectionrow"><h2><Star /> Featured Games</h2><Link href="/library">View all <ChevronRight size={14} /></Link></div>
              <div className="gamegrid">
                {GAMES.slice(0, 4).map((g) => (
                  <GameCover key={g.id} game={g} onOpen={() => setDetail(g)} favorite={favs.includes(g.id)} onFav={() => toggleFav(g.id)} />
                ))}
              </div>
              <div className="sectionrow"><h2><Gift /> Free to Play</h2><Link href="/discover">Discover <ChevronRight size={14} /></Link></div>
              <div className="gamegrid">
                {GAMES.filter((g) => g.free).map((g) => (
                  <GameCover key={g.id} game={g} onOpen={() => setDetail(g)} favorite={favs.includes(g.id)} onFav={() => toggleFav(g.id)} />
                ))}
              </div>
            </>
          )}

          {isLibrary && (
            <>
              <Head kicker={screen === "discover" ? "GAME DISCOVERY" : screen === "lowram" ? "LOW-RESOURCE MODE" : "ONE LIBRARY · MANY PLATFORMS"} title={libraryTitle} sub={librarySub} />
              {screen === "lowram" && (
                <div className="filterbar" role="group" aria-label="RAM budget">
                  <Zap size={18} />
                  {LOW_RAM_BUDGETS.map((gb) => (
                    <button key={gb} className={ramBudget === gb ? "pill active" : "pill"} aria-pressed={ramBudget === gb} onClick={() => setRamBudget(gb)}>{gb} GB RAM</button>
                  ))}
                </div>
              )}
              <div className="filterbar">
                <Filter size={18} />
                {CATEGORIES.map((c) => (
                  <button key={c} className={genre === c ? "pill active" : "pill"} aria-pressed={genre === c} onClick={() => setGenre(c)}>{c}</button>
                ))}
              </div>
              <div className="sectionrow">
                <h2>{games.length} demo {games.length === 1 ? "title" : "titles"}</h2>
                <span className="muted">{user ? "Wishlist saves to your account" : "Sign in to save your wishlist"}</span>
              </div>
              <div className="gamegrid">
                {games.map((g) => (
                  <GameCover key={g.id} game={g} favorite={favs.includes(g.id)} onFav={() => toggleFav(g.id)} onOpen={() => setDetail(g)} />
                ))}
              </div>
              {games.length === 0 && (
                <div className="panel empty">
                  No games match your filters.
                  <button onClick={() => { setGenre("All"); setQuery(""); if (screen === "lowram") setRamBudget(4); }}>Clear filters</button>
                </div>
              )}
            </>
          )}

          {["events", "gta-live", "arena", "challenges"].includes(screen) && (
            <>
              <section className="hero smallhero">
                <div>
                  <Badge>GAMEHUB EVENTS · DEMO</Badge>
                  <h1>{screen === "arena" ? "GameHub Arena" : screen === "challenges" ? "Daily Challenges" : screen === "gta-live" ? "GTA Community Live" : "Daily Events"}</h1>
                  <p>Discover competitions, build battles, rewards and community events. This is a design preview; no live entries or payouts.</p>
                </div>
                <div className="heroart"><Trophy size={100} /></div>
              </section>
              <div className="filterbar">
                {TABS.map((x) => (
                  <button className={tab === x ? "pill active" : "pill"} aria-pressed={tab === x} onClick={() => setTab(x)} key={x}>{x}</button>
                ))}
              </div>
              <div className="sectionrow">
                <h2><CalendarDays /> {tab === "My Events" ? "My RSVPs" : tab === "Upcoming" ? "Upcoming events" : "Today’s lineup"}</h2>
              </div>
              <div className="eventgrid">
                {visibleEvents.map((e) => (
                  <article className="eventcard panel" key={e.id}>
                    <div className={"eventart palette" + e.palette}><Trophy size={50} /></div>
                    <Badge>{e.kind}</Badge>
                    <h3>{e.title}</h3>
                    <p><Clock size={14} /> {now ? formatEventWhen(e, now) : "Loading…"}</p>
                    <p className="muted">{e.reward}</p>
                    <button className="primary" onClick={() => join(e.id)} aria-pressed={joined.includes(e.id)}>
                      {joined.includes(e.id) ? "Cancel RSVP" : "Join event"} <ChevronRight size={15} />
                    </button>
                  </article>
                ))}
              </div>
              {now && visibleEvents.length === 0 && (
                <div className="panel empty">
                  {tab === "My Events" ? "No RSVPs yet. Choose an event to join." : "No events in this view."}
                </div>
              )}
              <section className="panel info">
                <ShieldAlert size={20} /> Results, scores, GH Coins and prizes require authorized organizer data, player verification and a server-side rewards ledger.
              </section>
            </>
          )}

          {screen === "social" && (
            <>
              <Head kicker="GAMEHUB CONNECT · SIGNED-IN CHAT" title="Play together. Stay connected." sub="Messages in these channels are saved to the database and require an account. Voice rooms arrive in RC4." />
              <div className="social-layout">
                <section className="panel channels">
                  <h3>NIGHT RAIDERS <Badge>DEMO</Badge></h3>
                  <small>TEXT CHANNELS</small>
                  {CHANNELS.map((c) => (
                    <button className={channel === c ? "channel active" : "channel"} onClick={() => setChannel(c)} key={c}># {c}</button>
                  ))}
                  <div className="divider" />
                  <h4><Volume2 size={16} /> Voice Party</h4>
                  <p className="muted">Voice calls unavailable in this preview</p>
                  <button disabled title="LiveKit token service is not configured" className="outline disabled"><Headphones size={16} /> Connect Voice</button>
                </section>
                <section className="panel chatpanel">
                  <h3># {channel} <Badge>{user ? "SAVED" : "SIGN IN TO CHAT"}</Badge></h3>
                  <div className="chathistory">
                    {messages.map((m) => (
                      <div className="chatmsg" key={m.id}>
                        <span className="avatar mini">{m.user.slice(0, 2).toUpperCase()}</span>
                        <div><b>{m.user}</b><p>{m.text}</p></div>
                      </div>
                    ))}
                    {messages.length === 0 && <p className="muted">{user ? "Start the conversation in #" + channel + "." : "Sign in to read and send messages."}</p>}
                  </div>
                  <form className="chatcompose" onSubmit={sendChat}>
                    <input aria-label={"Message " + channel} value={chatInput} onChange={(e) => setChatInput(e.target.value)} placeholder={"Message #" + channel} maxLength={500} disabled={!user} />
                    <button className="primary" type="submit" aria-label="Send message" disabled={!user || !chatInput.trim()}><Send size={17} /></button>
                  </form>
                </section>
                <section className="panel memberrail">
                  <h3>MEMBERS · DEMO</h3>
                  {PEOPLE.map((p, i) => (
                    <div className="member" key={p}>
                      <span className="avatar mini">{p.slice(0, 2)}</span>
                      <div><b>{p}</b><small>{i % 2 ? "Playing Minecraft" : "In Lobby"} · sample</small></div>
                    </div>
                  ))}
                </section>
              </div>
            </>
          )}

          {screen === "servers" && (
            <>
              <Head kicker="DISCOVER · COMMUNITY" title="Roblox & Minecraft Servers" sub="Sample server directory. Live player counts and join addresses require verifiable sources." />
              <div className="eventgrid">
                {["Minecraft Survival", "Roblox Obby", "Minecraft Creative", "Roblox City Life"].map((s, i) => (
                  <article className="eventcard panel" key={s}>
                    <div className={"eventart palette" + (i + 1)}><Server size={46} /></div>
                    <Badge>{s.includes("Minecraft") ? "MINECRAFT" : "ROBLOX"}</Badge>
                    <h3>{s}</h3>
                    <p>Region: Global · Sample listing</p>
                    <button className="outline disabled" disabled title="No verified server address configured">Join unavailable</button>
                  </article>
                ))}
              </div>
            </>
          )}

          {screen === "live" && (
            <>
              <Head kicker="GAMEHUB LIVE · DEMO" title="Live & Streaming" sub="Browse the streaming interface. Live playback and viewer counts require a verified streaming backend." />
              <div className="hero smallhero">
                <div>
                  <Badge>STREAM DISCOVERY</Badge>
                  <h2>Go live with your community</h2>
                  <p>Creator tools, moderation and server-issued stream tokens are not yet configured.</p>
                  <button disabled className="primary disabled">Go Live · not configured</button>
                </div>
                <div className="heroart"><Radio size={90} /></div>
              </div>
              <div className="eventgrid">
                {["Minecraft Creative", "Arena Competition", "Gaming Together"].map((s, i) => (
                  <article className="eventcard panel" key={s}>
                    <div className={"eventart palette" + (i + 4)}><Radio size={42} /></div>
                    <h3>{s}</h3>
                    <p>Demo channel · Offline</p>
                    <button disabled className="outline disabled">Watch unavailable</button>
                  </article>
                ))}
              </div>
            </>
          )}

          {screen === "marketplace" && (
            <>
              <Head kicker="SHOP · DEMO CATALOG" title="GameHub Marketplace" sub="Explore sample listings; checkout and rewards are disabled until verified payment and entitlement systems exist." />
              <div className="sectionrow">
                <h2><ShoppingCart /> {user ? "Saved cart" : "Local cart"} ({cart.length})</h2>
                {cart.length > 0 && <button className="pill" onClick={clearCart}>Clear cart</button>}
              </div>
              <div className="gamegrid">
                {GAMES.slice(0, 6).map((g) => (
                  <article className="gamecard" key={g.id}>
                    <button className={"cover palette" + g.palette} onClick={() => setDetail(g)} aria-label={"Details for " + g.title}>
                      <span className="covermark">{g.mark}</span>
                      <span className="covertitle">{g.title}</span>
                    </button>
                    <div className="gamecard-info">
                      <div><b>{g.title}</b><small>Illustrative listing</small></div>
                      <button className="pill" aria-pressed={cart.includes(g.id)} onClick={() => toggleCart(g.id)}>{cart.includes(g.id) ? "Remove" : "Add"}</button>
                    </div>
                  </article>
                ))}
              </div>
              <div className="panel info"><ShieldAlert size={20} /> Checkout is disabled. No prices, ownership or purchases are claimed to be real.</div>
            </>
          )}

          {screen === "integrations" && (
            <>
              <Head kicker="ACCOUNTS · PROVIDER ADAPTERS" title="Provider Integrations" sub="Only official, authorized provider APIs may be connected. No accounts are currently linked." />
              <div className="providergrid">
                {PROVIDERS.map((p) => (
                  <article className="panel provider" key={p}>
                    <span className="providericon"><Plug size={25} /></span>
                    <div><b>{p}</b><small>Not configured</small></div>
                    <button disabled className="pill disabled" title="OAuth configuration and provider approval required">Connect</button>
                  </article>
                ))}
              </div>
              <div className="panel info"><ShieldAlert size={20} /> A provider connection never implies transferable game licenses, cloud saves, purchases or friends.</div>
            </>
          )}

          {screen === "ai" && (
            <>
              <section className="hero smallhero">
                <div>
                  <Badge>SARVAM-POWERED · SERVER SIDE</Badge>
                  <h1>GameHub <span>AI</span></h1>
                  <p>Get game tips, strategy ideas and build suggestions. Sign in required; daily token budgets and rate limits apply.</p>
                </div>
                <div className="heroart"><Bot size={90} /></div>
              </section>
              <div className="aiwrap panel">
                <div className="aihistory" aria-live="polite">
                  {aiMessages.map((m, i) => (
                    <div className={m.role === "user" ? "bubble user" : "bubble assistant"} key={i}>
                      <b>{m.role === "user" ? "You" : "GameHub AI"}</b><p>{m.content}</p>
                    </div>
                  ))}
                  {aiBusy && <div className="bubble assistant">Thinking…</div>}
                </div>
                <form className="aiform" onSubmit={askAI}>
                  <input aria-label="Ask GameHub AI" placeholder={user ? "Ask about a game, build, or challenge…" : "Sign in to ask GameHub AI"} value={aiInput} maxLength={2000} onChange={(e) => setAiInput(e.target.value)} />
                  <button type="submit" disabled={aiBusy || !aiInput.trim()} className="primary">Send <Send size={17} /></button>
                </form>
                <small className="muted">{user ? "Requests are rate limited and counted against a daily token budget." : "Sign in to use the AI assistant."}</small>
              </div>
            </>
          )}
        </main>

        <aside className="rightbar">
          <section className="panel rail">
            <h3><Gift /> Today’s Rewards</h3>
            <p className="muted">Demo reward examples</p>
            <div className="rewardrow"><span>🪙<b>GH 2,000</b></span><span>✨<b>AI 500</b></span><span>💎<b>1,000</b></span></div>
            <button disabled className="primary disabled" title="Rewards require server-side verification">Claim rewards · unavailable</button>
          </section>
          <section className="panel rail">
            <h3><Trophy /> Leaderboard</h3>
            {PEOPLE.map((p, i) => (
              <div className="rank" key={p}><span>{i + 1}. {p}</span><b>{4820 - i * 385}</b></div>
            ))}
            <small className="muted">Illustrative scores only</small>
          </section>
          <section className="panel rail">
            <h3><Zap /> Daily Streak</h3>
            <div className="week">{"MTWTFSS".split("").map((d, i) => <span className={i < 6 ? "complete" : ""} key={i}>{d}</span>)}</div>
            <p className="muted">7-day example · demo</p>
          </section>
          <section className="panel rail">
            <h3><Sparkles /> AI Quick Actions</h3>
            <div className="railactions">
              {[["Ask AI", "/ai"], ["Challenges", "/challenges"], ["Build Ideas", "/ai"], ["Library", "/library"]].map(([label, href]) => (
                <Link href={href} key={label}>{label}<ChevronRight size={14} /></Link>
              ))}
            </div>
          </section>
        </aside>
      </div>

      <footer className="footer">
        <span>GAMEHUB PRO · v{APP_VERSION} · {BUILD_STAMP}</span>
        <span>Sample data is explicitly marked. Live account features require backend setup.</span>
      </footer>

      {detail && (
        <div className="modalback" onMouseDown={(e) => { if (e.currentTarget === e.target) setDetail(null); }}>
          <div className="modal panel" role="dialog" aria-modal="true" aria-labelledby="game-detail-title" ref={modalRef}>
            <button className="iconbtn close" onClick={() => setDetail(null)} aria-label="Close game details"><X /></button>
            <div className={"modalart palette" + detail.palette}>{detail.mark}</div>
            <h2 id="game-detail-title">{detail.title}</h2>
            <p>{detail.tagline}</p>
            <p className="muted">{detail.source} · {detail.category} · Demo listing; game ownership is not verified.</p>
            <p className="muted">Demo compatibility estimate: {detail.minRamGb} GB RAM · about {detail.sizeGb} GB storage.</p>
            <button className="primary" onClick={() => toggleFav(detail.id)} aria-pressed={favs.includes(detail.id)}>
              {favs.includes(detail.id) ? "Remove from wishlist" : "Add to wishlist"} <Heart size={16} />
            </button>
          </div>
        </div>
      )}

      {notice && (
        <div className="toast" role="status">
          <CheckCircle2 size={17} />{notice}
          <button onClick={() => setNotice("")} aria-label="Dismiss"><X size={16} /></button>
        </div>
      )}
    </div>
  );
}
