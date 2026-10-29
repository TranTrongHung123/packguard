# PoC camera — triển khai và kiểm thử

> Cập nhật 29/10/2026: người dùng xác nhận đã đưa mã lên GitHub, kết nối Cloudflare Pages và thử camera thành công trên iPhone. Nội dung dưới đây là biên bản PoC 01 ban đầu. Xem [PoC 02–03](scanner-recording-poc-testing.md) để kiểm thử bộ quét và chuyển phiên video mới; kết quả camera PoC 01 không thay thế nghiệm thu PoC 02–03.

## Phạm vi và trạng thái nghiệm thu

PoC này chỉ mở camera sau thật và cho phép căn vùng quét. Chưa quét mã, ghi video, phát âm thanh, lưu dữ liệu, đăng nhập hay đồng bộ. Hai tài liệu yêu cầu và kiến trúc MVP không bị sửa đổi.

**Chưa kiểm chứng camera trên iPhone Safari thật. Chưa triển khai lên Cloudflare Pages trong phiên làm việc này.** Các kiểm thử tự động dưới đây kiểm tra logic, không chứng minh camera phần cứng hoạt động.

| Kiểm tra trên môi trường phát triển                 | Kết quả                                                                 |
| --------------------------------------------------- | ----------------------------------------------------------------------- |
| `npm test`                                          | 23 kiểm thử logic đạt                                                   |
| `npm run lint`                                      | Đạt                                                                     |
| `npm run build`                                     | Đạt; xuất ứng dụng tĩnh vào `dist/`                                     |
| HTTP máy chủ Vite tại localhost                     | Trả về 200                                                              |
| Giao diện tương tác trên trình duyệt                | Chưa kiểm thử; không có trình duyệt kết nối với công cụ trong phiên này |
| Camera, quyền truy cập và thao tác chạm trên iPhone | Chưa kiểm thử                                                           |
| Cloudflare HTTPS và response headers                | Chờ triển khai và kiểm thử thực tế                                      |

Các test trong `tests/` dùng đối tượng thay thế API chỉ để phát sự kiện và kiểm tra quản lý tài nguyên. Không tạo hình ảnh, không tạo video và không được nhập vào ứng dụng. Ứng dụng luôn gọi `navigator.mediaDevices.getUserMedia`; không có camera giả hoặc hình ảnh thay thế.

## Quyết định triển khai trong phạm vi PoC

- Chỉ yêu cầu video, `audio: false`; dùng `facingMode: { exact: 'environment' }`. Không âm thầm dùng camera trước nếu thiếu camera sau. Máy tính chỉ có webcam phía trước có thể báo lỗi camera sau; đây là hành vi dự kiến.
- Video dùng `muted`, `autoPlay`, `playsInline` và `object-fit: contain`. Giữ nguyên toàn bộ khung hình, không lật gương hay cắt ảnh. Người dùng vẫn cần đặt giá đỡ để bàn đóng gói nằm trọn trong góc nhìn vật lý của camera.
- Chỉ báo **Sẵn sàng quét** khi `play()` thành công, có kích thước ảnh và dữ liệu video, video không bị pause và track không muted. Dòng mô tả trên màn hình ghi rõ chưa nhận diện mã.
- Dừng hoặc rời trang sẽ gỡ listener, dừng mọi track và bỏ `srcObject`. Kết quả cấp quyền đến muộn sau khi dừng cũng được thu hồi. Không gửi thêm yêu cầu camera khi hộp thoại cũ còn chờ phản hồi; trình duyệt không cung cấp cách hủy `getUserMedia` đang chờ người dùng.
- Khi Safari chuyển nền/ẩn trang hoặc có `pagehide`, `track.ended`, `track.mute`, lỗi video hay video đang phát bị pause, PoC dừng luồng và hiển thị lỗi gián đoạn. Người dùng mở lại bằng nút; không tự hứa tiếp tục camera trong nền. Không có âm thanh cảnh báo trong bước này.
- Sau khi được cấp stream, nếu video chưa sẵn sàng trong 15 giây thì báo lỗi và giải phóng tài nguyên. Hộp thoại quyền truy cập có thể chờ lâu hơn và có nút dừng.
- Vùng quét lưu bằng tọa độ tỷ lệ 0–1 của ảnh camera. `ResizeObserver` và sự kiện video `resize` cập nhật phần ảnh thực tế khi xoay màn hình. Vùng quét không nằm trên dải trống do khác tỷ lệ hình; kéo/đổi kích thước luôn bị giới hạn trong ảnh. Không lưu cấu hình qua lần tải lại trang.
- Giao diện dùng Tailwind CSS và Button theo mẫu shadcn/ui. Mục tiêu CSS/build là Safari 16.4 trở lên; cần ghi lại phiên bản iOS thực tế khi thử. Chưa thêm router, service worker hay luồng cài PWA vì bước này chỉ có một màn hình camera và không kiểm thử offline/cài đặt.

