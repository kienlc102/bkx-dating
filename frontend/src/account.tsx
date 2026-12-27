import { Mail, ShieldCheck } from "lucide-react"
import { OnboardingSteps } from "@/components/onboarding-steps"
import { useEffect, useState, type FormEvent } from "react"
import { useNavigate } from "react-router-dom"
import { ApiError, api, json } from "./api"
import { Button } from "@/components/ui/button"
import { schoolInfo, schoolTheme, type School } from "./schools"

export type Account = { school: School; email_verified: boolean }
type Delivery = { masked_email: string; expires_in: number; retry_in: number }

export function Signup({ onLogin }: { onLogin: (account: Account) => void }) {
  const [step, setStep] = useState<"email" | "otp" | "finish" | "login">("email")
  const [email, setEmail] = useState("")
  const [code, setCode] = useState("")
  const [password, setPassword] = useState("")
  const [delivery, setDelivery] = useState<Delivery>()
  const [proof, setProof] = useState<{ grant: string; school: School }>()
  const [retryAt, setRetryAt] = useState(0)
  const [expiresAt, setExpiresAt] = useState(0)
  const [clock, setClock] = useState(Date.now)
  const [error, setError] = useState("")
  const [pending, setPending] = useState(false)
  const navigate = useNavigate()
  const seconds = Math.max(0, Math.ceil((retryAt - clock) / 1000))
  const remaining = Math.max(0, Math.ceil((expiresAt - clock) / 1000))

  useEffect(() => {
    if (step !== "otp") return
    const timer = setInterval(() => setClock(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [step])

  function changeStep(next: typeof step) {
    setStep(next)
    setCode("")
    setPassword("")
    setProof(undefined)
    setError("")
  }

  async function sendCode() {
    const result = await api<Delivery>("/auth/send", json("POST", { email }))
    setDelivery(result)
    setCode("")
    const sentAt = Date.now()
    setClock(sentAt)
    setRetryAt(sentAt + result.retry_in * 1000)
    setExpiresAt(sentAt + result.expires_in * 1000)
    setStep("otp")
  }

  async function run(action: () => Promise<void>, sending = false) {
    setPending(true)
    setError("")
    try {
      await action()
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : "Có lỗi xảy ra.")
      if (sending && issue instanceof ApiError && issue.retryAfter) {
        setRetryAt(Date.now() + issue.retryAfter * 1000)
      }
    } finally {
      setPending(false)
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (pending) return
    await run(async () => {
      if (step === "email") return sendCode()
      if (step === "otp") {
        setProof(await api("/auth/verify", json("POST", { email, code })))
        setStep("finish")
        return
      }
      const account = await api<Account>(step === "login" ? "/auth/login" : "/auth/finish",
        json("POST", { email, password, ...(step === "finish" ? { grant: proof?.grant } : {}) }))
      onLogin(account)
      navigate(step === "login" ? "/" : "/ho-so")
    }, step === "email")
  }

  const title = { email: "Đăng ký bằng email trường", otp: "Nhập mã xác minh", finish: "Hoàn tất tài khoản", login: "Đăng nhập" }[step]
  return <section className="onboarding">
    {step !== "login" && <OnboardingSteps current={step === "email" ? 1 : 2} />}
    <h1>{title}</h1>
    <p className="intro">{step === "otp" ? `Mã đã được gửi tới ${delivery?.masked_email}.` :
      "Dành cho sinh viên từ 18 tuổi của HUST, HUCE và NEU."}</p>
    {import.meta.env.VITE_MAIL_MODE === "mailpit" && <p className="mb-4 text-sm text-muted">Chế độ gửi thư thử nghiệm. Mã nằm trong hộp thư Mailpit trên máy phát triển.</p>}
    <form className="panel form-panel onboarding-form" onSubmit={submit}>
      {(step === "email" || step === "login") && <label>Email sinh viên
        <span className="onboarding-email"><Mail size={18} aria-hidden="true" /><input type="email" autoComplete="email" placeholder="mã-sinh-viên@tên-miền-trường" required maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} /></span>
      </label>}
      {step === "email" && <p className="onboarding-notice"><ShieldCheck size={20} />Dành cho sinh viên từ 18 tuổi. Email trường được dùng để xác minh trường và chỉ hiển thị với bạn.</p>}
      {step === "otp" && <>
        <label>Mã 6 chữ số<span className="otp-field">
          <span className="otp-slots" aria-hidden="true">{Array.from({ length: 6 }, (_, index) => <span key={index}>{code[index] || "·"}</span>)}</span>
          <input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" required
          value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} /></span></label>
        <p className="text-sm text-muted">{remaining ? `Mã hết hạn sau ${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, "0")}.` : "Mã đã hết hạn. Hãy gửi lại mã."}</p>
      </>}
      {step === "finish" && proof && <div className={schoolTheme(proof.school)}>
        <strong className="school-label">{schoolInfo[proof.school].name} · Đã xác minh email trường</strong>
        <p className="mt-2 text-sm text-muted">Trường được điền từ email. Hãy bổ sung thông tin của bạn ở bước tiếp theo.</p>
      </div>}
      {(step === "finish" || step === "login") && <label>Mật khẩu BKX
        <input type="password" autoComplete={step === "login" ? "current-password" : "new-password"} required
          minLength={step === "finish" ? 12 : undefined} maxLength={128} value={password} onChange={(e) => setPassword(e.target.value)} />
      </label>}
      {error && <p role="alert" className="text-primary">{error}</p>}
      <Button type="submit" disabled={pending || (step === "otp" && (!remaining || code.length !== 6))}>
        {pending ? "Đang xử lý…" : { email: "Gửi mã", otp: "Xác minh mã", finish: "Tạo tài khoản", login: "Đăng nhập" }[step]}
      </Button>
      <div className="flex flex-wrap gap-2">
        {step === "otp" && <Button variant="outline" type="button" disabled={pending || seconds > 0}
          onClick={() => void run(sendCode, true)}>{seconds ? `Gửi lại sau ${seconds} giây` : "Gửi lại mã"}</Button>}
        {(step === "otp" || step === "finish") && <Button variant="outline" type="button" disabled={pending}
          onClick={() => changeStep("email")}>Đổi email</Button>}
        {(step === "login" || step === "email") && <Button variant="outline" type="button" disabled={pending}
          onClick={() => changeStep(step === "login" ? "email" : "login")}>{step === "login" ? "Tạo tài khoản" : "Tôi đã có tài khoản"}</Button>}
      </div>
    </form>
  </section>

}
