# PACKGUARD – MVP TECHNOLOGY ARCHITECTURE

---

## I. ĐỊNH HƯỚNG PHÁT TRIỂN

PackGuard được xây dựng dưới dạng **Progressive Web App (PWA)**, sử dụng chung một hệ thống cho nhân viên đóng hàng và chủ shop.

**Nhân viên:**

- Sử dụng iPhone hoặc điện thoại Android.
- Mở ứng dụng qua trình duyệt.
- Sử dụng camera để quét mã vận đơn và ghi hình.
- Tự động chuyển phiên quay khi phát hiện mã vận đơn mới.
- Video tự động được lưu và đồng bộ lên cloud.

**Chủ shop:**

- Sử dụng trình duyệt trên laptop, PC hoặc điện thoại.
- Quản lý nhân viên.
- Tìm kiếm, xem và tải video đóng hàng.
- Theo dõi trạng thái lưu trữ video.

**Thiết bị phát triển và demo ưu tiên:** iPhone + Safari

---

## II. CÔNG NGHỆ SỬ DỤNG

| Thành phần         | Công nghệ           | Mục đích                                    |
| ------------------ | ------------------- | ------------------------------------------- |
| Ngôn ngữ           | TypeScript          | Phát triển ứng dụng                         |
| Frontend           | React               | Xây dựng giao diện                          |
| Build Tool         | Vite                | Phát triển và đóng gói ứng dụng             |
| Mobile App         | PWA                 | Sử dụng trên iPhone/Android qua trình duyệt |
| Styling            | Tailwind CSS        | Thiết kế giao diện                          |
| UI Components      | shadcn/ui           | Xây dựng các thành phần giao diện           |
| Routing            | React Router        | Điều hướng trang                            |
| Camera             | MediaDevices API    | Truy cập camera điện thoại                  |
| Barcode Scanner    | ZXing Browser       | Nhận diện mã vận đơn                        |
| Video Recording    | MediaRecorder API   | Ghi video theo từng đơn                     |
| Sound Notification | Web Audio API       | Phát âm thanh thông báo                     |
| Local Database     | IndexedDB + Dexie   | Lưu video tạm trên thiết bị                 |
| Video Upload       | tus-js-client       | Đồng bộ video, hỗ trợ thử lại               |
| Authentication     | Supabase Auth       | Đăng nhập, quản lý tài khoản                |
| Database           | Supabase PostgreSQL | Lưu thông tin shop, đơn và phiên quay       |
| Video Storage      | Supabase Storage    | Lưu video trên cloud                        |
| Hosting            | Cloudflare Pages    | Triển khai web app với HTTPS                |
| Version Control    | Git + GitHub        | Quản lý mã nguồn                            |

**Backend:** Sử dụng các dịch vụ của Supabase, chưa xây dựng backend Node.js riêng.

---

## III. KIẾN TRÚC HỆ THỐNG

### 1. Frontend

**React + TypeScript + Vite**

Một codebase phục vụ hai giao diện:

- Employee App: giao diện nhân viên đóng hàng, tối ưu cho điện thoại.
- Shop Dashboard: giao diện quản lý của chủ shop, tối ưu cho điện thoại và máy tính.

### 2. Camera và nhận diện mã vận đơn

**MediaDevices API + ZXing Browser**

- Sử dụng camera sau điện thoại.
- Camera mở liên tục trong ca đóng hàng khi ứng dụng đang hoạt động.
- Toàn bộ khung hình phục vụ ghi video.
- Chỉ phân tích mã vạch trong vùng quét được cấu hình.
- Nhận diện mã hiện tại, mã mới, mã trùng và mã không hợp lệ.

**Xác thực mã vận đơn cho MVP/demo:**