## Triển khai HTTPS trên Cloudflare Pages

### Cách nhanh: Direct Upload

1. Dùng Node.js 24, ở thư mục dự án chạy:

   ```powershell
   npm ci
   npm test
   npm run lint
   npm run build
   ```

2. Vào Cloudflare Dashboard → **Workers & Pages**, tạo ứng dụng **Pages** bằng lựa chọn **Direct Upload / Drag and drop**. Chọn tên dự án, ví dụ tên còn trống tương ứng với PackGuard PoC.
3. Tải **nội dung build trong `dist/`** lên. `index.html` phải ở gốc bản triển khai, cùng thư mục `assets/`, `favicon.svg` và file `_headers`. Không tải source hoặc `node_modules` lên.
4. Triển khai và mở URL HTTPS `https://<tên-dự-án>.pages.dev` trực tiếp trong Safari trên iPhone.
5. Kiểm tra response header có `Permissions-Policy: camera=(self), microphone=()`. File `public/_headers` đã được Vite chép vào bản build; máy chủ Vite local không áp dụng file này.

Cloudflare mô tả quy trình tải thư mục/ZIP build sẵn trong [Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/). Nếu muốn dùng Git integration lâu dài, chọn ngay phương án bên dưới khi tạo dự án.

### Cách dùng GitHub

Thư mục được cung cấp trong phiên triển khai PoC chưa có `.git`. Khi đã đưa mã nguồn lên GitHub, kết nối repository với một dự án Cloudflare Pages dùng Git integration:

| Cấu hình               | Giá trị                                 |
| ---------------------- | --------------------------------------- |
| Framework preset       | React (Vite)                            |
| Root directory         | Thư mục chứa `package.json`             |
| Build command          | `npm run build`                         |
| Build output directory | `dist`                                  |
| Node.js                | 24, được chỉ định trong `.node-version` |
| Secret / biến Supabase | Không cần cho PoC này                   |

