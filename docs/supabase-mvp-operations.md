# Supabase MVP – triển khai, demo và kiểm thử

Project: `rsfukuaixhkceeiveuac` (Singapore). Tài liệu này hướng dẫn vận hành phần triển khai, không thay đổi hai tài liệu MVP chính thức.

## Cấu hình và chạy

Frontend chỉ dùng `VITE_SUPABASE_URL` và `VITE_SUPABASE_PUBLISHABLE_KEY` từ `.env.local`. Không đặt secret key, service-role key hoặc mật khẩu database trong biến `VITE_*`, source frontend hay Cloudflare frontend environment.

```powershell
npm ci
npm run dev -- --host 0.0.0.0
npm test
npm run lint
npm run build
```

Camera iPhone cần HTTPS. localhost trên máy tính không tương đương origin HTTPS trên iPhone. Dùng quy trình HTTPS đã nghiệm thu trong tài liệu PoC. Không có thao tác push GitHub/deploy Cloudflare trong các lệnh trên.

Các route: `/camera` (tài khoản đã được cấp shop), `/dashboard` và `/shop` (chủ shop), `/account` (đổi mật khẩu). Mã nhân viên được lấy từ `profiles`, không lấy từ metadata tự sửa của user. Nhập danh sách vận đơn ở `/shop`, rồi vào `/camera` để tải danh sách trước khi bắt đầu ca. Nếu thay danh sách trong lúc một ca đang mở, dừng camera rồi mở lại trang camera để nhận danh sách mới.

PWA có manifest và service worker cache app shell khi build production. Không cache request Supabase, token, signed URL hoặc video trong service worker. Không tự kích hoạt bản cập nhật giữa ca. Cache shell không bảo đảm đăng nhập/mở ca mới khi offline; lần mở ca cần tải quyền và danh sách vận đơn. Ca đang mở giữ danh sách trong bộ nhớ và vẫn lưu cục bộ khi mất mạng.

## Migrations, GRANT và RLS

Các migration đã áp dụng:

- `20261029035348_packguard_mvp.sql`: 5 bảng, FK cùng shop, index, RLS, GRANT tối thiểu, bucket riêng tư `packing-videos`, RPC đồng bộ và quản lý trạng thái nhân viên.
- `20261029040322_harden_existing_event_trigger.sql`: thu hồi quyền gọi trực tiếp hàm event trigger `rls_auto_enable()` có sẵn; giữ nguyên chức năng tự bật RLS khi tạo bảng.
- `20261029175841_account_management.sql`: tên đăng nhập, bắt buộc đổi mật khẩu tạm, kiểm tra phiên Auth trong RLS, tạo tài khoản nguyên tử và giới hạn tần suất API.
- `20261029181028_auth_transaction_boundaries.sql`: xử lý thứ tự ghi metadata của Auth; kiểm tra đổi mật khẩu ở cuối transaction.
- `20261029181552_password_session_snapshot.sql`: giữ bằng chứng phiên hợp lệ trong cùng transaction trước khi Auth thu hồi phiên; tiêu thụ bằng chứng ở bước kiểm tra cuối transaction.

`profiles` gắn một tài khoản với một shop. Chủ shop xem phiên của shop; nhân viên xem phiên của chính mình. Nhân viên không được tự tạo/sửa profile, chuyển shop hoặc nâng role. Chủ shop bật/tắt nhân viên qua RPC; tạo nhân viên và cấp lại mật khẩu qua Edge Function kiểm tra lại quyền cùng shop. Tài khoản Auth tự đăng ký ngoài luồng PackGuard nhưng không có profile không có quyền ứng dụng.

API roles có SELECT được bảo vệ bằng RLS. Chỉ chủ shop được INSERT các cột `shop_id, tracking_code` của `shipments`. Không có quyền DELETE hay UPDATE tùy ý trên các bảng nghiệp vụ. Các thao tác ghi metadata qua RPC nguyên tử; hàm privileged nằm trong schema `private`, có `search_path` cố định và kiểm tra lại `auth.uid()`/profile đang hoạt động. Wrapper public là SECURITY INVOKER, không cấp cho anon.

Storage path là `{shop_id}/{employee_id}/{session_uuid}.mp4|webm`. INSERT chỉ chấp nhận đường dẫn metadata đã đăng ký của người quay. Không cấp UPDATE/DELETE object, không sử dụng upsert; các phiên quay lại dùng UUID mới. Signed URL được cấp sau khi RLS kiểm tra quyền, có hiệu lực 15 phút. Người giữ link có thể dùng link cho đến khi hết hạn, kể cả nếu tài khoản bị khóa sau khi cấp link.

