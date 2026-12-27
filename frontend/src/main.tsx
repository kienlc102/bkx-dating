import { StrictMode, Suspense, lazy, useEffect, useRef, useState, type FormEvent } from "react"
import { createRoot } from "react-dom/client"
import { BrowserRouter, Link, NavLink, Navigate, Route, Routes, useLocation, useParams } from "react-router-dom"
import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from "@tanstack/react-query"
import { ArrowLeft, Compass, Map, MessageCircle, Send, UserRound } from "lucide-react"
import { z } from "zod"
import { Button } from "@/components/ui/button"
import { people, type Person } from "./demo"
import { Profile, type ProfileDraft } from "./profile"
import { ApiError, api, endpoint } from "./api"
import type { Account } from "./account"
import { Connections, Discover, demoPortrait } from "./discover"
import { loadFilters, type Filters } from "./filters"
import { SchoolMap } from "./school-map"
import { schoolTheme } from "./schools"

import "./styles.css"
import "./design.css"

const Signup = lazy(() => import("./account").then((module) => ({ default: module.Signup })))
const StudentProfile = lazy(() => import("./student-profile").then((module) => ({ default: module.StudentProfile })))

const navigation = [
  { to: "/", label: "Khám phá", icon: Compass },
  { to: "/ban-do", label: "Bản đồ", icon: Map },
  { to: "/ket-noi", label: "Kết nối", icon: MessageCircle },
  { to: "/ho-so", label: "Hồ sơ", icon: UserRound },
]

const healthSchema = z.object({ status: z.literal("ok"), database: z.literal("ok") })

function ApiStatus() {
  const health = useQuery({
    queryKey: ["health"],
    queryFn: async ({ signal }) => {
      const response = await fetch(endpoint("/health"), { signal })
      if (!response.ok) throw new Error("API chưa sẵn sàng")
      return healthSchema.parse(await response.json())
    },
    retry: false,
  })

  return (
    <div className="api-status">
      <span className={`status-dot ${health.isSuccess && !health.isFetching ? "online" : ""}`} />
      <span role="status">{health.isFetching ? "Đang kiểm tra API…" : health.isSuccess ? "API và CSDL đã kết nối" : "API chưa sẵn sàng"}</span>
      {health.isError && !health.isFetching && <button className="text-primary underline" onClick={() => void health.refetch()}>Thử lại</button>}
    </div>
  )
}

function Avatar({ person }: { person: Person }) {
  const portrait = demoPortrait(people.indexOf(person) + 1)
  return <span className={`avatar ${person.color}`} aria-hidden="true">
    {portrait ? <img src={portrait} alt="" /> : person.initials}
  </span>
}

type DemoMessage = { text: string; own: boolean }

