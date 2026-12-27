# BKX Dating

Web hẹn hò dành cho sinh viên từ 18 tuổi ở khu vực Bách–Kinh–Xây, Hà Nội. Frontend dùng React, Vite và Tailwind. Backend dùng FastAPI, PostgreSQL và Alembic.

## Chạy cục bộ

Tạo `.env` nếu chưa có. Với cấu hình cũ, đổi `VITE_API_URL=http://localhost:8000` thành `VITE_API_URL=/api` để frontend và API dùng cùng origin.

```powershell
if (!(Test-Path .env)) { Copy-Item .env.example .env }
docker compose up --build -d
```

- Giao diện tại http://localhost:5173. Backend dùng http://localhost:8000/health và http://localhost:8000/docs.
- Backend đợi PostgreSQL sẵn sàng rồi chạy migration. Migration `0002` mở rộng bảng `users`, giữ các hàng hiện có và thêm hồ sơ, lượt phản hồi, phiên đăng nhập cùng dữ liệu OTP. Các tài khoản cũ chưa xác minh không có badge và không xuất hiện trong Khám phá.
- `docker compose down` dừng stack và giữ volume dữ liệu.
- Chế độ demo cục bộ được gắn nhãn. Hồ sơ mẫu được truy vấn qua API demo riêng và không được chèn vào PostgreSQL. Hồ sơ, tin nhắn và lượt thích mô phỏng của giao diện demo không ghi vào tài khoản thật.

## Thử trên điện thoại cùng mạng LAN

Dùng `ipconfig` để lấy IPv4 của bộ điều hợp đang kết nối. Ví dụ, nếu IP là `192.168.1.20`, đặt `FRONTEND_BIND_HOST=192.168.1.20` và `VITE_API_URL=/api` trong `.env`. Chạy lại `docker compose up --build -d` rồi mở http://192.168.1.20:5173 trên điện thoại. Nếu chỉ máy tính mở được trang, kiểm tra Windows Firewall cho TCP 5173 trên mạng Private và chế độ cô lập thiết bị của Wi-Fi. Đặt `FRONTEND_BIND_HOST=127.0.0.1` để quay lại chế độ chỉ truy cập trên máy phát triển.

## Thử đăng ký và OTP

1. Đặt `BKX_ENV=development` và `BKX_MAIL_MODE=mailpit` trong `.env`.
2. Tạo hai bí mật riêng, mỗi bí mật bằng cách chạy `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. Điền lần lượt vào `BKX_OTP_SECRET` và `BKX_PROXY_SECRET`, giữ trong `.env`.
3. Chạy `docker compose --profile mail up --build -d`. Dùng địa chỉ thử nghiệm như `demo@sis.hust.edu.vn`, lấy mã ở hộp thư Mailpit tại http://localhost:8025 rồi hoàn tất hồ sơ.
4. So sánh bằng một tài khoản thử nghiệm thứ hai để kiểm tra khám phá, bộ lọc, phân trang và kết nối hai chiều.

Mailpit chỉ nhận và giữ thư thử nghiệm trên máy. Nếu adapter hoặc bí mật chưa được cấu hình, API báo lỗi gửi và giao diện không chuyển sang bước nhập mã.

Các domain đã kiểm chứng được quản lý trong `backend/app/schools.py`. `BKX_STUDENT_DOMAINS` có thể giới hạn tập domain đang bật. Trường được lưu từ email đã xác minh. Ngày sinh do người dùng nhập và được kiểm tra riêng ở backend. Thông tin tự điền chỉ gồm trường.

- [HUST](https://www.hust.edu.vn/vi/news/tro-giup-sinh-vien/huong-dan-dang-ky-tao-hom-thu-va-doi-mat-khau-email-sinh-vien-online-331744.html)
- [HUCE](https://www.huce.edu.vn/thong-bao-ve-viec-thay-doi-ten-mien-tai-khoan-email-sinh-vien)
- [NEU](https://fit.neu.edu.vn/post/tap-huan-ky-nang-su-dung-he-thong-cntt-cua-dai-hoc-kinh-te-quoc-dan-cho-tan-sinh-vien-k67)

## Khám phá và bản đồ

Chỉ nút **Áp dụng** thay kết quả trong hộp bộ lọc. Lựa chọn được lưu trong trình duyệt. Mọi nhóm đã chọn phải khớp, và trong mỗi nhóm chỉ cần khớp một giá trị. Với sở thích, khớp ít nhất một mục đã chọn. Hồ sơ thiếu giá trị ở nhóm đang lọc không xuất hiện. Bản đồ thay tiêu chí trường, đồng thời giữ các tiêu chí khác. Khoảng cách được tính theo đường chim bay từ trường xuất phát đã chọn đến trường trên hồ sơ. Giao diện và API không thu vị trí cá nhân.

Màn hồ sơ tham khảo cách Meta tổ chức sở thích chung và tùy chọn khám phá. Bản đồ mô phỏng dùng tọa độ công khai của ba trường, thể hiện vị trí tương đối. [Meta](https://about.fb.com/news/2019/09/facebook-dating/) · [Vietmap HUST](https://tools.vietmap.vn/live/ban-do-3d/ha-noi/dai-hoc-bach-khoa-ha-noi) · [Vietmap HUCE](https://tools.vietmap.vn/live/ban-do-3d/ha-noi/truong-dai-hoc-xay-dung-ha-noi-huce) · [Vietmap NEU](https://tools.vietmap.vn/live/ban-do-3d/ha-noi/dai-hoc-kinh-te-quoc-dan)

## Cấu hình khi triển khai

Phục vụ bản build frontend qua HTTPS, chuyển tiếp `/api/*` cùng origin tới FastAPI và bỏ tiền tố `/api`. Đặt `BKX_ENV=production`, `BKX_DEMO_MODE=false`, `BKX_MAIL_MODE=smtp`, `BKX_OTP_SECRET` và các biến `BKX_SMTP_HOST`, `BKX_SMTP_PORT`, `BKX_SMTP_FROM`, `BKX_SMTP_USER`, `BKX_SMTP_PASSWORD` theo nhà cung cấp SMTP có STARTTLS. Dùng cùng `BKX_PROXY_SECRET` ở backend và reverse proxy nếu chuyển IP thực bằng hai header nội bộ `X-BKX-Proxy` và `X-BKX-Client-IP`. Proxy phải ghi đè hai header này. Giữ backend sau reverse proxy đáng tin cậy và không đưa secret vào bản build frontend.

Ảnh hồ sơ phiên bản này được kiểm tra, nén lại, loại bỏ siêu dữ liệu và lưu trong PostgreSQL. Chuyển sang object storage khi bổ sung hạ tầng ảnh. Tin nhắn hiện có trong demo; chat cho tài khoản thật thuộc giai đoạn realtime.

## Kiểm tra

```powershell
docker compose config --quiet
docker compose exec backend alembic current
docker compose exec backend alembic check
cd frontend
npm.cmd ci
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run build
```


Trên một stack kiểm thử riêng đã bật Mailpit, chạy `docker compose exec backend python -m unittest discover -s tests -p student_flows.py -v` để kiểm tra OTP và API hồ sơ bằng PostgreSQL thật.
