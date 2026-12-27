const steps = ["Email", "Mã OTP", "Hồ sơ"]

export function OnboardingSteps({ current }: { current: 1 | 2 | 3 }) {
  return <ol className="onboarding-steps" aria-label="Tiến trình đăng ký">
    {steps.map((step, index) => <li key={step} aria-current={index + 1 === current ? "step" : undefined} className={index + 1 <= current ? "step-reached" : ""}>
      <span>{index + 1}</span>{step}
    </li>)}
  </ol>
}
