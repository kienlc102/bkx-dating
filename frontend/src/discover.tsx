import { useState, type ReactNode } from "react"
import { Link, useLocation, useNavigate, useParams } from "react-router-dom"
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query"
import { ArrowLeft, ArrowRight, BadgeCheck, GraduationCap, Heart, MapPin, MessageCircle, SearchX, SlidersHorizontal, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { ApiError, api, endpoint, json } from "./api"
import { FilterDialog, countFilters, groups, type Filters } from "./filters"
import { schoolInfo, schoolTheme, type School } from "./schools"

export type Card = {
  id: number; name: string; age: number; school: School; verified: boolean; hasPhoto: boolean
  bio?: string; interests?: string[]; purpose?: string; smoking?: string; drinking?: string
  children?: string; wantChildren?: string; height?: number
}
type Page = { items: Card[]; next: number | null }
const demoPortraits = ["portrait_neu_linh", "portrait_hust_minh", "portrait_huce_trang"]

export function demoPortrait(id: number) {
  const portrait = demoPortraits[id - 1]
  return portrait ? `/demo-portraits/${portrait}.jpg` : undefined
}

function Portrait({ card, demo }: { card: Card; demo: boolean }) {
  const src = demo ? demoPortrait(card.id) : card.hasPhoto ? endpoint(`/profiles/${card.id}/photo`) : undefined
  return <div className={`school-portrait ${src ? "with-photo" : ""}`}>
    {src ? <img key={src} width={760} height={950} src={src} alt={`Ảnh của ${card.name}`} />
      : <span className="portrait-initials" aria-hidden="true">{card.name.split(/\s+/).slice(-2).map((word) => word[0]).join("")}</span>}
    {card.verified && <span className="verification"><BadgeCheck size={16} />Đã xác minh email trường</span>}
  </div>
}

function CardView({ card, demo, detail = false, actions }: { card: Card; demo: boolean; detail?: boolean; actions?: ReactNode }) {
  const lifestyle = (["smoking", "drinking", "children", "wantChildren"] as const)
    .filter((key) => !!card[key]).map((key) => [groups[key].label, card[key]])
  if (card.height) lifestyle.push(["Chiều cao", `${card.height} cm`])
  return <article className={`panel person-card school-panel ${schoolTheme(card.school)} ${detail ? "profile-detail-card" : ""}`}>
    <Portrait card={card} demo={demo} />
    <div className="profile-copy">
      <div className="profile-identity"><h2>{card.name}, {card.age}</h2>
      <p className="school-label profile-school"><GraduationCap size={18} />{card.school} · {schoolInfo[card.school].name}</p></div>
      {card.bio && <section>{detail && <h3>Giới thiệu</h3>}<p className="wrap-anywhere">{card.bio}</p></section>}
      {detail && card.purpose && <section><h3>Mục tiêu kết nối</h3><p>{card.purpose}</p></section>}
      {!!card.interests?.length && <section>{detail && <h3>Sở thích</h3>}
        <ul className="flex flex-wrap gap-2">{card.interests.map((item) => <li key={item} className="chip school-chip">{item}</li>)}</ul>
      </section>}
      {detail && !!lifestyle.length && <section><h3>Lối sống đã chia sẻ</h3><dl className="lifestyle-grid">
        {lifestyle.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl></section>}
      {!detail && <Link className="profile-detail-link" to={`/kham-pha/${card.id}`}>Xem hồ sơ đầy đủ <ArrowRight size={17} /></Link>}
      {actions}
    </div>
  </article>
}

function FilterSummary({ filters, onEdit }: { filters: Filters; onEdit: () => void }) {
  const age = [filters.minAge && `từ ${filters.minAge}`, filters.maxAge && `đến ${filters.maxAge}`].filter(Boolean).join(" ")
  return <aside className="discovery-aside">
    <section className="panel p-5">
      <div className="flex items-start justify-between gap-3"><h2>Tóm tắt bộ lọc hiện tại</h2>
        <button type="button" className="text-sm font-semibold text-primary" onClick={onEdit}>Chỉnh sửa</button></div>
      <dl className="summary-list">
        <div><dt>Trường ưu tiên</dt><dd>{filters.schools.join(", ") || "Tất cả trường"}</dd></div>
        <div><dt>Độ tuổi</dt><dd>{age ? `${age} tuổi` : "Từ 18 tuổi"}</dd></div>
        <div><dt>Khoảng cách giữa các trường</dt><dd>{filters.distance === undefined ? "Không giới hạn" : `${filters.distance.toLocaleString("vi-VN")} km từ ${filters.origin}`}</dd></div>
        {filters.purpose.length > 0 && <div><dt>Mục tiêu</dt><dd>{filters.purpose.join(", ")}</dd></div>}
      </dl>
    </section>
    <section className="panel p-5"><h2>Chọn theo bản đồ trường</h2>
      <p className="my-3 text-sm text-muted">Khám phá theo trường trong khu vực Bách–Kinh–Xây.</p>
      <Button asChild className="w-full"><Link to="/ban-do"><MapPin />Mở bản đồ trường</Link></Button>
    </section>
  </aside>
}

export function Discover({ filters, apply, demo, signedIn, seen, onSeen, onDemoLike, resetDemo }: {
  filters: Filters; apply: (filters: Filters) => void; demo: boolean; signedIn: boolean; seen: number[];
  onSeen: (id: number) => void; onDemoLike: (id: number) => void; resetDemo: () => void
}) {
  const client = useQueryClient()
  const { profileId } = useParams()
  const navigate = useNavigate()
  const fromConnections = useLocation().state?.from === "connections"
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(false)
  const [feedback, setFeedback] = useState("")
  const [error, setError] = useState("")
  const count = countFilters(filters)
  const feed = useInfiniteQuery({
    queryKey: ["discover", demo, filters],
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) => api<Page>(demo ? "/demo/discover" : "/discover",
      { ...json("POST", { ...filters, after: pageParam }), signal }),
    getNextPageParam: (page) => page.next ?? undefined,
    enabled: !profileId && (demo || signedIn),
    retry: false,
  })
  const detail = useQuery({
    queryKey: ["public-profile", demo, profileId],
    queryFn: ({ signal }) => api<Card>(`${demo ? "/demo" : ""}/profiles/${profileId}`, { signal }),
    enabled: !!profileId && (demo || signedIn),
    retry: false,
  })
  const person = feed.data?.pages.flatMap((page) => page.items).find((item) => !seen.includes(item.id))

  async function respond(card: Card, liked: boolean) {
    setPending(true)
    setError("")
    try {
      if (demo) {
        if (liked) onDemoLike(card.id)
      } else {
        await api(`/profiles/${card.id}/reaction`, json("PUT", { liked }))
        void client.invalidateQueries({ queryKey: ["connections"] })
      }
      onSeen(card.id)
      if (profileId) {
        navigate("/", { replace: true })
      } else {
        setFeedback(liked ? (demo ? `Đã kết nối demo với ${card.name}.` : `Đã thích ${card.name}.`) : `Đã bỏ qua ${card.name}.`)
      }
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : "Không lưu được lựa chọn.")
    } finally {
      setPending(false)
    }
  }

  function actions(card: Card) {
    return <div className="profile-actions">
      <Button variant="outline" disabled={pending} onClick={() => void respond(card, false)}><X /> Bỏ qua</Button>
      <Button className="school-action" disabled={pending} onClick={() => void respond(card, true)}><Heart /> Thích</Button>
    </div>
  }

  const invite = <div className="panel empty"><p>Đăng nhập bằng email trường để khám phá hồ sơ.</p>
    <Button asChild><Link to="/tai-khoan">Đăng ký hoặc đăng nhập</Link></Button></div>

  if (profileId) return <>
    <Link className="back-link" to={fromConnections ? "/ket-noi" : "/"}><ArrowLeft size={18} />{fromConnections ? "Kết nối" : "Khám phá"}</Link>
    <h1>Hồ sơ chi tiết</h1>
    {error && <p className="feedback" role="alert">{error}</p>}
    {!demo && !signedIn ? invite : detail.isPending ? <p className="panel empty" role="status">Đang tải hồ sơ…</p>
      : detail.isError ? <div className="panel empty"><p role="alert">{detail.error.message}</p><Button variant="outline" onClick={() => void detail.refetch()}>Thử lại</Button></div>
      : <CardView card={detail.data} demo={demo} detail actions={!fromConnections && !seen.includes(detail.data.id) ? actions(detail.data) : undefined} />}
  </>

  return <>
    <div className="discovery-heading">
      <div className="discovery-toolbar">
        <Button variant="outline" onClick={() => setOpen(true)} aria-haspopup="dialog"><SlidersHorizontal /> Bộ lọc{count > 0 && <span className="filter-count">{count}</span>}</Button>
        <Button asChild variant="outline"><Link to="/ban-do"><MapPin /> Bản đồ trường</Link></Button>
      </div>
    </div>
    {open && <FilterDialog filters={filters} onClose={() => setOpen(false)} onApply={(value) => { setFeedback(""); apply(value) }} />}
    <div className="discovery-grid">
      <div className="min-w-0">
        {count > 0 && <ul className="applied-filters">
          {filters.schools.length > 0 && <li className="chip">{filters.schools.join(" · ")}</li>}
          <li className="chip">{count} tiêu chí đang áp dụng</li>
        </ul>}
        {feedback && <p className="feedback" role="status">{feedback}</p>}
        {error && <p className="feedback" role="alert">{error}</p>}
        {!demo && !signedIn ? invite : feed.isPending ? <p className="panel empty" role="status">Đang tải hồ sơ…</p>
          : feed.isError && !person ? <div className="panel empty">
            <p role="alert">{feed.error.message}</p>
            {feed.error instanceof ApiError && feed.error.status === 403
              ? <Button asChild><Link to="/ho-so">Bổ sung hồ sơ</Link></Button>
              : <Button variant="outline" onClick={() => void feed.refetch()}>Thử lại</Button>}
          </div> : person ? <CardView card={person} demo={demo} actions={actions(person)} /> : <div className="panel empty">
            {feed.hasNextPage ? <Button disabled={feed.isFetchingNextPage} onClick={() => void feed.fetchNextPage()}>
              {feed.isFetchingNextPage ? "Đang tải…" : "Xem thêm hồ sơ"}
            </Button> : <>
              <SearchX className="empty-icon" aria-hidden="true" />
              <h2>{count ? "Chưa tìm thấy người phù hợp" : "Hiện chưa có thêm hồ sơ"}</h2>
              {count > 0 && <Button variant="outline" onClick={() => setOpen(true)}>Điều chỉnh bộ lọc</Button>}
              {demo && seen.length > 0 && <Button variant="outline" onClick={() => { setFeedback(""); resetDemo() }}>Xem lại hồ sơ demo</Button>}
            </>}
          </div>}
      </div>
      <FilterSummary filters={filters} onEdit={() => setOpen(true)} />
    </div>
  </>
}

