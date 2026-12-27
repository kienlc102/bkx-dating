import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"
import { z } from "zod"
import { Button } from "@/components/ui/button"
import { schools } from "./demo"

const schema = z.object({
  name: z.string().trim().min(2, "Nhập ít nhất 2 ký tự.").max(60),
  birth: z.iso.date("Nhập ngày sinh hợp lệ.").refine((value) => {
    const today = new Date()
    const [year, month, day] = value.split("-").map(Number)
    const beforeBirthday = today.getMonth() + 1 < month ||
      (today.getMonth() + 1 === month && today.getDate() < day)
    return year >= 1900 && today.getFullYear() - year - Number(beforeBirthday) >= 18
  }, "Bạn phải đủ 18 tuổi và nhập năm sinh từ 1900."),
  school: z.enum(schools, { error: "Chọn trường của bạn." }),
  bio: z.string().trim().max(300),
  interests: z.string().trim().max(120),
  lookingFor: z.enum(["Tất cả", "Nữ", "Nam", "Khác"]),
})

export type ProfileDraft = z.infer<typeof schema>

export function Profile({ draft, onSave }: { draft?: ProfileDraft; onSave: (value: ProfileDraft) => void }) {
  const { register, handleSubmit, formState: { errors, isSubmitSuccessful, isDirty } } = useForm({
    resolver: zodResolver(schema),
    defaultValues: draft ?? { name: "", birth: "", bio: "", interests: "", lookingFor: "Tất cả" },
  })

  return (
    <>
      <h1>{draft ? "Hồ sơ của bạn" : "Tạo hồ sơ"}</h1>
      <p className="intro">Bản demo chỉ giữ nội dung trong phiên này. Hãy dùng thông tin giả để thử.</p>
      <form className="panel grid gap-5 p-5 sm:p-7" noValidate onSubmit={handleSubmit(onSave)}>
        <label>Tên hiển thị
          <input {...register("name")} maxLength={60} aria-invalid={!!errors.name} aria-describedby={errors.name ? "name-error" : undefined} />
          {errors.name && <small id="name-error" role="alert">{errors.name.message}</small>}
        </label>
        <div className="grid gap-5 sm:grid-cols-2">
          <label>Ngày sinh
            <input type="date" {...register("birth")} aria-invalid={!!errors.birth} aria-describedby={errors.birth ? "birth-error" : undefined} />
            {errors.birth && <small id="birth-error" role="alert">{errors.birth.message}</small>}
          </label>
          <label>Trường
            <select defaultValue={draft?.school ?? ""} {...register("school")} aria-invalid={!!errors.school} aria-describedby={errors.school ? "school-error" : undefined}>
              <option value="" disabled>Chọn trường</option>
              {schools.map((school) => <option key={school}>{school}</option>)}
            </select>
            {errors.school && <small id="school-error" role="alert">{errors.school.message}</small>}
          </label>
        </div>
        <label>Giới thiệu <textarea {...register("bio")} maxLength={300} rows={3} /></label>
        <label>Sở thích <input {...register("interests")} maxLength={120} placeholder="Ví dụ: Đọc sách, cà phê" /></label>
        <label>Giới tính muốn tìm
          <select {...register("lookingFor")}>
            {["Tất cả", "Nữ", "Nam", "Khác"].map((gender) => <option key={gender}>{gender}</option>)}
          </select>
        </label>
        <div>
          <Button type="submit">Lưu hồ sơ demo</Button>
          {isSubmitSuccessful && <p className="mt-2 text-sm" role="status">Đã lưu hồ sơ trong bộ nhớ của trang.</p>}
          {isDirty && !isSubmitSuccessful && <p className="mt-2 text-sm text-muted">Hồ sơ có thay đổi chưa lưu.</p>}
        </div>
      </form>
    </>
  )
}
