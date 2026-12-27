const base = (import.meta.env.VITE_API_URL || "/api").replace(/\/$/, "")

export class ApiError extends Error {
  constructor(public status: number, message: string, public retryAfter: number) {
    super(message)
  }
}

export function endpoint(path: string) {
  return `${base}${path}`
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  let response: Response
  try {
    response = await fetch(endpoint(path), { credentials: "same-origin", ...options })
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") throw error
    throw new Error("Không kết nối được máy chủ. Vui lòng thử lại.")
  }
  if (response.status === 204) return undefined as T
  const data = await response.json().catch(() => null)
  if (!response.ok || data === null) {
    throw new ApiError(
      response.status,
      typeof data?.detail === "string" ? data.detail : "Dữ liệu không hợp lệ hoặc máy chủ chưa sẵn sàng.",
      Number(response.headers.get("Retry-After")) || 0,
    )
  }
  return data as T
}

export function json(method: "POST" | "PUT", payload: unknown): RequestInit {
  return { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) }
}
