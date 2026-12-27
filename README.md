# BKX Dating

Bản mẫu web hẹn hò dành cho sinh viên từ 18 tuổi ở khu vực Bách–Kinh–Xây, Hà Nội.

## Chạy trên máy

Cần Docker Desktop hoặc Docker Engine có Compose v2. Từ thư mục gốc, trên PowerShell:

```powershell
Copy-Item .env.example .env
docker compose up --build
```

- Giao diện mở tại http://localhost:5173.
- API tại http://localhost:8000/health và tài liệu OpenAPI tại http://localhost:8000/docs.
- PostgreSQL chỉ mở trong mạng Compose. Dữ liệu nằm trong volume `postgres_data`.
- Backend đợi PostgreSQL sẵn sàng rồi chạy `alembic upgrade head` trước khi khởi động. Migration `0001` tạo bảng `users` để dùng ở giai đoạn tài khoản.
- Mặc định, các cổng chỉ mở trên máy phát triển. Có thể bật truy cập LAN theo hướng dẫn bên dưới.
- Dừng bằng `docker compose down`. Compose giữ lại volume khi dừng theo cách này.

Nếu frontend báo API chưa sẵn sàng, kiểm tra `docker compose logs backend db` rồi bấm **Thử lại**. Giữ hostname frontend khớp với `FRONTEND_ORIGINS`; liệt kê nhiều origin bằng dấu phẩy khi cần. Các giá trị trong `.env.example` dành cho phát triển cục bộ.

## Thử trên điện thoại cùng mạng LAN

Dùng `ipconfig` trên Windows để lấy IPv4 của bộ điều hợp Wi-Fi hoặc Ethernet đang kết nối. Ví dụ, nếu địa chỉ là `192.168.1.20`, đặt hai giá trị sau trong `.env`:

```dotenv
FRONTEND_BIND_HOST=192.168.1.20
VITE_API_URL=/api
```

Chạy lại `docker compose up --build -d` rồi mở `http://192.168.1.20:5173` trên điện thoại. Bạn cũng dùng địa chỉ này trên máy tính trong chế độ LAN. Vite chuyển tiếp `/api/health` tới backend trong mạng Compose.

Nếu điện thoại không mở được trang, thử cùng URL trên máy tính. Khi máy tính mở được nhưng điện thoại không mở được, kiểm tra Windows Firewall cho TCP 5173 trên mạng Private và chế độ cô lập thiết bị của Wi-Fi khách. Đặt lại `FRONTEND_BIND_HOST=127.0.0.1` để quay về chế độ chỉ truy cập từ máy phát triển.

## Phạm vi giai đoạn 1

| Khu vực | Trạng thái |
| --- | --- |
| Trạng thái hệ thống | Frontend gọi thật `GET /health` bằng TanStack Query. API chạy `SELECT 1` và trả HTTP 503 khi không kết nối được PostgreSQL. |
| Khám phá | Hồ sơ giả, lọc theo trường, tuổi và giới tính; mỗi lần xem một hồ sơ. Nút Thích mô phỏng một kết nối ngay để thử luồng. |
| Kết nối và tin nhắn | Hội thoại và gửi tin văn bản giả, hai cột trên desktop và từng màn trên điện thoại. |
| Tạo hồ sơ | React Hook Form và Zod kiểm tra dữ liệu demo, gồm ngày sinh và tuổi tối thiểu. Bản nháp chỉ sống trong bộ nhớ và mất khi tải lại trang. |
| Ảnh | Hồ sơ mẫu dùng chữ cái đại diện. Upload và object storage thuộc giai đoạn hồ sơ. |

Chỉ dùng dữ liệu giả khi thử. Ngày sinh trong form demo không được gửi lên API. Điều kiện 18+ phải được thực thi phía backend khi triển khai tài khoản và hồ sơ.

## Kiểm tra

```powershell
docker compose config --quiet
docker compose exec backend alembic current
Invoke-RestMethod http://localhost:8000/health
cd frontend
npm.cmd ci
npm.cmd run build
```

Khi kiểm tra giao diện, mở Khám phá, Kết nối, Tin nhắn và Hồ sơ ở độ rộng 320–390 px và từ 1280 px. Thử bộ lọc rỗng, chuyển hội thoại, gửi tin, lưu hồ sơ và mở bàn phím khi nhập. Thử nút **Thử lại** khi backend dừng và khi backend chạy lại.

## Giai đoạn 2

Triển khai đăng ký, xác minh email, đăng nhập, đăng xuất, đặt lại mật khẩu và lưu hồ sơ. Backend sẽ kiểm tra 18+, dùng phiên đăng nhập để xác định người thao tác và chỉ trả các trường hồ sơ công khai được phép. Xác minh email trường có mục đích riêng với xác minh tuổi và danh tính. Chỉ cấu hình domain trường sau khi kiểm chứng.