- Danh sách mã vận đơn được chủ shop/người quản lý nhập sẵn vào hệ thống trước buổi demo và liên kết với shop trong bảng `shipments`.
- Mã mới chỉ được phép kích hoạt phiên quay khi thuộc danh sách hợp lệ của shop và chưa được xử lý, trừ luồng quay lại có chủ đích.
- Không xác định mã vận đơn chỉ bằng việc mã có độ dài hoặc định dạng trông hợp lệ; tránh nhầm barcode sản phẩm hoặc mã đơn hàng với mã vận đơn.
- Bộ quét chỉ đọc phần hình ảnh nằm trong vùng quét được cấu hình. Mã mới phải được nhận diện ổn định trước khi kích hoạt chuyển phiên; mã đang quay được bỏ qua.
- Chưa yêu cầu tích hợp API sàn cho giai đoạn MVP. Có thể bổ sung nhập CSV hoặc tích hợp sàn về sau.

### 3. Hệ thống ghi và chuyển phiên video

**MediaRecorder API + RecordingSessionManager**

RecordingSessionManager là module nghiệp vụ do dự án tự xây dựng.

Chức năng:

- Quét mã A → Tự bắt đầu quay video A.
- Quét lại A → Bỏ qua.
- Quét B hợp lệ → Tự kết thúc video A và bắt đầu video B.
- Quét C hợp lệ → Tự kết thúc video B và bắt đầu video C.
- Có nút kết thúc thủ công cho đơn cuối hoặc trường hợp đặc biệt.
- Kiểm soát chuyển phiên để tránh xung đột và mất dữ liệu.

Mỗi phiên ghi hình tạo một video gốc riêng.

**Quy tắc chuyển phiên an toàn:**

1. Khi phát hiện mã B hợp lệ và khác mã đang quay A, `RecordingSessionManager` khóa việc nhận thêm sự kiện chuyển phiên để tránh xử lý trùng hoặc chồng lệnh.
2. Yêu cầu bộ ghi A kết thúc. Chờ nhận đủ dữ liệu video cuối cùng và sự kiện kết thúc của `MediaRecorder` trước khi coi file A đã hoàn thiện.
3. Lưu file A và thông tin phiên quay vào bộ nhớ cục bộ; chỉ cập nhật trạng thái **đã lưu cục bộ** sau khi thao tác lưu thành công.
4. Sử dụng luồng camera đang mở để khởi tạo và bắt đầu bộ ghi B sớm nhất có thể sau khi hoàn tất các bước cần thiết. Không chờ tải video A lên cloud.
5. Chỉ khi bộ ghi B đã thực sự bắt đầu, mới phát hai tiếng BÍP, hiển thị B là phiên đang quay và mở khóa nhận sự kiện quét tiếp theo.
6. Đưa A vào hàng đợi đồng bộ; upload A diễn ra độc lập với việc ghi B và có thể thử lại khi kết nối gián đoạn.
7. Nếu kết thúc/lưu A hoặc bắt đầu B thất bại, phát cảnh báo, giữ dữ liệu có thể khôi phục, không cập nhật trạng thái thành công giả và cho phép nhân viên xử lý sự cố.

**Giới hạn cần kiểm thử:** Quá trình dừng bộ ghi A rồi bắt đầu bộ ghi B có thể tạo khoảng trống ngắn giữa hai video. Không cam kết chuyển phiên không mất khung hình trên iPhone Safari khi chưa đo kiểm bằng PoC trên thiết bị thực tế.

### 4. Âm thanh thông báo

**Web Audio API**

Sử dụng ba loại tín hiệu:

- Một tiếng BÍP: Bắt đầu quay thành công.
- Hai tiếng BÍP: Chuyển sang đơn mới thành công.
- Âm thanh cảnh báo: Quét trùng đơn đã hoàn thành, lỗi camera hoặc chuyển phiên thất bại.

### 5. Lưu trữ và đồng bộ video

**IndexedDB + Dexie + Supabase Storage**

Quy trình:

1. Kết thúc phiên ghi hình.
2. Hoàn thiện video gốc.
3. Lưu cục bộ trên điện thoại.
4. Đưa vào hàng đợi đồng bộ.
5. Tải video lên Supabase Storage.
6. Xác nhận và cập nhật trạng thái lưu trữ.

