# PoC 02–03: barcode và chuyển phiên video

## Trạng thái

- 29/10/2026: người dùng xác nhận PoC 01 camera đã chạy trên iPhone qua Cloudflare Pages.
- PoC 02 được triển khai và chạy đủ `npm test` (28 test tại mốc đó), `npm run lint`, `npm run build` trước khi bắt đầu tích hợp PoC 03.
- Mã hiện tại có hai chế độ: **PoC 02 · Chỉ quét mã** (mặc định) và **PoC 03 · Quét mã & tự động ghi video**. Chỉ đổi chế độ/danh sách khi camera và phiên ghi đã dừng.
- Chưa thử PoC 02–03 bằng iPhone thật trong phiên phát triển này. Không có trình duyệt kết nối với công cụ kiểm thử UI. Không coi kết quả unit/integration test là chứng minh encode video, âm thanh, tải file hoặc hiệu năng trên Safari.
- Chưa push/deploy bản thay đổi này. Cấu hình Cloudflare Pages vẫn build `npm run build`, output `dist`; cần deploy revision mới trước khi thử.

## Cách chạy

```powershell
npm ci
npm test
npm run lint
npm run build
npm run dev
```

Nhãn in đã chuẩn bị tại `/demo-barcodes.html` trên cùng website. Mở trên thiết bị khác hoặc in; không mở tab nhãn ngay lúc iPhone đang quay vì chuyển tab sẽ ngắt camera.

| Nhãn     | Nội dung barcode Code 128 | Ý nghĩa                          |
| -------- | ------------------------- | -------------------------------- |
| A        | SPX001                    | Mã demo hợp lệ                   |
| B        | SPX002                    | Mã demo hợp lệ                   |
| C        | SPX003                    | Mã demo hợp lệ                   |
| Sản phẩm | SKU001                    | Không hợp lệ, không chuyển phiên |

Danh sách mặc định chỉ gồm ba mã đầu. Đây là dữ liệu demo, không phải đơn thật. Mã nhân viên `DEMO-NV01` cũng được đánh dấu demo; chưa có đăng nhập. Không nhập dữ liệu khách hàng thật.

## PoC 02 — thực hiện và nghiệm thu trước

1. Chọn **PoC 02 · Chỉ quét mã** rồi bấm **BẮT ĐẦU CAMERA**.
2. Căn vùng xanh vào vị trí đặt nhãn. Đưa từng nhãn A, B, C vào vùng, giữ yên khoảng 0,5–1 giây. Trạng thái phải qua xác nhận rồi nhận đúng mã.
3. Giữ nguyên A lâu: bộ quét báo mã đã nhận/bỏ qua lặp; camera vẫn chạy. Không có file quay trong chế độ này.
4. Đưa A ra ngoài vùng xanh nhưng vẫn trong toàn bộ hình camera: không được nhận A. Đưa vào lại thì nhận được. Thử vùng ở bốn cạnh, đổi kích thước và xoay dọc/ngang.
5. Đưa SKU001 vào: phải báo ngoài danh sách. Thử chuỗi gần giống `SPX00I`, khác chữ hoa/thường, mã sản phẩm khác: không hợp lệ.
6. Che/mở nhãn nhanh hoặc xen A/B chưa ổn định: không chấp nhận một lần đọc đơn lẻ.
7. Quét liên tục ít nhất 3 phút; quan sát preview, nhiệt máy, độ trễ nhận mã. Dừng và mở lại camera.

**Cổng nghiệm thu trên thiết bị:** chỉ chuyển sang thử PoC 03 sau khi các bước trên đạt. Mã nguồn đã vượt cổng tự động PoC 02; cổng iPhone vẫn cần người dùng xác nhận.

### Cơ chế quét

