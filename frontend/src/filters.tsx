import { useEffect, useRef, useState, type FormEvent } from "react"
import { X } from "lucide-react"
import { z } from "zod"
import { Button } from "@/components/ui/button"
import { schoolCodes, schoolInfo, schoolShortName } from "./schools"

export const groups = {
  gender: { label: "Giới tính muốn tìm hiểu", options: ["Nữ", "Nam", "Phi nhị nguyên", "Khác"] },
  purpose: { label: "Mục đích kết nối", options: ["Mối quan hệ nghiêm túc", "Tìm hiểu trước", "Kết bạn", "Chưa xác định"] },
  interests: { label: "Sở thích", options: ["Cà phê", "Nhiếp ảnh", "Âm nhạc", "Đọc sách", "Chạy bộ", "Vẽ", "Du lịch", "Phim ảnh"] },
  smoking: { label: "Hút thuốc", options: ["Không", "Thỉnh thoảng", "Thường xuyên"] },
  drinking: { label: "Uống rượu/bia", options: ["Không", "Thỉnh thoảng", "Thường xuyên"] },
  children: { label: "Có con", options: ["Chưa có", "Đã có"] },
  wantChildren: { label: "Mong muốn có con", options: ["Muốn", "Không muốn", "Chưa chắc"] },
} as const

const groupKeys = ["gender", "purpose", "interests", "smoking", "drinking", "children"] as const
const school = z.enum(schoolCodes)
const schema = z.object({
  schools: z.array(school),
  minAge: z.number().int().min(18).max(120).optional(),
  maxAge: z.number().int().min(18).max(120).optional(),
  origin: school.optional(),
  distance: z.number().min(0).max(20).optional(),
  minHeight: z.number().int().min(100).max(250).optional(),
  maxHeight: z.number().int().min(100).max(250).optional(),
  gender: z.array(z.enum(groups.gender.options)),
  purpose: z.array(z.enum(groups.purpose.options)),
  interests: z.array(z.enum(groups.interests.options)),
  smoking: z.array(z.enum(groups.smoking.options)),
  drinking: z.array(z.enum(groups.drinking.options)),
  children: z.array(z.enum(groups.children.options)),
}).refine((value) => (
  (!value.minAge || !value.maxAge || value.minAge <= value.maxAge) &&
  (!value.minHeight || !value.maxHeight || value.minHeight <= value.maxHeight) &&
  (value.distance === undefined || !!value.origin)
))

export type Filters = z.infer<typeof schema>
export const emptyFilters: Filters = {
  schools: [], gender: [], purpose: [], interests: [], smoking: [], drinking: [], children: [],
}

export function loadFilters(): Filters {
  try {
    const result = schema.safeParse(JSON.parse(localStorage.getItem("bkx-filters") ?? "null"))
    if (result.success) return result.data
  } catch { /* Browser storage can be unavailable. */ }
  return emptyFilters
}

export function countFilters(filters: Filters) {
  return [!!filters.schools.length, ...groupKeys.map((key) => !!filters[key].length),
    filters.minAge !== undefined || filters.maxAge !== undefined,
    filters.minHeight !== undefined || filters.maxHeight !== undefined,
    filters.distance !== undefined].filter(Boolean).length
}

function Options<T extends string>({ label, values, selected, onChange, name = (value) => value }: {
  label: string; values: readonly T[]; selected: readonly T[]; onChange: (values: T[]) => void; name?: (value: T) => string
}) {
  return <fieldset>
    <legend>{label}</legend>
    <div className="flex flex-wrap gap-2">
      <button type="button" className="choice" aria-pressed={!selected.length} onClick={() => onChange([])}>Không giới hạn</button>
      {values.map((value) => <button key={value} type="button" className="choice" aria-pressed={selected.includes(value)}
        onClick={() => onChange(selected.includes(value) ? selected.filter((item) => item !== value) : [...selected, value])}>
        {name(value)}
      </button>)}
    </div>
  </fieldset>
}

function Range({ title, unit, low, high, from, to, update }: {
  title: string; unit: string; low: number; high: number; from?: number; to?: number; update: (from?: number, to?: number) => void
}) {
  const active = from !== undefined || to !== undefined
  return <fieldset>
    <legend>{title}</legend>
    <label className="toggle"><input type="checkbox" checked={active} onChange={(event) => event.target.checked ? update(low, high) : update()} /> Giới hạn {title.toLowerCase()}</label>
    {active ? <div className="grid gap-3 sm:grid-cols-2">
      <label>Tối thiểu · {from ?? low} {unit}<input type="range" min={low} max={high} value={from ?? low} onChange={(e) => update(+e.target.value, Math.max(to ?? high, +e.target.value))} /></label>
      <label>Tối đa · {to ?? high} {unit}<input type="range" min={low} max={high} value={to ?? high} onChange={(e) => update(Math.min(from ?? low, +e.target.value), +e.target.value)} /></label>
    </div> : <span className="range-note text-sm text-muted">Không giới hạn</span>}
  </fieldset>
}

