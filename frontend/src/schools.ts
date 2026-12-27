export const schoolCodes = ["HUST", "HUCE", "NEU"] as const
export type School = typeof schoolCodes[number]

export const schoolInfo = {
  HUST: { name: "Đại học Bách khoa Hà Nội", address: "1 Đại Cồ Việt" },
  HUCE: { name: "Trường Đại học Xây dựng Hà Nội", address: "55 Giải Phóng" },
  NEU: { name: "Đại học Kinh tế Quốc dân", address: "207 Giải Phóng" },
} satisfies Record<School, { name: string; address: string }>

export const schoolShortName = { HUST: "Bách khoa", HUCE: "Xây dựng", NEU: "Kinh tế Quốc dân" } satisfies Record<School, string>

export function schoolTheme(school: School) {
  return `school-${school.toLowerCase()}`
}
