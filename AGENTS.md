# PACKGUARD – HƯỚNG DẪN DÀNH CHO CODEX

## 1. Giới thiệu dự án

PackGuard là ứng dụng hỗ trợ các shop thương mại điện tử tự động ghi hình, lưu trữ và tra cứu video quá trình đóng gói đơn hàng theo mã vận đơn.

Ứng dụng được xây dựng dưới dạng Progressive Web App (PWA), phục vụ hai nhóm người dùng:

- **Nhân viên đóng hàng:** Sử dụng điện thoại để quét mã vận đơn, ghi hình và tự động chuyển phiên quay.
- **Chủ shop:** Sử dụng điện thoại hoặc máy tính để quản lý nhân viên, tìm kiếm, xem và tải video đóng hàng.

Thiết bị ưu tiên phát triển và kiểm thử MVP là **iPhone sử dụng Safari**.

## 2. Tài liệu dự án

Trước khi phân tích, thiết kế hoặc triển khai chức năng, Codex phải đọc hai tài liệu:

- `docs/mvp-business-requirements.md` – Yêu cầu nghiệp vụ và quy trình hoạt động của PackGuard.
- `docs/mvp-technology-architecture.md` – Kiến trúc và công nghệ được lựa chọn cho MVP.

Hai tài liệu trên là nguồn tham chiếu chính thức của dự án.

**Quy tắc:**

- Khi phát hiện yêu cầu hoặc giải pháp kỹ thuật cần thay đổi cho phù hợp với thực tế, Codex phải giải thích lý do và đề xuất phương án. Chỉ sau khi người dùng đồng ý mới được cập nhật tài liệu liên quan và triển khai.
- Không triển khai chức năng trái với yêu cầu nghiệp vụ đã thống nhất.
- Nếu phát hiện yêu cầu thiếu rõ ràng, mâu thuẫn hoặc không khả thi, phải giải thích trước khi đưa ra phương án thay thế.
- Không tự ý thêm chức năng ngoài phạm vi MVP.

## 3. Công nghệ sử dụng

Tuân thủ bộ công nghệ đã thống nhất:

- **Ngôn ngữ:** TypeScript.
- **Frontend:** React + Vite.
- **Giao diện:** Tailwind CSS + shadcn/ui.
- **Điều hướng:** React Router.
- **Ứng dụng điện thoại:** PWA.
- **Camera:** MediaDevices API.
- **Quét mã vận đơn:** ZXing Browser.
- **Ghi video:** MediaRecorder API.
- **Âm thanh:** Web Audio API.
- **Lưu trữ cục bộ:** IndexedDB + Dexie.
- **Đồng bộ video:** tus-js-client.
- **Xác thực:** Supabase Auth.
- **Cơ sở dữ liệu:** Supabase PostgreSQL.
- **Lưu trữ video trực tuyến:** Supabase Storage.
- **Triển khai:** Cloudflare Pages.
- **Quản lý mã nguồn:** Git + GitHub.

Không tự ý bổ sung framework, thư viện lớn hoặc dịch vụ bên ngoài khi chưa có lý do kỹ thuật rõ ràng.

## 4. Quy tắc nghiệp vụ cốt lõi

### 4.1. Khởi tạo camera

- Nhân viên mở camera một lần khi bắt đầu ca đóng hàng.
- Camera sau của điện thoại quan sát toàn bộ khu vực đóng gói.
- Hệ thống chỉ nhận diện mã vạch trong vùng quét được cấu hình.
- Trước khi nhận được mã vận đơn hợp lệ đầu tiên, hệ thống ở trạng thái sẵn sàng và chưa ghi video.

### 4.2. Bắt đầu ghi hình

- Khi nhận diện mã vận đơn A hợp lệ, hệ thống tự động bắt đầu quay video A.
- Chỉ phát một tiếng BÍP khi việc bắt đầu ghi hình thành công.
- Nhân viên không cần bấm nút quay thủ công.

### 4.3. Xử lý mã trùng

- Nếu đang quay A và tiếp tục nhận diện mã A, hệ thống phải bỏ qua.
- Không dừng video.
- Không tạo phiên quay mới.
- Không phát âm thanh.
- Mã đã hoàn thành trước đó không được tự động tạo phiên quay mới.

### 4.4. Tự động chuyển phiên

Khi đang quay A và nhận diện mã vận đơn B mới, hợp lệ:

1. Khóa tạm thời các sự kiện chuyển phiên khác.
2. Kết thúc phiên ghi hình A.
3. Thu nhận đầy đủ dữ liệu video A và hoàn thiện file.
4. Khởi tạo và bắt đầu ghi hình B sớm nhất có thể.
5. Phát hai tiếng BÍP khi phiên B thực sự bắt đầu thành công.
6. Lưu video A an toàn và đưa vào hàng đợi đồng bộ.

Việc upload video A lên cloud không được làm gián đoạn hoặc trì hoãn không cần thiết quá trình ghi hình B.

Nếu chuyển phiên thất bại, phải thông báo lỗi và bảo toàn dữ liệu có thể khôi phục. Không được thông báo chuyển phiên thành công khi thực tế chưa bắt đầu ghi hình.