```powershell
npx supabase migration list --linked
npx supabase db push --linked --dry-run
# Chỉ chạy khi thực sự cần áp dụng migration mới đã review:
npx supabase db push --linked
npx supabase db advisors --linked --level warn
```

Types trong `src/lib/database.types.ts` được sinh từ schema thật bằng `supabase gen types --linked --schema public`. Lưu file UTF-8 khi sinh lại trên PowerShell.

## Tạo shop, cấp nhân viên và mật khẩu trên giao diện

1. Ở màn hình đăng nhập, chọn **Chưa có shop · Tạo shop**. Nhập tên shop, tên đăng nhập chủ shop, mã chủ shop và mật khẩu riêng. Sau khi tạo thành công, ứng dụng đăng nhập vào shop mới.
2. Trong **Quản lý → Tài khoản nhân viên**, nhập mã nhân viên, tên đăng nhập và mật khẩu tạm. Tên đăng nhập duy nhất toàn hệ thống, 4–40 ký tự chữ/số/chấm/gạch ngang/gạch dưới; mã nhân viên duy nhất trong shop. Mật khẩu ít nhất 12 ký tự, tối đa 72 byte UTF-8. Gửi riêng thông tin đăng nhập cho đúng nhân viên; ứng dụng không hiển thị lại mật khẩu đã cấp.
3. Nhân viên đăng nhập bằng mật khẩu tạm và bắt buộc đổi sang mật khẩu riêng. Trước bước này backend chặn dữ liệu shop, video và RPC ghi hình, kể cả khi bỏ qua giao diện hoặc tải lại trang. Đổi xong mới vào màn hình đóng hàng.
4. Nhân viên quên mật khẩu: chủ shop chọn **Cấp lại mật khẩu**, nhập mật khẩu hiện tại của chủ shop và mật khẩu tạm mới cho nhân viên. Yêu cầu nhân viên kết thúc/lưu video trước khi cấp lại vì phiên đăng nhập cũ sẽ bị thu hồi. Mật khẩu tạm mới lại bắt buộc đổi trước khi dùng. Tài khoản bị khóa vẫn cần được mở quyền riêng; cấp lại mật khẩu không tự mở khóa.
5. Mọi người dùng có thể vào **Tài khoản** để đổi mật khẩu của mình sau khi dừng camera. Đổi thành công thu hồi các phiên cũ rồi đăng nhập lại bằng mật khẩu mới.

Tài khoản mới dùng tên đăng nhập được ánh xạ nội bộ thành `username@accounts.packguard.invalid`, không phải địa chỉ email có thể nhận thư và không dùng để chứng minh quyền sở hữu email thật. Tài khoản email cũ tiếp tục được hỗ trợ. Không cần SMTP, không gửi email. Nếu chủ shop quên toàn bộ thông tin đăng nhập, vẫn cần quản trị xác minh danh tính và khôi phục có kiểm soát; chưa có tự khôi phục chủ shop qua email/SMS. Auth Admin/Studio đổi mật khẩu trực tiếp cho profile PackGuard bị guard từ chối; không tắt guard để xử lý thường ngày.

Nếu mất mạng sau khi gửi yêu cầu, kết quả có thể đã được lưu: thử đăng nhập bằng tài khoản/mật khẩu mới hoặc tải lại danh sách nhân viên trước khi lặp lại. Tạo shop/profile và Auth user nằm trong cùng transaction, lỗi trùng mã không để lại tài khoản mồ côi. Đổi mật khẩu kiểm tra phiên, mật khẩu hiện tại và phiên bản thao tác để chặn yêu cầu cũ chạy đồng thời. RLS kiểm tra `auth.sessions`, vì JWT cũ có thể chưa hết hạn dù Auth đã đăng xuất. Signed URL đã cấp vẫn có TTL như trên; không thể thu hồi file mà người dùng đã tải.

Edge Function `account-management` có bốn action: `register`, `create_employee`, `reset_employee`, `change_password`. `verify_jwt=false` chỉ để cho phép đăng ký shop công khai; ba action còn lại tự xác minh token với Auth và đọc profile bằng client có RLS. Service-role key do runtime Supabase cung cấp, không đưa vào frontend. Giới hạn đăng ký 60 yêu cầu/giờ toàn endpoint, 5/tên đăng nhập/giờ; thao tác tài khoản 20/người/phút. Đây là giới hạn cơ bản cho MVP, không phải cơ chế chống bot đầy đủ.

