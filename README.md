# PackGuard — PoC camera, barcode và chuyển phiên video

React + TypeScript + Vite, Tailwind CSS + Button theo mẫu shadcn/ui. Camera PoC 01 đã được người dùng xác nhận thử thành công trên iPhone qua Cloudflare Pages. PoC 02–03 mới cần nghiệm thu tiếp trên thiết bị thật.

## Chạy và kiểm tra

Node.js 24 (xem `.node-version`):

```powershell
npm ci
npm test
npm run lint
npm run build
npm run dev
```

Cloudflare Pages giữ build command `npm run build`, output `dist`. Mở URL HTTPS trực tiếp bằng Safari trên iPhone. Bản thay đổi mới chưa được push/deploy trong phiên phát triển này.

## Thử lần lượt hai PoC

1. **PoC 02 · Chỉ quét mã** là chế độ mặc định. Mở camera sau, kéo/đổi vùng quét rồi thử nhãn hợp lệ và không hợp lệ. Scanner ZXing đọc crop từ video đang có, không mở camera thứ hai.
2. Dừng camera rồi chọn **PoC 03 · Quét mã & tự động ghi video**. Bấm bắt đầu camera để mở khóa âm thanh. Quét **A → A → B → B → C**, cuối cùng bấm **KẾT THÚC & LƯU**.
3. Xem/tải từng video dưới khung camera. Mỗi file có UUID riêng, được lưu IndexedDB bằng Dexie, không ghi đè. Mã đã xử lý không tự quay lại, kể cả sau reload nếu dữ liệu local còn nguyên.
4. Mở **Kiểm tra định dạng & khoảng chuyển phiên** để xem MIME hỗ trợ/thực tế và độ trễ API giữa các phiên; đối chiếu file thực tế để nghiệm thu.

Danh sách demo: `SPX001`, `SPX002`, `SPX003`; mã sản phẩm thử `SKU001` không hợp lệ. [Nhãn demo](public/demo-barcodes.html) được xuất sẵn ở `/demo-barcodes.html` khi chạy/deploy. In hoặc mở trên thiết bị khác **trước** khi quay. Bộ quét hỗ trợ Code 128, Code 39 và ITF; mã phải khớp whitelist và được đọc ổn định ít nhất ba lần.

Để chạy lại mà giữ nguyên video cũ, dùng mã mới và tạo nhãn tương ứng, ví dụ:

```powershell
node scripts/demo-labels.mjs SPX101 SPX102 SPX103 SKU001
npm run build
```

Sau đó triển khai bản nhãn mới và áp dụng ba mã mới vào danh sách hợp lệ trước khi mở camera. Không tự xóa dữ liệu hoặc mở lại mã đã hoàn thành.

## Lưu trữ và giới hạn

- Scanner và Recorder dùng chung camera; recorder ghi toàn khung, không ghi overlay/chữ UI.
- Chốt đủ dữ liệu cuối và lưu local A xong mới quay B. Bíp chỉ phát sau khi recorder mới xác nhận bắt đầu. Không có upload.
- Nếu lỗi lưu, Blob được giữ trong bộ nhớ với cảnh báo **CHƯA LƯU**, có thể tải ngay/thử lưu lại. Không đóng trang khi đang quay/lưu hoặc còn file khôi phục chưa lưu.
- Safari có thể ngắt khi chuyển nền/khóa máy; ứng dụng cố gắng chốt dữ liệu và báo lỗi, không hứa tiếp tục trong nền hoặc giữ được dữ liệu khi hệ điều hành kill tab.
- IndexedDB không phải lưu trữ vĩnh viễn. Tải các video cần giữ. PoC dành cho một tab camera, chưa có khóa đồng thời giữa nhiều tab.
- Nhân viên `DEMO-NV01` là dữ liệu demo. Không thu microphone; âm bíp phát bằng Web Audio và không được trộn vào video.
- Chưa có Supabase, database cloud, đăng nhập, dashboard, AI, upload hay service worker/PWA offline.

## Module chính

| Đường dẫn | Vai trò |
| --- | --- |
| `src/features/camera/` | Vòng đời camera và vùng quét |
| `src/features/scanner/` | Crop ảnh, ZXing, xác nhận ổn định và whitelist |
| `src/features/recording/session-manager.ts` | Khóa chuyển phiên, chống trùng, xử lý lỗi và đo khoảng chuyển |
| `src/features/recording/media-recorder.ts` | Định dạng, start/dataavailable/stop, timeout và giữ chunk |
| `src/features/recording/video-store.ts` | Transaction IndexedDB/Dexie, thêm file không ghi đè |
| `src/features/recording/audio-signals.ts` | Bíp và cảnh báo Web Audio |
| `tests/` | Unit/integration tests; decoder thật, mock MediaRecorder và fake-indexeddb |

Kiểm thử tự động không encode video thật và không thay camera ứng dụng bằng camera giả. Chưa có kiểm thử UI/iPhone cho bản PoC 02–03 trong phiên này.

Xem [hướng dẫn nghiệm thu PoC 02–03](docs/scanner-recording-poc-testing.md), [biên bản camera PoC 01](docs/camera-poc-testing.md) và tài liệu chính thức: [nghiệp vụ](docs/mvp-business-requirements.md), [kiến trúc](docs/mvp-technology-architecture.md).