export function FilterDialog({ filters, onApply, onClose }: { filters: Filters; onApply: (value: Filters) => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [draft, setDraft] = useState(filters)
  const [error, setError] = useState("")
  useEffect(() => { if (ref.current && !ref.current.open) ref.current.showModal() }, [])

  function apply(event: FormEvent) {
    event.preventDefault()
    const checked = schema.safeParse(draft)
    if (!checked.success) {
      setError("Chọn trường xuất phát hoặc tắt giới hạn khoảng cách.")
      return
    }
    onApply(checked.data)
    ref.current?.close()
  }

  function options(key: typeof groupKeys[number]) {
    return <Options<string> key={key} label={groups[key].label} values={groups[key].options} selected={draft[key]}
      onChange={(values) => setDraft({ ...draft, [key]: values })} />
  }

  return <dialog className="filter-sheet" ref={ref} onClose={onClose} aria-labelledby="filter-title">
    <form className="filter-layout" onSubmit={apply}>
      <header><div><h2 id="filter-title">Bộ lọc khám phá <span className="chip">{countFilters(draft)}</span></h2><p className="mt-1 text-sm text-muted">Tuỳ chỉnh trường, độ tuổi, sở thích và lối sống.</p></div>
        <Button variant="outline" type="button" onClick={() => ref.current?.close()} aria-label="Đóng bộ lọc"><X /></Button></header>
      <div className="filter-fields">
        <section className="filter-section"><h3>A. Khu vực và trường</h3>
        <Options label="Trường" values={schoolCodes} selected={draft.schools} onChange={(schools) => setDraft({ ...draft, schools })} name={(code) => `${code} · ${schoolShortName[code]}`} />
        <fieldset>
          <legend>Khoảng cách giữa các trường</legend>
          <p className="mb-2 text-sm text-muted">Tính theo đường chim bay giữa các cơ sở. Chọn trường xuất phát để sử dụng.</p>
          <label className="toggle"><input type="checkbox" checked={draft.distance !== undefined} onChange={(event) => setDraft({ ...draft, distance: event.target.checked ? 0.5 : undefined })} /> Giới hạn khoảng cách</label>
          {draft.distance === undefined ? <span className="range-note text-sm text-muted">Không giới hạn</span> : <div className="grid gap-3 sm:grid-cols-2">
            <label>Trường xuất phát<select value={draft.origin ?? ""} onChange={(event) => setDraft({ ...draft, origin: school.safeParse(event.target.value).data })}>
              <option value="">Chọn trường xuất phát</option>{schoolCodes.map((item) => <option key={item} value={item}>{schoolInfo[item].name}</option>)}
            </select></label>
            <label>Tối đa · {draft.distance.toLocaleString("vi-VN")} km<input type="range" min="0" max="2" step="0.05" value={draft.distance} onChange={(e) => setDraft({ ...draft, distance: +e.target.value })} /></label>
          </div>}
        </fieldset>
        </section>
        <section className="filter-section"><h3>B. Người bạn muốn gặp</h3>
          <Range title="Khoảng tuổi" unit="tuổi" low={18} high={120} from={draft.minAge} to={draft.maxAge}
            update={(minAge, maxAge) => setDraft({ ...draft, minAge, maxAge })} />
          {options("gender")}
          {options("purpose")}
        </section>
        <section className="filter-section"><h3>C. Sở thích</h3>{options("interests")}</section>
        <section className="filter-section"><h3>D. Lối sống</h3>
          {options("smoking")}
          {options("drinking")}
          {options("children")}
        <Range title="Chiều cao" unit="cm" low={100} high={250} from={draft.minHeight} to={draft.maxHeight}
          update={(minHeight, maxHeight) => setDraft({ ...draft, minHeight, maxHeight })} />
        </section>
        <p className="filter-note text-sm text-muted">Hồ sơ cần khớp mọi nhóm đã chọn. Trong một nhóm, chỉ cần khớp một lựa chọn. Hồ sơ thiếu thông tin ở nhóm đang lọc sẽ được loại khỏi kết quả.</p>
      </div>
      <footer>
        {error && <p role="alert" className="mb-2 text-sm text-primary">{error}</p>}
        <div className="grid grid-cols-2 gap-3">
          <Button type="button" variant="outline" onClick={() => { setDraft(emptyFilters); setError("") }}>Đặt lại</Button>
          <Button type="submit">Áp dụng bộ lọc</Button>
        </div>
      </footer>
    </form>
  </dialog>
}