```powershell
# Sau khi áp dụng đầy đủ migrations, triển khai backend tài khoản:
npx supabase functions deploy account-management --project-ref rsfukuaixhkceeiveuac --use-api
```

Các trigger phụ thuộc thứ tự giao dịch Auth đã được kiểm thử thực tế. Khi nâng cấp Supabase Auth, chạy lại `test:accounts:sql` và `test:accounts`. Bảng `private.password_session_snapshots` chỉ dùng trong giao dịch đổi mật khẩu, không cấp cho API roles và phải rỗng sau khi giao dịch hoàn tất.

## Tạo shop và tài khoản demo an toàn

Không có tài khoản/mật khẩu mặc định trong code. Script `scripts/provision-demo.mjs` là công cụ Node dành cho quản trị, không được import vào frontend. Script tạo **shop mới được đánh dấu DEMO**, chủ shop, nhân viên và ba mã `SPX001/SPX002/SPX003` khớp nhãn trong `/demo-barcodes.html`. Không gửi email mời. Chỉ xác nhận email của tài khoản demo do quản trị kiểm soát; không dùng quy trình email-confirm thủ công này để xác minh danh tính khách hàng thật.

Chạy ở PowerShell riêng, nhập hai email demo do bạn kiểm soát và hai mật khẩu khác nhau (ít nhất 12 ký tự). Password nhập qua prompt ẩn; không ghi vào lịch sử shell hoặc file trong repo.

```powershell
$env:PACKGUARD_OWNER_EMAIL = Read-Host 'Email demo chủ shop'
$env:PACKGUARD_EMPLOYEE_EMAIL = Read-Host 'Email demo nhân viên'
$ownerSecret = Read-Host 'Mật khẩu chủ shop (>= 12 ký tự)' -AsSecureString
$staffSecret = Read-Host 'Mật khẩu nhân viên (khác mật khẩu chủ shop)' -AsSecureString
try {
  $env:PACKGUARD_OWNER_PASSWORD = [System.Net.NetworkCredential]::new('', $ownerSecret).Password
  $env:PACKGUARD_EMPLOYEE_PASSWORD = [System.Net.NetworkCredential]::new('', $staffSecret).Password
  npm run demo:provision -- --use-cli
} finally {
  Remove-Item Env:PACKGUARD_OWNER_PASSWORD, Env:PACKGUARD_EMPLOYEE_PASSWORD -ErrorAction SilentlyContinue
  $ownerSecret.Dispose()
  $staffSecret.Dispose()
}
```

`--use-cli` dùng phiên CLI đã đăng nhập để lấy secret key của **đúng project liên kết** vào bộ nhớ tiến trình, không in/lưu key. Có thể bỏ flag này và cung cấp `SUPABASE_SECRET_KEY` qua biến môi trường của riêng tiến trình quản trị. Không dùng biến `VITE_*` cho secret. Không đưa secret vào `.env.local` dùng cho frontend.

Script không sửa tài khoản đã tồn tại và không tự đổi mật khẩu; nếu email đã tồn tại thì dừng. Nếu có lỗi, script cố dọn đúng các bản ghi mới nó tạo và báo ID cần kiểm tra nếu dọn không hết. Không chạy lại để thay thế một shop có dữ liệu.

Shop và nhân viên thông thường được tạo trên giao diện theo mục trên. Script demo vẫn dành riêng cho quản trị và tài khoản giả do quản trị kiểm soát; tài khoản demo cũ không tự chuyển thành tên đăng nhập hoặc tự bật cờ mật khẩu tạm.

## Đồng bộ và khôi phục

`SavedVideo` được lưu vào cùng database Dexie `packguard-poc-videos`, nâng version 1 → 2, thêm shop/user và metadata hàng đợi. File cũ không bị xóa/ghi đè hay tự gán sang một shop mới. Các bản ghi PoC không có shop/user không tự upload và không hiện trong tài khoản MVP. Nếu cần giữ bản tải xuống, xuất video từ giao diện PoC **trước lần đầu mở bản MVP trên cùng origin**. Sau khi schema đã nâng lên v2, không mặc định bản PoC cũ đọc được database; cần công cụ xuất IndexedDB tương thích, không hạ version hoặc dùng “Clear site data”. Chưa có luồng gán video PoC sang shop vì các file cũ không có danh tính shop/người quay đáng tin cậy.

Luồng: hoàn thiện video → transaction Dexie thành công → scanner tiếp tục quay → worker độc lập đăng ký metadata → TUS upload → RPC kiểm tra `storage.objects` (đúng path, kích thước và MIME) → đánh dấu synced. Kiểm tra này xác nhận object và kích thước/MIME, chưa phải checksum nội dung hoặc kiểm tra video có giải mã được hay không.

