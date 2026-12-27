import { useState } from "react"
import { useNavigate } from "react-router-dom"
import { ArrowRight, CheckCircle2, ChevronRight, Layers2, MapPin, Minus, Plus, RotateCcw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { schoolCodes, schoolInfo, schoolTheme, type School } from "./schools"

export function SchoolMap({ appliedSchools, applySchools }: { appliedSchools: School[]; applySchools: (value: School[]) => void }) {
  const [selected, setSelected] = useState<School | undefined>(appliedSchools.length === 1 ? appliedSchools[0] : undefined)
  const [zoom, setZoom] = useState(1)
  const navigate = useNavigate()

  function discover(schools: School[]) {
    applySchools(schools)
    navigate("/")
  }

  return <>
    <div className="page-heading"><div><h1>Bản đồ trường</h1><p className="intro">Sơ đồ khu vực Bách–Kinh–Xây</p></div>
      <Button variant="outline" onClick={() => discover([])}>Tất cả trường</Button>
    </div>
    <div className="school-map-layout">
      <section className="panel map-panel" aria-label="Sơ đồ các trường">
        <header className="map-panel-header"><span className="account-badge"><Layers2 size={16} /> Sơ đồ 2D</span><span>Bắc ↑</span></header>
        <div className="map-surface">
          <div className="map-picture" style={{ transform: `scale(${zoom})` }}>
            <svg viewBox="0 0 560 440" preserveAspectRatio="none" aria-hidden="true">
              <rect width="560" height="440" fill="#f8f7f4" />
              <rect x="20" y="18" width="108" height="68" rx="14" fill="#e6f2e8" />
              <path d="M0 98H560M140 0V440" stroke="#e4e4e7" strokeWidth="14" />
              <path d="M372 98V440M140 226H560" stroke="#e4e4e7" strokeWidth="10" />
              <g fill="#52525b" fontSize="15">
                <text x="255" y="82">Đại Cồ Việt</text>
                <text x="120" y="295" transform="rotate(-90 120 295)">Giải Phóng</text>
                <text x="390" y="210">Lê Thanh Nghị</text>
                <text x="390" y="368" transform="rotate(-90 390 368)">Trần Đại Nghĩa</text>
              </g>
            </svg>
            <div className="map-campus-buttons">
              {schoolCodes.map((code) => <button type="button" key={code} className={`map-campus ${schoolTheme(code)}`} onClick={() => setSelected(code)}
                aria-pressed={selected === code} aria-label={`${code} · ${schoolInfo[code].name}`}>
                <strong>{code}</strong><small>{schoolInfo[code].address}</small>
              </button>)}
            </div>
          </div>
          <div className="map-controls">
            <Button variant="outline" aria-label="Phóng to" disabled={zoom >= 1.4} onClick={() => setZoom((value) => Math.min(1.4, value + .2))}><Plus /></Button>
            <Button variant="outline" aria-label="Thu nhỏ" disabled={zoom <= 1} onClick={() => setZoom((value) => Math.max(1, value - .2))}><Minus /></Button>
            <Button variant="outline" aria-label="Đặt lại mức thu phóng" onClick={() => setZoom(1)}><RotateCcw /></Button>
          </div>
        </div>
        <footer className="map-panel-footer"><span>Vị trí tương đối, chỉ dùng để định hướng</span><span>{Math.round(zoom * 100)}%</span></footer>
      </section>
      <aside className="grid content-start gap-4">
        {selected && <article className={`panel school-panel p-5 ${schoolTheme(selected)}`}>
          <div className="flex items-start justify-between gap-2"><h2>{schoolInfo[selected].name}</h2><span className="chip school-chip">{selected}</span></div>
          <p className="my-3 text-sm text-muted">{schoolInfo[selected].address}, Hà Nội</p>
          <Button className="school-action w-full" onClick={() => discover([selected])}>Khám phá sinh viên trường này <ArrowRight /></Button>
        </article>}
        <section className="panel p-4"><h2 className="mb-3">Danh sách trường</h2>
          <ul className="grid gap-2">{schoolCodes.map((code) => <li key={code}>
            <button type="button" className={`map-school-row ${schoolTheme(code)}`} aria-pressed={selected === code}
              onClick={() => setSelected(selected === code ? undefined : code)}>
              <MapPin size={20} /><span><strong>{code} — {schoolInfo[code].name}</strong><small>{schoolInfo[code].address}</small></span>
              {selected === code ? <CheckCircle2 size={18} /> : <ChevronRight size={18} />}
            </button>
          </li>)}</ul>
        </section>
      </aside>
    </div>
  </>
}

