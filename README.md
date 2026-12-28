# Bắt API — VDH API Capture

Capture & Inspect API Requests.

Addon Chrome chuyên bắt API khi thao tác trên trang web, để gửi cho Trợ lý nhà phân tích thay vì đoán API. Phát triển bởi VINHDH - VNPT HCM.

Phiên bản hiện hành: **0.4-test** (Chrome), giao diện y hệt Figma 2026-12-28 (file Untitled, 2 frame Compact popup 420×600 + Expanded side panel), nhãn tiếng Anh. Bấm icon addon mở popup; nút **Open panel**/icon panel mở Side Panel có Request Inspector. Công cụ cũ (Copy all Markdown, Refresh & capture new, Reload tab & capture, Export Markdown, Copy cURL/JSON, marker, lọc method/status) nằm trong Settings.

## Bắt được gì

- `fetch`, `XMLHttpRequest` (XHR), `WebSocket` (OPEN/MESSAGE/SEND/CLOSE/ERROR) và `navigator.sendBeacon` của trang đang mở, kể cả trong iframe. WebSocket mở trước khi bật bắt thì cần Tải lại rồi bắt.
- Mỗi API gồm: thời gian, method, URL, query, request headers, request body (payload), HTTP status, response headers, response body, thời gian chạy, lỗi mạng nếu có.
- Chỉ bắt ở **tab bạn bấm Bắt đầu**; tab khác không bị bắt. Đóng Chrome là dữ liệu đã bắt bị xóa (lưu trong phiên, không gửi đi đâu).

## Che dữ liệu

- **Luôn che**: token, Authorization, cookie, mật khẩu (`password`, `userPwd`, `matKhau`…), secret, OTP — không có nút tắt phần này.
- **Che dữ liệu cá nhân** (mặc định bật, tắt được): CCCD/CMND, số điện thoại, email, ngày sinh, họ tên, địa chỉ, mã BHXH/BHYT, lương, tài khoản ngân hàng.
- Body quá lớn bị cắt bớt và ghi rõ đã cắt; response nhị phân (ảnh, PDF, file) chỉ ghi loại và dung lượng.

## Cách dùng

1. Mở trang cần thao tác, bấm icon **Bắt API** trên thanh công cụ Chrome để mở Side Panel sát bên phải. Bấm icon mở rộng ở header để mở cửa sổ inspector rộng hơn. Nếu Chrome của bạn đang đặt Side Panel ở bên trái, đổi trong cài đặt Side Panel của Chrome sang bên phải (addon không tự ép được phía).
2. Bấm nút phát xanh hoặc bật công tắc **Đang bắt API** rồi thao tác như bình thường. Nếu muốn bắt cả API/WebSocket lúc trang vừa mở, bấm **Tải lại rồi bắt**. Panel hiện domain, thời gian bắt, tổng/thành công/thất bại/TB phản hồi.
3. Trước thao tác quan trọng (bấm Lưu, bấm Xóa…), gõ tên mốc rồi bấm **Đánh dấu** để biết API nào chạy sau thao tác đó.
4. Xong thì tắt công tắc. Lọc bằng chip Tất cả/Fetch/XHR/WebSocket, từ khóa endpoint, method và kết quả (2xx, 4xx, 5xx, lỗi mạng). Bấm một dòng để mở inspector dạng sheet trượt từ bên phải, 6 tab Overview/Headers/Payload/Response/JSON/Timing; JSON thu gọn/mở rộng, tô màu và tìm kiếm được; có Copy URL/JSON/cURL/Tải JSON (cURL chỉ để copy, addon không tự chạy).
5. Bấm **icon copy** cạnh tiêu đề **API đã bắt được** để copy toàn bộ API đang lọc dạng Markdown, dán vào chat gửi Trợ lý nhà. Bấm vào từng dòng để xem chi tiết và copy riêng API đó bằng icon copy trong phần chi tiết.
6. Muốn bắt đợt mới: bấm **icon refresh** cạnh icon copy — addon hỏi xác nhận, xóa API cũ, tải lại tab và bắt lại từ đầu.
7. Cần file thì bấm **JSON**/**Markdown** hoặc **Lưu log** ở footer; **Xóa log/Xóa phiên** để xóa danh sách của tab hiện tại. Footer có Chi tiết/Xem JSON/Lưu log/Cài đặt và logo VDH. Cài đặt gồm che dữ liệu cá nhân, bỏ file tĩnh, lưu log trong phiên (tắt thì chỉ giữ bộ nhớ).

Số trên icon addon là số API đã bắt của tab đó khi đang bắt.

## Cài đặt (bản test, Load unpacked)

1. Giải nén file ZIP `VDH-API-Capture-0.4-test-Chrome.zip` ra một thư mục cố định (đừng xóa thư mục này sau khi cài).
2. Mở Chrome, vào địa chỉ `chrome://extensions`.
3. Bật **Developer mode** (Chế độ nhà phát triển) ở góc trên bên phải.
4. Bấm **Load unpacked** (Tải tiện ích đã giải nén), chọn đúng thư mục chứa file `manifest.json`.
5. Bấm icon mảnh ghép trên thanh công cụ, ghim **VDH API Capture** ra ngoài cho dễ bấm.
6. Mở trang cần bắt API, bấm icon addon, bấm **Tải lại rồi bắt** ở lần đầu (tab mở trước khi cài addon chưa có bộ bắt).

Cập nhật bản mới: giải nén đè lên đúng thư mục cũ, vào `chrome://extensions` bấm **Reload** ở thẻ VDH API Capture, rồi tải lại tab đang thao tác.

## Giới hạn đã biết (0.4-test)

- Không bắt API của trang hệ thống Chrome (`chrome://…`), Chrome Web Store và trình xem PDF. WebSocket đã mở trước khi bật bắt không ghi lại được sự kiện cũ.
- API chạy trước khi bấm Bắt đầu không được ghi; dùng **Tải lại rồi bắt** hoặc **icon refresh** để bắt từ đầu trang.
- Danh sách tối đa 500 API/tab, quá thì bỏ API cũ nhất và panel báo rõ số đã bỏ.
- Chưa nghiệm thu trên Chrome/HIS thật; mới kiểm chứng bằng test tự động dữ liệu giả.

## Kiểm thử

```text
node tests/run-tests.mjs
```

14 test: lọc/chip loại/thống kê/cURL/xuất Markdown, manifest + icon copy/refresh + footer VDH + tab inspector, hook fetch/XHR/sendBeacon/WebSocket, che token/mật khẩu/CCCD, lỗi mạng, tắt che dữ liệu cá nhân. Mã nguồn giữ vanilla JS Manifest V3, không CDN, không cần bước build (không dùng React/Tailwind như gợi ý trong spec để đóng ZIP chạy ngay và dễ bảo trì).