Video cũ được đồng bộ trong lúc nhân viên tiếp tục đóng đơn mới, khi thiết bị và kết nối cho phép.

**tus-js-client** được sử dụng để hỗ trợ upload có thể tiếp tục sau khi gián đoạn.

**Quy tắc bảo toàn dữ liệu và hiển thị trạng thái:**

- Phân biệt rõ **đang ghi**, **đang lưu cục bộ**, **chờ đồng bộ**, **đang đồng bộ**, **đã đồng bộ** và **lỗi**.
- Chỉ đánh dấu **đã lưu cục bộ** sau khi dữ liệu video được ghi thành công vào bộ nhớ thiết bị; chỉ đánh dấu **đã đồng bộ** sau khi cloud xác nhận upload thành công.
- Khi upload lỗi hoặc mất mạng, giữ file cục bộ và cho phép tự thử lại khi ứng dụng đang hoạt động; không tự xóa bản cục bộ trước khi xác minh đồng bộ thành công.
- Nếu bộ nhớ cục bộ đầy, bị trình duyệt dọn dữ liệu hoặc thao tác ghi thất bại, phải cảnh báo rõ. IndexedDB không bảo đảm lưu trữ vĩnh viễn, đặc biệt trên thiết bị di động.
- Không giả định PWA có thể tiếp tục ghi hình hoặc upload ổn định khi khóa iPhone, chuyển Safari xuống nền hoặc đóng ứng dụng. Kiểm tra trạng thái khi nhân viên mở lại ứng dụng và cho phép tiếp tục đồng bộ các file còn lưu cục bộ.
- Dashboard trên thiết bị khác chỉ có thể phát video đã lưu thành công trên cloud; video còn nằm riêng trên điện thoại nhân viên phải được phân biệt với video có thể xem trực tuyến.

### 6. Database và xác thực

**Supabase Auth + PostgreSQL**

Các bảng dữ liệu chính:

- `shops` – Thông tin shop.
- `profiles` – Tài khoản chủ shop và nhân viên.
- `shipments` – Mã vận đơn và trạng thái xử lý.
- `packing_sessions` – Thông tin từng phiên ghi hình.
- `videos` – File video và trạng thái đồng bộ.

Sử dụng Row Level Security (RLS) để kiểm soát quyền truy cập dữ liệu theo shop.

Video được lưu trong bucket riêng tư, chỉ người dùng được cấp quyền mới có thể truy cập.

### 7. Hosting

**Cloudflare Pages**

- Triển khai ứng dụng web.
- Cung cấp đường dẫn HTTPS.
- Hỗ trợ sử dụng trực tiếp trên Safari của iPhone.
- Có thể cài PWA lên màn hình chính khi đáp ứng điều kiện tương ứng.

---

## IV. THÔNG TIN HIỂN THỊ TRÊN VIDEO

PackGuard hiển thị bốn thông tin như ví dụ:

1. **Mã vận đơn:** `3174220207`
2. **Ngày, giờ ghi hình:** `28/10/2026 20:14:36`
3. **Mã nhân viên:** `NV01`
4. **Thời lượng video:** `00:01:25`

Thông tin được lấy từ dữ liệu phiên quay và hiển thị trên giao diện xem video.

**Video gốc được lưu không chèn chữ trực tiếp**, bảo đảm giữ nguyên dữ liệu ghi hình ban đầu.

---

## V. THIẾT BỊ DEMO

- 01 iPhone có Safari.
- 01 giá đỡ điện thoại.
- 01 laptop hoặc PC.
- 01 bàn đóng hàng.
- Các sản phẩm và hộp đóng gói mẫu.
- Các nhãn vận chuyển mẫu có mã vạch hợp lệ.
- Kết nối internet.

Không bắt buộc có máy quét mã vạch chuyên dụng.

---

## VI. TÍNH NĂNG MVP ƯU TIÊN