export function Connections() {
  const feed = useInfiniteQuery({
    queryKey: ["connections"], initialPageParam: 0,
    queryFn: ({ pageParam, signal }) => api<Page>(`/connections?after=${pageParam}`, { signal }),
    getNextPageParam: (page) => page.next ?? undefined, retry: false,
  })
  const items = feed.data?.pages.flatMap((page) => page.items) ?? []
  return <>
    <h1>Kết nối &amp; Tin nhắn</h1><p className="intro">Những người bạn và họ đã cùng bấm Thích.</p>
    {feed.isPending ? <p role="status">Đang tải kết nối…</p> : feed.isError
      ? <div className="panel empty"><p role="alert">{feed.error.message}</p><Button onClick={() => void feed.refetch()}>Thử lại</Button></div>
      : items.length ? <div className="chat inbox-layout"><section className="panel inbox-list"><h2>Kết nối của bạn</h2>
        <ul>{items.map((card) => <li key={card.id}><Link className="conversation" to={`/kham-pha/${card.id}`} state={{ from: "connections" }}>
          <span className={`avatar school-chip ${schoolTheme(card.school)}`} aria-hidden="true">
            {card.hasPhoto ? <img src={endpoint(`/profiles/${card.id}/photo`)} alt="" loading="lazy" /> : card.name[0]}
          </span>
          <span className="flex-1"><strong>{card.name}</strong><span className="block text-sm text-muted">{schoolInfo[card.school].name}</span></span><ArrowRight size={17} />
        </Link></li>)}</ul>
        </section>
        <div className="panel empty"><MessageCircle className="empty-icon" aria-hidden="true" />
          <h2>Tin nhắn</h2><p>Tin nhắn cho tài khoản thật chưa khả dụng.</p>
        </div>
      </div> : <div className="panel empty"><h2>Bạn chưa có kết nối</h2><Button asChild><Link to="/">Quay lại Khám phá</Link></Button></div>}
    {feed.hasNextPage && <Button className="mt-4" disabled={feed.isFetchingNextPage} onClick={() => void feed.fetchNextPage()}>Xem thêm kết nối</Button>}
  </>
}

