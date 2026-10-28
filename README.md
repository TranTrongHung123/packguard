# PackGuard — Camera PoC

Màn hình camera dành cho nhân viên đóng hàng, xây dựng bằng React + TypeScript + Vite, Tailwind CSS và Button theo mẫu shadcn/ui.

## Chạy ứng dụng

Yêu cầu Node.js 24 (xem `.node-version`).

```powershell
npm ci
npm run dev
```

Mở URL localhost do Vite in ra. Camera yêu cầu secure context; để thử từ iPhone, triển khai bản build lên HTTPS thay vì mở địa chỉ HTTP mạng LAN.

```powershell
npm test
npm run lint
npm run build
npm run preview
```

## Đã triển khai

- Người dùng bấm **BẮT ĐẦU CAMERA** để yêu cầu camera sau thật, không yêu cầu microphone.
- Xem toàn bộ ảnh camera, vùng quét kéo được và đổi kích thước ở bốn góc, giới hạn trong ảnh kể cả khi đổi tỷ lệ màn hình.
- Bốn trạng thái: chưa mở, đang khởi tạo, sẵn sàng quét, lỗi camera.
- **DỪNG CAMERA** giải phóng các track; hỗ trợ mở lại, từ chối quyền, thiếu camera, lỗi phát video và gián đoạn.
- Xử lý yêu cầu cấp quyền trả về muộn, ngăn mở trùng và thu hồi camera khi trang chuyển nền/rời trang.
- Bản build tĩnh `dist/` và cấu hình headers cho Cloudflare Pages.

**Phạm vi chỉ camera và giao diện vùng quét.** Chưa tích hợp quét mã, MediaRecorder, Supabase, đăng nhập, upload hoặc AI; chưa triển khai service worker/cài đặt PWA. Không có camera giả hoặc ảnh/video thay thế trong ứng dụng.

## Cấu trúc

```text
src/App.tsx                         Màn hình nhân viên
src/components/ui/button.tsx       Button theo mẫu shadcn/ui
src/features/camera/
  camera-controller.ts             Vòng đời stream, lỗi, chống xung đột
  use-camera.ts                    Kết nối React và vòng đời trang
  scan-region.ts                   Hình học vùng quét và phần ảnh contain
  scan-overlay.tsx                 Kéo, đổi kích thước, bàn phím
tests/                             Kiểm thử logic bằng Node test runner
public/_headers                    Headers của Cloudflare Pages
```

## Triển khai và nghiệm thu

Xem [hướng dẫn Cloudflare Pages và checklist iPhone Safari](docs/camera-poc-testing.md). Có thể tải `dist/` bằng Direct Upload hoặc cấu hình Git integration với build command `npm run build`, output `dist` theo [hướng dẫn React của Cloudflare](https://developers.cloudflare.com/pages/framework-guides/deploy-a-react-site/).

**Chưa kiểm chứng camera trên iPhone thật.** Đã chạy 23 kiểm thử logic, lint và build; chưa có trình duyệt kết nối để thử giao diện trực tiếp trong phiên làm việc. Unit test dùng đối tượng thay thế API trong thư mục `tests/`, không tạo ảnh và không thay thế camera của ứng dụng.

Giao diện đặt mục tiêu Safari 16.4 trở lên theo [yêu cầu Tailwind CSS 4](https://tailwindcss.com/docs/compatibility). Cần ghi lại model iPhone, phiên bản iOS và kết quả thực tế trước khi nghiệm thu.

Nguồn yêu cầu chính thức: [AGENTS.md](AGENTS.md), [nghiệp vụ MVP](docs/mvp-business-requirements.md), [kiến trúc MVP](docs/mvp-technology-architecture.md).