- ZXing Browser đọc **canvas crop** từ video đang hiển thị, không gọi `getUserMedia`, không sở hữu hoặc dừng track camera.
- Định dạng demo hỗ trợ: **Code 128, Code 39, ITF**. Chưa cấu hình QR/EAN/UPC trong PoC này.
- Vùng quét chuẩn hóa theo ảnh camera; tọa độ nguồn = tỷ lệ × `videoWidth/videoHeight`. Crop làm tròn vào trong và chặn biên, không dùng kích thước CSS hoặc vùng letterbox làm nguồn. Chiều dài lớn nhất của canvas crop là 1280px; không crop stream đưa vào recorder.
- Quét theo vòng `setTimeout` sau mỗi lần decode (~160ms cộng thời gian decode), không chạy nhiều lần decode chồng nhau. Không đếm lại cùng `video.currentTime`.
- Cần ít nhất 3 lần đọc liên tiếp cùng mã trong tối thiểu 300ms. Miss, mã khác, đổi vùng/độ phân giải hoặc khoảng đọc >800ms làm mất bằng chứng ổn định cũ. Sau khi nhận một mã, bỏ qua lặp cho đến khi mất/đổi mã.
- Whitelist so khớp chuỗi chính xác, không tự đổi chữ hoa/thường hoặc suy đoán mã vận đơn từ độ dài. Nếu một barcode sản phẩm chứa **đúng cùng chuỗi** với mã đã đưa vào whitelist, ảnh barcode không có thông tin để phân biệt ý nghĩa; vì vậy chỉ nạp mã vận đơn đã xác nhận, tránh trùng mã SKU.

## PoC 03 — kiểm thử trên iPhone

1. Dừng camera; chọn **PoC 03 · Quét mã & tự động ghi video**. Chuẩn bị nhãn trước khi mở camera.
2. Bấm bắt đầu camera. Thao tác này cũng mở khóa Web Audio. Kiểm tra âm lượng; nếu báo âm thanh chưa chạy, bấm **BẬT ÂM THANH**. Không yêu cầu microphone; file video hiện tại không thu tiếng môi trường/bíp.
3. Mở phần **Kiểm tra định dạng & khoảng chuyển phiên**, ghi lại các MIME được báo hỗ trợ. Việc này chỉ là feature detection; file thực tế vẫn phải mở và tải thử.
4. Thực hiện bảng dưới đây. Đặt một đồng hồ chạy có phần trăm giây/mili giây trong toàn bộ khung hình để đối chiếu khoảng mất hình sau khi tải file. Không dùng thông tin khách hàng thật làm đối tượng thử.

| Ca  | Thao tác                                                       | Kết quả bắt buộc                                                                                                                                                                                      |
| --- | -------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R01 | Đưa A vào và giữ ổn định                                       | Một tiếng bíp **sau** khi recorder phát `start`; hiện Đang quay A. Toàn bộ hình camera được ghi.                                                                                                      |
| R02 | Đưa lại A nhiều lần, kể cả lấy ra rồi đưa vào                  | Không bíp, không cắt file, vẫn A.                                                                                                                                                                     |
| R03 | Đưa SKU001 hoặc mã khác ngoài danh sách                        | Không chuyển phiên, A tiếp tục.                                                                                                                                                                       |
| R04 | Đưa B ổn định                                                  | Chốt đủ dữ liệu A, lưu cục bộ, bắt đầu B; hai bíp sau `start` của B. Một video A riêng xuất hiện.                                                                                                     |
| R05 | Quét lại B                                                     | Không âm thanh, không tạo thêm file.                                                                                                                                                                  |
| R06 | Đưa C ổn định                                                  | Chốt B, lưu cục bộ, quay C và hai bíp. Video A/B khác ID, không bị ghi đè.                                                                                                                            |
| R07 | Trong khi quay C, đưa lại A hoặc B đã xong                     | C vẫn quay; cảnh báo mã đã xử lý (âm cảnh báo giới hạn một lần/mã trong lần mở trang). Không tự quay lại.                                                                                             |
| R08 | Bấm **KẾT THÚC & LƯU**                                         | C được hoàn thiện, có đúng ba file A/B/C cho chuỗi A–A–B–B–C, trạng thái Đã lưu cục bộ. Không hiển thị đã đồng bộ.                                                                                    |
| R09 | Xem và tải từng video, tua gần cuối                            | Đúng mã, đúng thứ tự cảnh; có phần cuối trước khi chuyển; video đầy đủ toàn khung, không chứa khung xanh/chữ UI; tên tải có UUID riêng. Kiểm tra mở file trong Files/Photos hoặc trình phát máy tính. |
| R10 | Reload sau khi đã lưu xong, thử mã đã hoàn thành               | Danh sách local vẫn có video nếu Safari giữ IndexedDB; mã đã lưu không tự tạo phiên mới.                                                                                                              |
| R11 | Đưa B rồi C liên tiếp khi đang chốt A                          | Không tạo recorder đồng thời; yêu cầu trong lúc chuyển bị bỏ qua, không xếp hàng. Muốn C tiếp tục, giữ/đưa C lại sau khi B thực sự bắt đầu để xác nhận lại.                                           |
| R12 | Bấm kết thúc hoặc dừng camera trong lúc chuyển A→B             | Chốt phiên đang xử lý, không để recorder mới tiếp tục chạy sau khi camera đã dừng; không báo chuyển thành công nếu B chưa bắt đầu.                                                                    |
| R13 | Đang quay thì chuyển tab/ứng dụng hoặc khóa màn hình; quay lại | Có lỗi/cảnh báo, giữ dữ liệu đã nhận và thử lưu phiên gián đoạn; không tự tiếp tục quay. Kiểm tra file trước khi xác nhận tiếp tục và mở lại camera nếu cần.                                          |
| R14 | Làm gián đoạn camera giữa lúc chuyển                           | Không có hai bíp thành công giả; không tự ghi B nếu mất luồng. Dữ liệu A có thể khôi phục được phải được hiển thị.                                                                                    |
| R15 | Sau khi load trang xong, tắt mạng rồi quay một chuỗi mới       | Scanner/recorder/lưu local không phụ thuộc mạng; chưa có upload. Trang reload khi offline chưa nằm trong phạm vi.                                                                                     |