function Chat({ matches, messages, send }: {
  matches: Person[]
  messages: Record<string, DemoMessage[]>
  send: (id: string, message: string) => void
}) {
  const { id } = useParams()
  const active = matches.find((item) => item.id === id)
  const [draft, setDraft] = useState("")
  const list = active ? messages[active.id] : undefined
  const log = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight
  }, [id, list])

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!active || !draft.trim()) return
    send(active.id, draft.trim())
    setDraft("")
  }

  return (
    <>
      <h1>Kết nối &amp; Tin nhắn</h1>
      <p className="intro">Tin nhắn demo được giữ trong bộ nhớ của trang.</p>
      <div className="chat inbox-layout">
        <aside aria-label="Hội thoại" className={active ? "panel inbox-list hidden md:block" : "panel inbox-list"}>
          <h2>Kết nối mới</h2>
          <ul className="recent-matches">
            {matches.map((person) => <li key={person.id}><Link to={`/tin-nhan/${person.id}`} onClick={() => setDraft("")}>
              <Avatar person={person} /><span>{person.name}</span>
            </Link></li>)}
          </ul>
          <h2>Cuộc trò chuyện</h2>
          {matches.length === 0 && <p className="p-4 text-muted">Chưa có hội thoại.</p>}
          {matches.map((person) => (
            <NavLink key={person.id} to={`/tin-nhan/${person.id}`} className="conversation" onClick={() => setDraft("")}>
              <Avatar person={person} /><span className="min-w-0"><strong>{person.name}</strong><span className="conversation-preview">{messages[person.id]?.at(-1)?.text ?? "Bắt đầu trò chuyện"}</span></span>
            </NavLink>
          ))}
        </aside>
        {active ? (
          <section className="panel chat-content" aria-label={`Trò chuyện với ${active.name}`}>
            <header className="conversation">
              <Link className="md:hidden" to="/tin-nhan" aria-label="Về danh sách hội thoại" onClick={() => setDraft("")}><ArrowLeft /></Link>
              <Avatar person={active} />
              <div className="min-w-0 flex-1"><strong>{active.name}</strong><p className="text-sm text-muted">{active.school}</p></div>
              <Button asChild variant="outline"><Link to={`/kham-pha/${people.indexOf(active) + 1}`} state={{ from: "connections" }}>Xem hồ sơ</Link></Button>
            </header>
            <div ref={log} className="message-log" role="log" aria-label="Nội dung hội thoại">
              {!list?.length && <p className="text-sm text-muted">Gửi lời chào để bắt đầu cuộc trò chuyện.</p>}
              {list?.map((message, index) => <p key={index} className={message.own ? "bubble own" : "bubble"}>{message.text}</p>)}
            </div>
            <form className="composer" onSubmit={submit}>
              <input aria-label="Tin nhắn" placeholder="Viết tin nhắn…" value={draft} maxLength={500} onChange={(event) => setDraft(event.target.value)} />
              <Button type="submit" aria-label="Gửi tin nhắn" disabled={!draft.trim()}><Send /></Button>
            </form>
          </section>
        ) : <p className="panel empty hidden text-muted md:grid">{id ? "Không tìm thấy hội thoại." : "Chọn một hội thoại."}</p>}
        {id && !active && <p className="p-4 text-muted md:hidden">Không tìm thấy hội thoại.</p>}
      </div>
    </>
  )
}