### Giai đoạn 1 – Chức năng lõi

1. Mở camera trên iPhone.
2. Thiết lập vùng quét mã.
3. Quét mã A để tự động bắt đầu quay.
4. Vừa ghi video vừa tiếp tục nhận diện mã.
5. Bỏ qua mã A nếu xuất hiện lại.
6. Quét mã B để tự động chuyển phiên.
7. Tạo video riêng cho từng mã vận đơn.
8. Phát âm thanh thông báo.
9. Kết thúc thủ công khi cần.

### Giai đoạn 2 – Lưu trữ và quản lý

1. Đăng nhập chủ shop và nhân viên.
2. Lưu video cục bộ.
3. Tự động đồng bộ lên cloud.
4. Quản lý lỗi upload.
5. Chủ shop tra cứu theo mã vận đơn.
6. Xem và tải video.
7. Hiển thị bốn thông tin đã quy định.
8. Phân quyền và bảo vệ dữ liệu.

### Giai đoạn 3 – Tính năng nâng cao (Phát triển sau khi chức năng chính hoàn thành)

1. AI hỗ trợ kiểm tra số lượng sản phẩm.
2. AI cảnh báo dấu hiệu đóng thiếu/sai hàng.
3. Quét SKU sản phẩm để đối chiếu đơn.
4. Thống kê hiệu suất đóng hàng theo nhân viên.

---

## VII. GIỚI HẠN VÀ YÊU CẦU KIỂM THỬ

Do thiết bị demo ưu tiên là iPhone, dự án phải kiểm tra:

- Camera hoạt động trên Safari qua HTTPS.
- ZXing có thể nhận diện mã vạch trong lúc MediaRecorder đang ghi.
- Quét mã mới có thể tự động chuyển sang phiên ghi hình tiếp theo.
- Video cũ được hoàn thiện chính xác, không bị ghi đè.
- Khi upload gặp lỗi mạng, video đã lưu cục bộ được giữ lại và có thể thử đồng bộ lại; phải phát hiện và cảnh báo nếu việc lưu cục bộ thất bại.
- Âm thanh được phát sau thao tác khởi tạo ca của nhân viên.
- Bộ nhớ điện thoại đủ để lưu các video đang chờ đồng bộ.
- Xử lý đúng khi màn hình khóa, ứng dụng chuyển nền hoặc camera bị gián đoạn.

Khả năng chuyển phiên ổn định trên Safari phải được kiểm chứng bằng Proof of Concept trước khi coi đây là kiến trúc đạt yêu cầu triển khai thực tế.

---

## VIII. CÔNG NGHỆ CHƯA SỬ DỤNG TRONG MVP

- Flutter.
- React Native.
- Swift / ứng dụng iOS native.
- Backend Express hoặc NestJS riêng.
- FFmpeg để cắt video phía máy chủ.
- AI tự huấn luyện.
- Tích hợp trực tiếp API Shopee/TikTok Shop.

---

## IX. TIÊU CHÍ HOÀN THÀNH MVP

MVP được coi là đạt yêu cầu khi có thể thực hiện thành công kịch bản:

**Nhân viên mở PackGuard trên iPhone → Quét A → Tự quay A → Quét lại A không gây gián đoạn → Quét B → Tự lưu A và quay B → Quét C → Tự lưu B và quay C → Kết thúc phiên C → Các video đồng bộ thành công → Chủ shop tìm kiếm và xem được video A, B, C trên laptop.**

Đây là tiêu chí nghiệm thu quan trọng nhất trước khi bổ sung các tính năng AI nâng cao.

---

**KẾT LUẬN ĐỀ XUẤT**

Bộ công nghệ chính:

**React + Vite + TypeScript + PWA + ZXing + MediaRecorder + Web Audio API + Dexie + Supabase + Cloudflare Pages.**

Ưu tiên hoàn thành và kiểm thử hệ thống tự động quét mã, chuyển phiên ghi hình và lưu video trên iPhone trước khi phát triển các chức năng khác.