Tham chiếu cấu hình: [Cloudflare Pages — React](https://developers.cloudflare.com/pages/framework-guides/deploy-a-react-site/).

Không dùng URL `http://192.168...:5173` để nghiệm thu camera trên iPhone; địa chỉ HTTP mạng LAN không phải secure context. `localhost` trên máy phát triển chỉ phục vụ kiểm tra tại máy đó. Hãy dùng URL HTTPS có chứng chỉ hợp lệ của Pages.

## Checklist bắt buộc trên iPhone Safari thật

Trước khi thử: ghi model iPhone, phiên bản iOS/Safari, URL triển khai, ngày giờ, hướng màn hình. Dùng nhãn thử không chứa thông tin khách hàng thật. Đặt điện thoại lên giá đỡ và bảo đảm đủ sáng.

| Mã  | Thao tác                                                                            | Kết quả cần quan sát                                                                                                                                                      |
| --- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C01 | Mở URL HTTPS lần đầu                                                                | “Chưa mở camera”; không tự hỏi quyền, không tự mở camera; nút dừng/vùng quét bị vô hiệu hóa.                                                                              |
| C02 | Bấm **BẮT ĐẦU CAMERA**, cho phép camera                                             | Có “Đang khởi tạo”, sau đó hình ảnh trực tiếp từ camera sau và “Sẵn sàng quét”. Không hỏi quyền microphone. Không bật trình phát toàn màn hình.                           |
| C03 | Di chuyển vật thật ở các góc bàn                                                    | Hình ảnh chuyển động thật, toàn bộ khu vực cần quan sát nằm trong hình. Xác nhận bằng tay đây là camera sau, không chỉ dựa vào trạng thái.                                |
| C04 | Kéo bên trong vùng quét tới cả bốn cạnh                                             | Vùng quét di chuyển và dừng ở mép ảnh, không sang dải trống, không kéo cuộn trang trong khi đang kéo khung.                                                               |
| C05 | Kéo lần lượt cả bốn góc để thu nhỏ/phóng to                                         | Thay đổi kích thước, không đảo ngược/biến mất, không vượt ảnh. Thả tay rồi kéo lại vẫn hoạt động.                                                                         |
| C06 | Bấm **Đặt lại vùng quét**                                                           | Khung về giữa ảnh với kích thước mặc định.                                                                                                                                |
| C07 | Xoay dọc → ngang → dọc; thử xoay trong lúc kéo                                      | Video vẫn hiển thị toàn ảnh, khung nằm trong ảnh; thao tác kéo cũ được hủy khi kích thước đổi; kéo lại được. Nếu Safari ngắt camera, phải báo lỗi và mở lại được.         |
| C08 | Bấm **DỪNG CAMERA**                                                                 | Hình ảnh bị xóa, “Chưa mở camera”, không còn stream hoạt động; kiểm tra chỉ báo camera hệ thống sau khi Safari cập nhật.                                                  |
| C09 | Lặp mở → dừng → mở lại ít nhất 5 lần                                                | Mỗi lần có ảnh trực tiếp mới; không màn hình đen, treo “Đang khởi tạo”, mở trùng hay camera còn chạy sau khi dừng.                                                        |
| C10 | Đặt quyền camera website về hỏi lại; bấm mở rồi từ chối                             | “Lỗi camera”, hướng dẫn cấp quyền lại. Cho phép camera trong cài đặt website rồi thử lại thành công. Tên/vị trí mục cài đặt tùy phiên bản iOS.                            |
| C11 | Chuyển ứng dụng/tab hoặc khóa màn hình khi camera đang mở; quay lại                 | Báo gián đoạn, không tự báo sẵn sàng. Bấm bắt đầu để mở lại; xác nhận ảnh chuyển động mới.                                                                                |
| C12 | Thử khi ứng dụng khác đang sử dụng camera, nếu thiết bị cho phép tái hiện           | Nếu hệ điều hành từ chối/ngắt camera, hiển thị lỗi và giải phóng stream; đóng ứng dụng kia rồi thử lại. Ghi “không tái hiện được” nếu iOS tự chuyển quyền sử dụng camera. |
| C13 | Mở rồi dừng khi đang khởi tạo/còn chờ quyền (nếu hộp thoại cho phép thao tác trang) | Không tự chuyển sang sẵn sàng sau khi đã dừng. Nếu cấp quyền muộn, camera được tắt ngay. Trả lời hộp thoại cũ trước lần mở tiếp theo.                                     |
| C14 | Reload/rời trang khi camera đang mở; quay lại bằng Back                             | Camera không tiếp tục chạy do trang cũ; trở lại trạng thái cần mở lại. Không có hình ảnh cũ bị coi là camera sẵn sàng.                                                    |
| C15 | Đưa barcode vào/ra vùng quét                                                        | Không nhận diện mã, không BÍP, không tạo file video hoặc request upload — đúng phạm vi hiện tại.                                                                          |
| C16 | Mở trên thiết bị không có camera/camera sau (kiểm tra bổ sung trên máy tính)        | Báo không tìm thấy camera/camera sau, không dùng webcam trước hay ảnh giả để báo thành công.                                                                              |

Một số trường hợp quyền và phần cứng không tái hiện được trên mọi thiết bị. Ghi kết quả thực tế; không thay “chưa thử” bằng “đạt” dựa vào unit test.

## Mẫu ghi kết quả

```text
Model iPhone:
iOS / Safari:
URL HTTPS / mã bản build:
Ngày giờ kiểm thử (Asia/Saigon):
Hướng màn hình:
Mã ca kiểm thử:
Kết quả: Đạt / Không đạt / Chưa thử / Không tái hiện được
Hiện tượng, thông báo lỗi:
Các bước tái hiện:
```

Chỉ kết luận PoC camera đạt sau khi thử thành công camera sau thật, mở–dừng–mở lại, kéo/đổi kích thước vùng quét, từ chối quyền và khôi phục sau khi chuyển nền trên iPhone. Chưa có kết luận về quét barcode hoặc ghi/chuyển phiên video từ PoC này.

## Tham chiếu kỹ thuật

- [Media Capture and Streams — W3C](https://www.w3.org/TR/mediacapture-streams/): yêu cầu camera, constraints và vòng đời track.
- [WebKit — video policies for iOS](https://webkit.org/blog/6784/new-video-policies-for-ios/): video muted/playsinline; vẫn cần kiểm chứng hành vi trên iOS dùng để nghiệm thu.
- [Tailwind CSS compatibility](https://tailwindcss.com/docs/compatibility): yêu cầu trình duyệt cho Tailwind 4.