function App() {
  const client = useQueryClient()
  const { pathname } = useLocation()
  const isDiscovery = pathname === "/" || pathname === "/kham-pha"
  const session = useQuery({
    queryKey: ["session"],
    queryFn: async ({ signal }) => {
      try { return await api<Account>("/auth/session", { signal }) }
      catch (error) { if (error instanceof ApiError && error.status === 401) return null; throw error }
    },
    retry: false,
  })
  const [filters, setFilters] = useState(loadFilters)
  const [demoSeen, setDemoSeen] = useState<number[]>([])
  const [realSeen, setRealSeen] = useState<number[]>([])
  const [draft, setDraft] = useState<ProfileDraft>()
  const [matches, setMatches] = useState<Person[]>([people[1]])
  const [messages, setMessages] = useState<Record<string, DemoMessage[]>>({
    minh: [{ text: "Chào bạn! Bạn hay ghé quán cà phê nào quanh khu mình?", own: false }],
  })
  const [logoutError, setLogoutError] = useState("")
  const signedIn = !!session.data
  const demo = session.data === null && import.meta.env.VITE_DEMO_MODE === "true"

  function apply(value: Filters) {
    setFilters(value)
    try { localStorage.setItem("bkx-filters", JSON.stringify(value)) } catch { /* In-memory fallback. */ }
  }

  function like(id: number) {
    const person = people[id - 1]
    if (person) setMatches((current) => current.some((item) => item.id === person.id) ? current : [...current, person])
  }

  function send(id: string, message: string) {
    setMessages((current) => ({ ...current, [id]: [...(current[id] ?? []), { text: message, own: true }] }))
  }

  function updateSession(account: Account | null) {
    for (const key of ["profile", "discover", "connections", "public-profile"]) client.removeQueries({ queryKey: [key] })
    setRealSeen([])
    client.setQueryData(["session"], account)
  }

  async function logout() {
    setLogoutError("")
    try {
      await api("/auth/logout", { method: "POST" })
      updateSession(null)
    } catch (error) {
      setLogoutError(error instanceof Error ? error.message : "Không thể đăng xuất.")
    }
  }

  const discovery = <Discover filters={filters} apply={apply} demo={demo} signedIn={signedIn}
    seen={demo ? demoSeen : realSeen} onSeen={(id) => (demo ? setDemoSeen : setRealSeen)((current) => [...current, id])}
    onDemoLike={like} resetDemo={() => setDemoSeen([])} />
  const invite = <div className="panel empty"><p>Đăng nhập để sử dụng tài khoản thật.</p>
    <Button asChild><Link to="/tai-khoan">Đăng ký hoặc đăng nhập</Link></Button></div>

  return (
    <div className={`shell ${isDiscovery ? "discovery-shell" : ""} ${session.data?.email_verified ? schoolTheme(session.data.school) : ""}`}>
      <header className="topbar">
        <div className="topbar-identity">
          <Link className="brand mobile-brand" to="/" aria-label="BKX Match"><span className="brand-mark">BKX</span></Link>
          <div className="min-w-0">
            {isDiscovery ? <h1>Khám phá</h1> : <span className="topbar-title">BKX Match</span>}
            {signedIn ? <span className="account-badge">Tài khoản: {session.data?.school}</span> :
              demo && <span className="demo-label">Dữ liệu demo</span>}
            {isDiscovery && <p className="topbar-subtitle">Gợi ý sinh viên quanh Bách–Kinh–Xây</p>}
          </div>
        </div>
        {signedIn
          ? <button className="account-link" onClick={() => void logout()}>Đăng xuất</button>
          : <Link className="account-link" to="/tai-khoan">Tài khoản</Link>}
        <Button asChild className="header-chat" variant="outline"><Link to="/tin-nhan" aria-label="Tin nhắn"><MessageCircle /></Link></Button>
        <ApiStatus />
        {logoutError && <p role="alert">{logoutError}</p>}
      </header>
      <nav className="navigation" aria-label="Điều hướng chính">
        <Link className="brand sidebar-brand" to="/"><span className="brand-mark" aria-hidden="true">BKX</span><span>BKX Match{signedIn && <small>Tài khoản: {session.data?.school}</small>}</span></Link>
        {navigation.map(({ to, label, icon: Icon }) => <NavLink key={to} to={to} end={to === "/"} className={to === "/ket-noi" && pathname.startsWith("/tin-nhan") ? "nav-current" : undefined}><Icon size={21} /><span>{label}</span></NavLink>)}
      </nav>
      <main className="content">
        {session.isError && <p className="mb-3 text-primary" role="alert">{session.error.message} <button className="underline" onClick={() => void session.refetch()}>Thử lại</button></p>}
        <Suspense fallback={<p role="status">Đang tải màn hình…</p>}>
          <Routes>
            <Route path="/" element={discovery} />
            <Route path="/kham-pha/:profileId?" element={discovery} />
            <Route path="/ban-do" element={<SchoolMap appliedSchools={filters.schools} applySchools={(schools) => apply({ ...filters, schools })} />} />
            <Route path="/tai-khoan" element={signedIn ? <Navigate to="/ho-so" replace /> : <Signup onLogin={updateSession} />} />
            <Route path="/ket-noi" element={signedIn ? <Connections /> : demo ? <Chat matches={matches} messages={messages} send={send} /> : invite} />
            <Route path="/tin-nhan/:id?" element={demo ? <Chat matches={matches} messages={messages} send={send} /> :
              signedIn ? <Connections /> : invite} />
            <Route path="/ho-so" element={signedIn ? <StudentProfile /> : demo ? <Profile draft={draft} onSave={setDraft} /> : invite} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </main>
    </div>
  )
}


const queryClient = new QueryClient()
createRoot(document.getElementById("root")!).render(
  <StrictMode><QueryClientProvider client={queryClient}><BrowserRouter><App /></BrowserRouter></QueryClientProvider></StrictMode>,
)