### 4.5. Kết thúc phiên cuối

- Nhân viên được sử dụng nút **KẾT THÚC & LƯU** để hoàn thành đơn cuối cùng.
- Không yêu cầu nhân viên phải bấm nút kết thúc sau từng đơn thông thường.
- Có cơ chế xử lý riêng khi cần dừng do sự cố.

## 5. Quản lý video

- Mỗi phiên ghi hình tạo một video gốc riêng.
- Một mã vận đơn có thể có nhiều phiên quay nếu cần ghi hình lại.
- Không tự động ghi đè hoặc xóa các video cũ.
- Video gốc phải được giữ nguyên, không chèn trực tiếp thông tin lên file.

Giao diện xem video hiển thị đúng bốn thông tin chính:

1. Mã vận đơn.
2. Ngày, giờ ghi hình.
3. Mã nhân viên.
4. Thời lượng video.

Có thể hiển thị biểu tượng REC để thể hiện trạng thái đang quay.

Không tự ý bổ sung các trường thông tin khác lên giao diện video.

## 6. Lưu trữ và đồng bộ

- Video được hoàn thiện và lưu cục bộ trước khi đưa vào hàng đợi đồng bộ.
- Khi mạng bị gián đoạn, hệ thống giữ video cục bộ nếu vẫn có thể lưu an toàn.
- Hỗ trợ thử đồng bộ lại khi kết nối được khôi phục.
- Chỉ đánh dấu **ĐÃ ĐỒNG BỘ** khi file được xác nhận lưu thành công trên cloud.
- Không tự xóa video cục bộ khi chưa xác nhận đồng bộ.
- Phải phân biệt rõ trạng thái lưu cục bộ và lưu trên cloud.
- Nếu hết bộ nhớ hoặc không lưu được video, phải hiển thị cảnh báo.

Lưu ý rằng trình duyệt iPhone không bảo đảm lưu trữ cục bộ vĩnh viễn hoặc tiếp tục quay, upload trong nền.

Không được đưa ra giả định trái với các giới hạn thực tế của Safari.

## 7. Quy tắc lập trình

- Sử dụng TypeScript và định nghĩa kiểu dữ liệu rõ ràng.
- Ưu tiên code đơn giản, dễ đọc, dễ bảo trì.
- Chia chức năng thành các module độc lập.
- Tránh viết toàn bộ logic trong một component lớn.
- Hạn chế trùng lặp code.
- Không tự ý thay đổi kiến trúc đã thống nhất.
- Không sử dụng dữ liệu giả làm dữ liệu thực mà không đánh dấu.
- Không lưu mật khẩu, secret key hoặc thông tin nhạy cảm trực tiếp trong source code.
- Không đưa dữ liệu khách hàng thật vào code mẫu, tài liệu hoặc bản demo.
- Khi xử lý bất đồng bộ, phải kiểm soát lỗi, trạng thái và các tình huống chạy đồng thời.

## 8. Kiểm thử

Ưu tiên kiểm thử trên iPhone Safari.

Các chức năng quan trọng phải được kiểm tra:

- Mở camera sau thành công.
- Vừa ghi video vừa nhận diện mã vận đơn.
- Quét lại mã hiện tại không gây gián đoạn.
- Quét mã mới tự động chuyển phiên.
- Các file video được tạo chính xác.
- Không ghi đè video cũ.
- Phát âm thanh đúng trạng thái.
- Xử lý khi mạng mất kết nối.
- Hiển thị đúng trạng thái lưu và đồng bộ.

Đối với những hành vi phụ thuộc thiết bị thật, Codex phải nêu rõ rằng cần kiểm thử trên iPhone, không được khẳng định đã hoạt động nếu mới chỉ kiểm tra trên máy tính.

## 9. Thứ tự ưu tiên phát triển

### Giai đoạn 1 – Proof of Concept

Ưu tiên chứng minh chức năng cốt lõi:

- Mở camera trên iPhone.
- Thiết lập vùng quét mã.
- Nhận diện mã vận đơn.
- Bắt đầu quay tự động.
- Bỏ qua mã trùng.
- Tự động chuyển video A → B → C.
- Lưu các video riêng biệt.

### Giai đoạn 2 – Hoàn thiện MVP

- Đăng nhập và phân quyền.
- Lưu video cục bộ.
- Đồng bộ video lên cloud.
- Dashboard chủ shop.
- Tra cứu, xem và tải video.
- Xử lý lỗi và trạng thái hệ thống.

### Giai đoạn 3 – Tính năng nâng cao

Chỉ triển khai khi được yêu cầu:

- AI kiểm tra sản phẩm.
- AI cảnh báo đóng sai hoặc thiếu hàng.
- Quét mã SKU.
- Thống kê hiệu suất nhân viên.
- Tích hợp sàn thương mại điện tử.

**Nguyên tắc quan trọng nhất: Ưu tiên làm đúng và ổn định quy trình tự động ghi hình, chuyển phiên và lưu video trước khi phát triển các chức năng nâng cao.**
