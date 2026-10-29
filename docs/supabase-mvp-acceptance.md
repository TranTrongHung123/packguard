# Checklist nghiệm thu MVP trên iPhone Safari

Chưa đánh dấu đạt trên thiết bị thật chỉ từ kết quả test tự động. Dùng tài khoản demo được cấp theo `supabase-mvp-operations.md`; không dùng thông tin khách hàng thật.

## Tài khoản (giao diện mới, chưa nghiệm thu iPhone)

- Từ màn hình đăng nhập, tạo shop thử nghiệm và đăng nhập bằng tên đăng nhập mới; kiểm tra form trên laptop và iPhone dọc/ngang.
- Chủ shop vào Quản lý, cấp nhân viên với mật khẩu tạm; thử trùng tên đăng nhập và trùng mã nhân viên, phải báo lỗi mà không tạo tài khoản dở dang.
- Nhân viên đăng nhập lần đầu: chỉ thấy đổi mật khẩu tạm, tải lại trang/mở trực tiếp `/camera` vẫn không bỏ qua được. Mật khẩu sai, quá ngắn hoặc nhập xác nhận khác phải được báo rõ.
- Đổi thành công: vào đóng hàng; đăng nhập bằng mật khẩu tạm cũ thất bại. Nhân viên không thấy chức năng quản lý shop.
- Dừng camera và lưu video trước khi thử cấp lại mật khẩu. Chủ shop nhập mật khẩu của mình để xác nhận, cấp mật khẩu tạm mới; phiên cũ của nhân viên không đọc/upload được dữ liệu nữa. Đăng nhập bằng mật khẩu mới phải đổi lần nữa.
- Shop B không cấp lại được tài khoản shop A. Khóa nhân viên, cấp lại mật khẩu: vẫn bị khóa cho đến khi mở quyền.
- Vào Tài khoản để chủ shop tự đổi mật khẩu; phiên ở thiết bị khác hết quyền. Tài khoản email demo cũ vẫn đăng nhập được.
- Mất mạng khi gửi tạo/cấp lại: kiểm tra thông báo và đăng nhập bằng thông tin mới để xác định kết quả trước khi lặp lại; không xóa dữ liệu cục bộ để khắc phục.

## Quay, đồng bộ và video

1. Chủ shop đăng nhập laptop, thêm mã A/B/C ở Quản lý. Nhân viên đăng nhập iPhone trên origin HTTPS đã dùng PoC, kiểm tra mã nhân viên và danh sách vận đơn.
2. Mở camera sau, cấu hình vùng quét, kiểm tra âm lượng. Trước mã A không có phiên quay. Quét A: chỉ một bíp sau khi recorder bắt đầu. Quét lại A: không bíp/cắt video.
3. Quét B rồi C. Có hai bíp sau mỗi lần bắt đầu thành công. Kiểm tra đang quay B dù A còn đang upload. KẾT THÚC & LƯU cho C. Xem video gốc A/B/C đủ dữ liệu cuối, không ghi đè; đo lại khoảng chuyển phiên dưới tải upload.
4. Tắt mạng trong lúc quay/chuyển phiên. Video lưu cục bộ, trạng thái chờ/lỗi tách biệt cloud. Bật mạng khi ứng dụng ở phía trước: đồng bộ thành công và giữ blob cục bộ.
5. Chỉ sau khi đã chốt/lưu video, ngắt upload một file > 6 MiB, reload hoặc đóng/mở ứng dụng. Đăng nhập lại đúng tài khoản nếu cần. Mở mạng: resume/retry, chỉ một session/video metadata cho UUID đó.
6. Thử hai tab cùng tài khoản; không ghi đè object. Nếu tab upload bị đóng, chờ lease hết hạn (khoảng 90 giây) và kiểm tra tab còn lại tiếp tục.
7. Chủ shop tìm A trên laptop, xem toàn bộ phiên, phát/tua đến cuối và tải file gốc. Giao diện player có đúng mã vận đơn, ngày giờ, mã nhân viên, thời lượng. Kiểm tra portrait/landscape và desktop; link hết hạn có nút cấp lại.
8. Quét mã đã hoàn thành: không tự ghi lại. Nhập mã, chọn Cho phép quay lại rồi quét/xác nhận mã: UUID mới, file cũ còn nguyên, tìm kiếm trả cả hai phiên.
9. Dừng do sự cố/camera gián đoạn: lưu dữ liệu còn nhận được, báo lỗi/phiên gián đoạn. Nếu không lưu được do quota, giao diện cho tải khôi phục và thử lưu lại, không phát bíp chuyển thành công.
10. Đăng nhập tài khoản shop B: không xem danh sách, ký link, đọc hoặc upload vào đường dẫn shop A. Nhân viên không truy cập trang chủ shop bằng URL. Khóa nhân viên: request tiếp theo bị backend từ chối; link đã ký có thể còn hiệu lực đến hết TTL.
11. Khi đã dừng camera, đăng xuất rồi đăng nhập nhân viên khác: không thấy/upload hàng đợi tài khoản trước. Đăng nhập lại tài khoản trước: file chưa synced vẫn còn.
12. Build production/preview, Add to Home Screen trên iPhone. Mở lại app; kiểm tra cập nhật app shell không ngắt ca. Khóa màn hình/chuyển nền: không kỳ vọng quay/upload tiếp, mở lại phải kiểm tra video và tiếp tục hàng đợi khi có mạng.

Ghi lại model iPhone, iOS, Safari/PWA, mạng, kích thước video, kết quả và lỗi. Chỉ chốt nghiệm thu sau khi kiểm tra các file quay thật trên thiết bị này.
