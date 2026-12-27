export const schools = ["Bách khoa Hà Nội", "Kinh tế Quốc dân", "Xây dựng Hà Nội"] as const

export const people = [
  { id: "mai", name: "Mai Anh", age: 21, school: schools[1], gender: "Nữ", initials: "MA", color: "rose", bio: "Mình thích đi tìm quán cà phê mới và chụp lại những góc phố nhỏ của Hà Nội.", interests: ["Cà phê", "Nhiếp ảnh", "Indie"] },
  { id: "minh", name: "Minh Quân", age: 22, school: schools[0], gender: "Nam", initials: "MQ", color: "blue", bio: "Cuối tuần thường chạy quanh hồ hoặc rủ bạn đi ăn bún chả.", interests: ["Chạy bộ", "Âm nhạc"] },
  { id: "linh", name: "Phương Linh", age: 20, school: schools[2], gender: "Nữ", initials: "PL", color: "green", bio: "Thích vẽ, đi triển lãm và tìm những cuốn sách cũ.", interests: ["Vẽ", "Đọc sách"] },
]

export type Person = (typeof people)[number]

