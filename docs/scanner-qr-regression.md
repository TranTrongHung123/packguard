# Kiểm tra quét liên tiếp — 30/10/2026

## Phản ánh trên iPhone

Người dùng quét được đơn 1, chuyển sang đơn 2 và lưu đơn 1; khi đưa đơn 3 vào không thấy thông báo. Chưa xác định loại nhãn của đơn 3, phiên bản iOS hoặc trạng thái bộ quét tại thời điểm lỗi.

## Kết quả kiểm tra mã nguồn

- Bộ đọc cũ chỉ cấu hình Code 128, Code 39 và ITF. QR không được giải mã; `NotFoundException` được xử lý như một khung hình không thấy mã, nên không hiện lỗi.
- Kiểm thử bổ sung dùng một decoder đọc mã vạch A/B rồi QR C đã thất bại với mã cũ tại QR C. Đây là một trường hợp tái hiện cụ thể, chưa chứng minh là nguyên nhân của phản ánh trên thiết bị.
- Bản sửa giữ bộ đọc mã vạch, thêm bộ đọc QR từ ZXing hiện có khi không đọc được mã vạch. Nội dung QR phải trùng chính xác danh sách vận đơn; không trích mã từ URL hoặc bỏ qua quy tắc mã đã hoàn thành.
- Kiểm thử vòng quét dùng ảnh mã được ZXing giải mã thật, tạm dừng/chạy lại giữa các phiên và chuyển A → B → C → D. Các mã lặp không tạo thêm phiên; kết thúc thu được bốn file riêng với dữ liệu cuối. MediaRecorder và camera trong kiểm thử là test double, không phải camera/encoder Safari.
- `npm test`: 59/59 đạt. `npm run lint` và `npm run build`: đạt. Build có cảnh báo kích thước chunk trên 500 kB.
- Chưa deploy và chưa kiểm thử bản sửa trên iPhone thật.

## Xác nhận trên iPhone Safari sau khi deploy

1. Chuẩn bị bốn mã thử mới có trong danh sách của shop, chưa hoàn thành; nhãn phải chứa đúng chuỗi mã. Không xóa video cũ để thử lại.
2. Mở camera, thử A → A → B → B → C → D; thực hiện cả chuỗi toàn mã vạch, toàn QR và mã vạch A/B → QR C/D. Đặt toàn bộ QR và phần viền trắng trong vùng quét.
3. Mỗi lần chuyển phải hiện đúng mã mới, phát hai bíp sau khi bắt đầu quay và có video cũ đã lưu. Bấm KẾT THÚC & LƯU ở D; xem/tải đủ bốn file, kiểm tra phần cuối.
4. Nếu lại không nhận C, giữ màn hình camera trong tầm nhìn và ghi lại: hình trực tiếp có còn chuyển động, mã/trạng thái ở Bộ quét mã vận đơn, trạng thái ghi hình và kết quả nhập tay chính mã C. Không reload khi đang quay hoặc còn dữ liệu chưa lưu.
5. Nếu nhập tay C chuyển được nhưng quét không được, tiếp tục kiểm tra nhãn/vùng quét/khung hình. Nếu nhập tay cũng không được, kiểm tra mã có trong danh sách, mã đã xử lý và trạng thái lưu/chuyển phiên. Ghi lại mẫu iPhone, phiên bản iOS và loại nhãn; chưa suy ra nguyên nhân chỉ từ việc không có thông báo.

Tham chiếu nghiệp vụ và kiến trúc: [yêu cầu MVP](mvp-business-requirements.md), [kiến trúc MVP](mvp-technology-architecture.md).

## Bổ sung sau khi nhận ảnh nhãn

- Người dùng gửi ảnh mã vạch sọc 280 × 163 px. Chạy trực tiếp ảnh này qua bộ đọc hiện tại trả `NotFoundException`; bổ sung QR không giải quyết trường hợp này.
- Khi thử phân ngưỡng đen/trắng trên bản sao luminance, ZXing đọc được Code 128 và nội dung khớp dòng chữ dưới nhãn. Nhãn nhỏ có biên xám là trường hợp thất bại đã tái hiện; chưa suy ra mọi lỗi chuyển đơn trên iPhone đều có cùng nguyên nhân.
- Bản sửa giữ lần đọc bình thường trước; nếu thất bại, thử thêm đúng một lần với ngưỡng giữa mức sáng tối nhất và sáng nhất của vùng quét. Vẫn kiểm tra checksum bằng ZXing và whitelist bằng ScanPolicy; không thay đổi pixel nguồn hay stream ghi video.
- Kiểm thử hồi quy dùng mã giả `TEST26103001`, thu nhỏ ảnh bằng trung bình diện tích để tạo biên xám; thất bại trước bản sửa và đạt sau bản sửa, kể cả ảnh giảm độ sáng. Ảnh đính kèm của người dùng không được đưa vào repository.
- Kiểm thử vòng quét được mở rộng thành mã vạch A/B → mã vạch nhỏ C → QR D, bao gồm quét lại mã hiện tại và mã đã hoàn thành, lưu đủ bốn file riêng. `npm test`: 60/60 đạt; lint và build đạt. Chưa deploy, chưa xác nhận quét ảnh này qua camera iPhone thật.

## Tăng tốc nhận mã theo yêu cầu người dùng

- Giảm thời gian chờ giữa các lượt đọc từ 160 ms xuống 50 ms; chỉ lên lịch lượt tiếp theo sau khi lượt hiện tại hoàn tất, không giải mã chồng nhau.
- Xác nhận khi cùng một mã hợp lệ được đọc trên hai khung hình mới liên tiếp, bỏ mức chờ tối thiểu 300 ms. Vẫn đặt lại bằng chứng khi mất mã, đổi mã, đổi vùng quét/độ phân giải hoặc khoảng cách giữa hai lần đọc quá 800 ms. Không nhận từ một lần đọc đơn lẻ.
- Lượt đọc đầu tiên xử lý ngay khung hình sẵn có thay vì bỏ qua để khởi tạo hình học. Lượt thăm dò chưa có khung hình mới không được cộng lần xác nhận, cũng không xóa hay kéo dài bằng chứng trước đó.
- Mỗi lượt chỉ lấy pixel/grayscale một lần để dùng chung cho mã vạch, thử tăng tương phản và QR; giữ kích thước canvas khi không thay đổi. Tránh cập nhật React nếu nội dung trạng thái quét không đổi.
- Kiểm thử với đồng hồ giả xác nhận mã ở mốc 100 ms từ lúc bật vòng quét khi hai khung hình đầu đều đọc được. Đây là kiểm tra thời gian chờ do phần mềm đặt ra, **không phải số đo trên iPhone**; thực tế còn thời gian lấy nét, giải mã, lưu file cũ và khởi động recorder mới.
- Nghiệm thu thiết bị: đưa từng nhãn mới rõ nét vào vùng quét, đo thời gian nhận mã riêng với thời gian bíp/bắt đầu quay; thử nhãn di chuyển, quét A/B xen kẽ, quét mã hiện tại, nhãn nhỏ, thiếu sáng và quay liên tục vài phút để kiểm tra độ trễ/nhiệt máy. Không cam kết tức thời hoặc bỏ qua bước lưu an toàn để phát bíp sớm.