Các lỗi hết dung lượng, thiếu sự kiện `stop`, `start` bị lỗi và transaction thất bại được tiêm ở unit/integration test. Không có nút giả lỗi trong ứng dụng. Chỉ tái hiện lỗi phần cứng/dung lượng trên thiết bị thử có thể phục hồi, ghi “chưa thử” khi không tái hiện được.

### Trạng thái và bảo toàn dữ liệu

- `starting` chưa được coi là đang quay. Một bíp cho phiên đầu, hai bíp khi chuyển, ba âm thấp cảnh báo; dùng oscillator/gain của Web Audio, không file âm thanh.
- Khóa chuyển phiên được thiết lập trước thao tác bất đồng bộ. Mã hiện tại bỏ qua hoàn toàn. Mã hoàn thành được đọc lại từ IndexedDB khi mở trang; mọi phiên lưu, kể cả phiên gián đoạn, đều chặn tự quay lại mã đó.
- `MediaRecorder.start(1000)` thu chunk định kỳ trong bộ nhớ. `stop()` phải đợi sự kiện `stop` sau các `dataavailable` cuối, không ghép file ngay lúc gọi stop. File dùng MIME thực tế từ chunk/recorder, UUID riêng và Dexie `add()` để không ghi đè.
- A được ghi bằng transaction IndexedDB xong trước khi bắt đầu B, đúng tài liệu kiến trúc. Không có upload hoặc chờ cloud. Thời gian lưu local được đo riêng vì có thể góp vào khoảng gián đoạn.
- Nếu lưu lỗi: dừng chuyển phiên, cảnh báo, giữ Blob trong bộ nhớ và hiển thị **CHƯA LƯU** với nút tải. **Thử lưu lại video khôi phục** chỉ báo thành công sau transaction. Không đóng/reload trang khi Blob chưa lưu.
- Nếu `start`/`stop` không phản hồi trong 10 giây, phiên là lỗi. Khi timeout dừng, giải phóng nguồn camera, đánh dấu dữ liệu nhận được là không hoàn chỉnh. File khôi phục có thể không phát được; không được coi là bằng chứng hoàn chỉnh. Không hứa giữ dữ liệu mà trình duyệt chưa phát ra.
- Dừng camera chủ động sẽ chờ kết thúc/lưu; gián đoạn hệ điều hành cố gắng yêu cầu recorder dừng **trước** khi đóng track. Việc Safari kill tab/khóa máy vẫn có thể làm mất phần đang quay hoặc transaction đang chạy; chưa có nhật ký chunk bền vững trong PoC.
- Sau lỗi phải kiểm tra video rồi bấm **Đã kiểm tra lỗi · Tiếp tục**. Không cho tiếp tục khi còn Blob chờ lưu lại. Nếu không đọc được IndexedDB lúc khởi động, không bắt đầu quay; cần khắc phục trình duyệt/bộ nhớ rồi tải lại.
- Phiên này chỉ hỗ trợ **một tab camera hoạt động**. Không mở hai tab PoC 03 cùng lúc. Chưa có khóa liên tab hoặc đăng nhập/quản lý ca nhiều thiết bị.

