import { OnboardingSteps } from "@/components/onboarding-steps"
import { useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { BadgeCheck } from "lucide-react"
import { z } from "zod"
import { Button } from "@/components/ui/button"
import { api, json } from "./api"
import { groups } from "./filters"
import { schoolInfo, schoolTheme, type School } from "./schools"

const schema = z.object({
  name: z.string().trim().min(2, "Nhập ít nhất 2 ký tự.").max(60),
  birth: z.iso.date("Nhập ngày sinh hợp lệ."),
  bio: z.string().trim().max(300),
  interests: z.array(z.enum(groups.interests.options)).max(8),
  gender: z.union([z.literal(""), z.enum(groups.gender.options)]),
  lookingFor: z.union([z.literal(""), z.enum(groups.gender.options)]),
  purpose: z.union([z.literal(""), z.enum(groups.purpose.options)]),
  smoking: z.union([z.literal(""), z.enum(groups.smoking.options)]),
  drinking: z.union([z.literal(""), z.enum(groups.drinking.options)]),
  children: z.union([z.literal(""), z.enum(groups.children.options)]),
  wantChildren: z.union([z.literal(""), z.enum(groups.wantChildren.options)]),
  height: z.string().refine((value) => !value || (/^\d+$/.test(value) && +value >= 100 && +value <= 250), "Nhập từ 100 đến 250 cm."),
})
type Input = z.infer<typeof schema>
type Stored = Partial<Omit<Input, "height">> & { height?: number; hasPhoto: boolean }
type ProfileResult = { school: School; profile: Stored | null }

export function StudentProfile() {
  const query = useQuery({ queryKey: ["profile"], queryFn: ({ signal }) => api<ProfileResult>("/profile", { signal }), retry: false })
  if (query.isPending) return <p role="status">Đang tải hồ sơ…</p>
  if (query.isError) return <div className="panel empty"><p role="alert">{query.error.message}</p>
    <Button onClick={() => void query.refetch()}>Thử lại</Button></div>
  return <ProfileEditor school={query.data.school} stored={query.data.profile} />
}

const selects = ["gender", "lookingFor", "purpose", "smoking", "drinking", "children", "wantChildren"] as const

function ProfileEditor({ school, stored }: { school: School; stored: Stored | null }) {
  const client = useQueryClient()
  const [notice, setNotice] = useState("")
  const [error, setError] = useState("")
  const [photoBusy, setPhotoBusy] = useState(false)
  const [selectedPhoto, setSelectedPhoto] = useState<File>()
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<Input>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: "", birth: "", bio: "", interests: [], gender: "", lookingFor: "", purpose: "",
      smoking: "", drinking: "", children: "", wantChildren: "", ...stored,
      height: stored?.height?.toString() ?? "",
    },
  })

  async function save(values: Input) {
    setError("")
    setNotice("")
    try {
      const { name, birth, bio, interests, height, ...optional } = values
      await api("/profile", json("PUT", {
        name, birth, bio, interests, height: height ? Number(height) : null,
        ...Object.fromEntries(Object.entries(optional).map(([key, value]) => [key, value || null])),
      }))
      await client.invalidateQueries({ queryKey: ["profile"] })
      void client.invalidateQueries({ queryKey: ["discover"] })
      setNotice("Đã lưu hồ sơ.")
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : "Không lưu được hồ sơ.")
    }
  }

  async function photo(remove: boolean) {
    if (photoBusy || (!remove && !selectedPhoto)) return
    setPhotoBusy(true)
    setError("")
    setNotice("")
    try {
      if (!remove && selectedPhoto!.size > 4 * 1024 * 1024) throw new Error("Ảnh vượt quá 4 MB.")
      await api("/profile/photo", remove ? { method: "DELETE" } : {
        method: "PUT", body: selectedPhoto, headers: { "Content-Type": "application/octet-stream" },
      })
      setSelectedPhoto(undefined)
      await client.invalidateQueries({ queryKey: ["profile"] })
      setNotice(remove ? "Đã xóa ảnh." : "Đã lưu ảnh hồ sơ.")
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : "Không cập nhật được ảnh.")
    } finally {
      setPhotoBusy(false)
    }
  }

  return <>
    {!stored && <OnboardingSteps current={3} />}
    <h1>{stored ? "Hồ sơ của bạn" : "Hoàn tất hồ sơ"}</h1>
    <header className={`panel school-panel mt-4 p-5 ${schoolTheme(school)}`}>
      <h2>{schoolInfo[school].name}</h2><p className="school-label mt-2"><BadgeCheck size={18} /> Đã xác minh email trường</p>
    </header>
    <form className="panel form-panel mt-4" onSubmit={handleSubmit(save)} noValidate>
      <label>Tên hiển thị<input {...register("name")} maxLength={60} aria-invalid={!!errors.name} />
        {errors.name && <small role="alert">{errors.name.message}</small>}</label>
      <label>Ngày sinh<input {...register("birth")} type="date" aria-invalid={!!errors.birth} />
        {errors.birth && <small role="alert">{errors.birth.message}</small>}</label>
      <label>Giới thiệu<textarea {...register("bio")} maxLength={300} rows={3} /></label>
      <fieldset><legend>Sở thích</legend>
        <div className="flex flex-wrap gap-3">{groups.interests.options.map((item) => <label className="toggle" key={item}>
          <input type="checkbox" value={item} {...register("interests")} />{item}
        </label>)}</div>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        {selects.map((key) => {
          const group = key === "lookingFor" ? groups.gender : groups[key]
          const label = key === "gender" ? "Giới tính của bạn" : group.label
          return <label key={key}>{label}
            <select aria-label={label} {...register(key)}>
              <option value="">{key === "lookingFor" ? "Không giới hạn" : "Không muốn tiết lộ"}</option>
              {group.options.map((item) => <option key={item}>{item}</option>)}
            </select>
          </label>
        })}
        <label>Chiều cao (cm)<input {...register("height")} inputMode="numeric" placeholder="Không muốn tiết lộ" />
          {errors.height && <small role="alert">{errors.height.message}</small>}</label>
      </div>
      <Button type="submit" disabled={isSubmitting}>{isSubmitting ? "Đang lưu…" : "Lưu hồ sơ"}</Button>
    </form>
    {stored && <div className="panel form-panel mt-4">
      <label>Ảnh hồ sơ<input key={String(stored.hasPhoto) + notice} type="file" accept="image/jpeg,image/png,image/webp"
        onChange={(event) => setSelectedPhoto(event.target.files?.[0])} />
      </label>
      <p className="text-sm text-muted">JPEG, PNG hoặc WebP, tối đa 4 MB. Ảnh được lưu lại sau khi loại bỏ siêu dữ liệu.</p>
      <div className="flex flex-wrap gap-2">
        <Button disabled={photoBusy || !selectedPhoto} onClick={() => void photo(false)}>Lưu ảnh</Button>
        {stored.hasPhoto && <Button variant="outline" disabled={photoBusy} onClick={() => void photo(true)}>Xóa ảnh</Button>}
      </div>
    </div>}
    {notice && <p className="mt-4" role="status">{notice}</p>}
    {error && <p className="mt-4 text-primary" role="alert">{error}</p>}
  </>
}