UUID của phiên không đổi qua retry. Metadata được tạo trong một transaction, retry kiểm tra identity và không ghi đè phiên. Khi cloud đã nhận file nhưng client mất phản hồi, lượt sau kiểm tra object trước và hoàn tất metadata, không upload đè. Upload dùng chunk 6 MiB, lưu fingerprint gắn project/shop/user/session, tiếp tục TUS khi URL còn hạn; URL hết hạn thì thư viện mở upload mới cho cùng object path.

Hàng đợi chạy từng video, tự thử lại có backoff tối đa 5 phút và khi online. Lease Dexie ngăn hai tab xử lý cùng video; tab bị đóng có lease tối đa khoảng 90 giây trước khi tab khác tiếp quản. “Thử đồng bộ lại” bỏ thời gian chờ lỗi. Chỉ tài khoản đã quay video đồng bộ hàng đợi của tài khoản đó. Không tự xóa blob kể cả khi synced.

Giới hạn upload còn phụ thuộc file-size limit/gói của project Supabase và bộ nhớ trình duyệt. Nếu file vượt giới hạn, giữ bản cục bộ, tải bản gốc để bảo toàn rồi điều chỉnh cấu hình Storage/gói theo nhu cầu; retry không tự khắc phục được giới hạn dung lượng. Dashboard chỉ biết metadata đã tới máy chủ; không thể đếm chính xác video chỉ còn trên điện thoại offline.

Giữ Safari phía trước và màn hình mở khi quay/đồng bộ. Safari có thể treo hoặc hủy trang khi chạy nền. Reload trong lúc đang quay có thể mất dữ liệu chưa chốt; không có cam kết quay/upload nền hoặc lưu IndexedDB vĩnh viễn.

## Kiểm thử tự động

```powershell
npm test
npm run test:rls
npm run test:backend
npm run test:accounts:sql
npm run test:accounts
npm run lint
npm run build
```

- `npm test`: camera/scanner/recorder đã có, Dexie upgrade, phân tách tài khoản, lease hai tab, abort, retry sau reload, chỉ synced sau xác nhận server.
- `test:rls`: dùng project liên kết, transaction rollback với dữ liệu giả; chạy dưới role authenticated/anon để kiểm tra RLS, GRANT, quyền nhân viên, object bất biến, chống retry trùng và xác nhận file.
- `test:backend`: **tạo dữ liệu tạm trên project thật**, dùng phiên CLI quản trị trong bộ nhớ; tạo hai shop/ba Auth users `@example.invalid`, đăng nhập bằng publishable key, chạy production TUS adapter với 7 MiB dữ liệu giả (không phải video phát được), ngắt sau chunk đầu rồi resume, kiểm tra download byte, truy cập chéo shop và thu hồi quyền. `finally` dọn object qua Storage API, metadata và Auth users. Nếu dọn lỗi, test báo UUID cần xử lý; không bỏ qua.
- `test:accounts:sql`: transaction rollback kiểm tra provisioning từ metadata tin cậy, chặn mật khẩu tạm/đổi trực tiếp qua Auth, thu hồi phiên, yêu cầu cũ và quyền rate-limit.
- `test:accounts`: gọi Edge Function đã deploy bằng publishable key và JWT người dùng; tạo hai shop/tài khoản tạm, chạy đăng ký → cấp nhân viên → đổi mật khẩu → cấp lại → đổi lại. Kiểm tra trùng mã rollback Auth user, mật khẩu sai, shop khác/nhân viên không được cấp lại, JWT/mật khẩu cũ bị chặn. Không gửi email; cuối test dọn đúng fixture của lượt chạy bằng CLI quản trị.

Không coi kiểm thử bytes giả là kiểm thử phát video Safari. Không coi fake-indexeddb hoặc máy tính là nghiệm thu iPhone.

Tham chiếu chính thức: [Supabase TUS](https://supabase.com/docs/guides/storage/uploads/resumable-uploads), [Storage RLS](https://supabase.com/docs/guides/storage/security/access-control), [GRANT và Data API](https://supabase.com/docs/guides/api/securing-your-api), [Auth Admin createUser](https://supabase.com/docs/reference/javascript/auth-admin-createuser), [Auth sessions](https://supabase.com/docs/guides/auth/sessions), [Auth password transaction implementation](https://github.com/supabase/auth/blob/master/internal/models/user.go).