### Định dạng Safari

Ứng dụng gọi `MediaRecorder.isTypeSupported` theo thứ tự MP4/H.264, MP4, WebM/VP8, WebM; thử constructor theo danh sách được hỗ trợ trước khi khởi động. Không hardcode “mọi iPhone đều quay MP4”. UI hiển thị MIME được báo hỗ trợ và MIME thực tế từng file ở phần chẩn đoán. Xác nhận playback và tải file trên đúng iPhone cần nghiệm thu. Tham chiếu: [WebKit MediaRecorder](https://webkit.org/blog/11353/mediarecorder-api/), [MediaStream Recording specification](https://w3c.github.io/mediacapture-record/).

### Đo khoảng gián đoạn

`performance.now()` ghi ba mốc: gọi stop A, nhận stop A, nhận start B. Mỗi lần chuyển thành công hiển thị:

- **stop → start:** từ yêu cầu dừng A đến sự kiện bắt đầu B; bao gồm chốt dữ liệu, lưu local và khởi động B.
- **sau stop:** từ nhận sự kiện stop A đến nhận start B.
- **lưu cục bộ:** thời gian transaction ghi A.

Đây là độ trễ sự kiện API, **không phải số đo chính xác thời điểm frame cuối/đầu**. Đồng hồ trong cảnh quay cho phép đối chiếu frame cuối A với frame đầu B. Chạy ít nhất 10 lần chuyển bằng mã mới, báo min/trung vị/max và độ dài file. Chưa có số đo iPhone thật; không tự đặt kết quả hoặc cam kết khoảng mất hình bằng 0. Có thể sao chép số liệu UI vào bảng:

| Thiết bị/iOS | Chuyển | MIME | stop→start ms | sau stop ms | lưu ms | Khoảng trên đồng hồ trong video | Kết quả playback |
| ------------ | ------ | ---- | ------------- | ----------- | ------ | ------------------------------- | ---------------- |
| Chưa đo      | A→B    |      |               |             |        |                                 |                  |
| Chưa đo      | B→C    |      |               |             |        |                                 |                  |

Để chạy lại mà không xóa video cũ: áp dụng mã demo mới trước khi mở camera. Có thể tạo bộ nhãn mới bằng `node scripts/demo-labels.mjs SPX101 SPX102 SPX103 SKU001`, build/deploy lại rồi nhập ba mã tương ứng vào whitelist. Không có nút xóa hay tự ghi đè file cũ.

## Kiểm thử tự động

Kết quả cuối phiên phát triển: **46/46 test đạt**, `npm run lint` đạt, `npm run build` đạt, `git diff --check` không có lỗi khoảng trắng. Bản build gồm ứng dụng và trang nhãn demo; chưa có kết quả encode/playback hoặc số đo khoảng gián đoạn trên iPhone thật.

`tests/scanner.test.ts`: hình học crop, ảnh Code 128 được ZXing Browser giải mã thật, whitelist/stability, khung hình cũ, đổi vùng, vòng quét đơn.

`tests/recording.test.ts`: tích hợp ZXing → ScanPolicy → SessionManager → RecorderSession → Dexie (trên `fake-indexeddb`); chuỗi A–A–B–B–C; dữ liệu cuối; nhiều mã liên tiếp; lưu chậm/lỗi quota; lỗi B start; stop timeout; gián đoạn; kết thúc giữa lúc chuyển; không ghi đè; đọc lại mã hoàn thành; MIME feature detection. API MediaRecorder dùng test double có thứ tự sự kiện được kiểm soát, **không encode video thật**.

`tests/camera-controller.test.ts` bổ sung kiểm tra callback dừng ghi chạy trước khi camera bị giải phóng. Các test này không sử dụng camera giả trong ứng dụng. Nhãn fixture chỉ là đầu vào kiểm thử/in giấy.

## Phạm vi giữ nguyên

Không Supabase, database cloud, đăng nhập, dashboard, upload, AI, hoặc chỉnh sửa video gốc. Chưa thêm service worker/PWA offline. Không thay đổi hai tài liệu yêu cầu/kiến trúc MVP. Đường dẫn tài liệu gốc: [nghiệp vụ](mvp-business-requirements.md), [kiến trúc](mvp-technology-architecture.md).
