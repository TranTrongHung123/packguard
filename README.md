# PackGuard – MVP

React + TypeScript + Vite, Tailwind CSS/shadcn UI, React Router, ZXing, MediaRecorder, Dexie, tus-js-client và Supabase. Luồng quét/quay PoC được giữ; MVP bổ sung xác thực, phân quyền theo shop, đồng bộ video và dashboard.

## Chạy

Node.js 24. Sao chép `.env.example` thành `.env.local` nếu chưa có, điền URL và **Publishable Key**. Không đặt secret/service-role key trong frontend.

```powershell
npm ci
npm run dev
npm test
npm run lint
npm run build
```

- `/camera`: tải danh sách mã của shop, mở camera sau, quét A → B → C, kết thúc và lưu phiên cuối. Mã hiện tại/đã hoàn thành không tự tạo phiên mới. Có nhập tay, dừng sự cố và thao tác quay lại có chủ đích.
- Giao diện nhân viên chia thành **Đóng hàng / Mã vận đơn / Video / Tài khoản**. `/shipments` cho nhân viên chỉ xem danh sách shop đã chuẩn bị; `/videos` xem và tải video của tài khoản trên thiết bị này, 12 video/trang. Hàng đợi đồng bộ tiếp tục chạy khi đổi mục.
- Màn hình đóng hàng giữ camera, trạng thái quét, phiên hiện tại và thao tác kết thúc/sự cố. Nhập tay/quay lại, âm thanh/vùng quét và hướng dẫn nằm trong các mục thu gọn. Video chưa lưu được luôn hiện tại màn hình quay để tải cứu dữ liệu; phải dừng camera và xử lý video khôi phục trước khi dùng điều hướng sang mục khác.
- `/dashboard`: chủ shop tìm theo mã vận đơn, xem tất cả phiên qua phân trang, phát/tải bản gốc bằng signed URL.
- Màn hình đăng nhập có **Tạo shop**; tài khoản mới dùng tên đăng nhập, không cần SMTP. Tài khoản email cũ vẫn đăng nhập được.
- `/shop`: chủ shop nhập mã vận đơn, cấp tài khoản với mật khẩu tạm, cấp lại mật khẩu và khóa/mở nhân viên. Nhân viên bắt buộc đổi mật khẩu tạm trước khi truy cập dữ liệu.
- `/account`: đổi mật khẩu của chính mình, xác nhận bằng mật khẩu hiện tại.

## Backend và demo

Migrations đã được áp dụng lên project `rsfukuaixhkceeiveuac`. Bucket `packing-videos` riêng tư; RLS cùng GRANT bảo vệ dữ liệu. Không có tài khoản hoặc mật khẩu demo mặc định.

Đọc [quy trình tài khoản và vận hành](docs/supabase-mvp-operations.md) để sử dụng giao diện mới hoặc tạo demo bằng script. Edge Function `account-management` đã triển khai lên Supabase; secret chỉ nằm ở backend. Nhãn mẫu tại `/demo-barcodes.html` chỉ dùng khi các mã tương ứng đã được nhập cho shop.

```powershell
npm run test:rls
npm run test:backend
npm run test:accounts:sql
npm run test:accounts
```

Các lệnh trên truy cập project liên kết. SQL test rollback dữ liệu giả; integration tạo tài khoản/shop/object tạm, kiểm tra TUS resume, luồng mật khẩu và phân quyền thật rồi dọn chúng. Chi tiết và quyền quản trị cần thiết nằm trong hướng dẫn vận hành.

## Lưu trữ và giới hạn

- ZXing/MediaRecorder dùng chung camera; giữ toàn khung và video gốc, không chèn chữ hoặc thu microphone.
- Chốt đủ dữ liệu cuối và transaction Dexie thành công trước khi chuyển phiên; bíp chỉ sau khi recorder bắt đầu. Worker upload độc lập, không chờ cloud để quay đơn tiếp theo.
- Blob cục bộ không tự bị xóa. Retry dùng cùng UUID; synced chỉ sau xác nhận object, kích thước và MIME trên cloud. Hai tab dùng lease để tránh upload đồng thời cùng video.
- Safari có thể dừng khi chuyển nền/khóa máy và không bảo đảm lưu IndexedDB vĩnh viễn. Không đóng trang khi đang quay/lưu hoặc còn dữ liệu khôi phục trong bộ nhớ.
- Video PoC cũ vẫn giữ trong IndexedDB, không tự gán vào tài khoản MVP. Xem hướng dẫn vận hành trước khi nâng cấp origin hoặc dọn dữ liệu.
- PWA cache app shell, không cache API/token/signed URL. Camera iPhone cần HTTPS. Cloudflare Pages dùng build `npm run build`, output `dist`; thay đổi này chưa push/deploy.

## Kiểm thử thiết bị

57 test unit/integration, SQL RLS và backend Auth/Storage/TUS/tài khoản đã được kiểm tra. Backend test dùng bytes giả để xác nhận upload/download, không chứng minh file quay thật phát được trên Safari. Chưa kiểm thử giao diện bằng trình duyệt trong phiên triển khai này vì không có browser kết nối.

Nghiệm thu bản tích hợp trên iPhone theo [checklist MVP](docs/supabase-mvp-acceptance.md), tiếp tục đối chiếu [quy trình PoC](docs/scanner-recording-poc-testing.md). Hai tài liệu chính thức vẫn giữ nguyên: [nghiệp vụ](docs/mvp-business-requirements.md), [kiến trúc](docs/mvp-technology-architecture.md).
