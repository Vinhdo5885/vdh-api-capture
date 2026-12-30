# Bắt API — VDH API Capture

Capture & Inspect API Requests.

Addon Chrome/Edge/Cốc Cốc chuyên bắt API khi thao tác trên trang web, để gửi cho Trợ lý nhà phân tích thay vì đoán API. Phát triển bởi VINHDH - VNPT HCM.

Phiên bản hiện hành: **0.9-test**, giao diện nhãn tiếng Anh theo Figma 2026-12-28. **Bấm icon addon mở thẳng Side Panel bên phải** (không popup), có Request Inspector. Nếu Chrome của bạn đang đặt Side Panel ở bên trái, đổi trong cài đặt Side Panel của Chrome sang bên phải (addon không tự ép được phía). Bản 0.5 bổ sung bắt form submit (đăng nhập CAS/OTP gửi form rồi chuyển trang), bản 0.6 sửa README khớp giao diện, bản 0.7 đổi mặc định mở Side Panel thay popup, bản 0.8 báo rõ khi tab chưa gắn được bộ bắt, bản 0.9 bật công tắc là tự gắn bộ bắt vào tab đang mở, không load lại trang (đang thao tác lỗi vẫn bắt tiếp được, chỉ ghi API từ lúc bật).

Link tải cố định:

- Chrome: https://github.com/Vinhdo5885/vdh-api-capture/releases/latest/download/VDH-API-Capture-Chrome.zip
- Edge: https://github.com/Vinhdo5885/vdh-api-capture/releases/latest/download/VDH-API-Capture-Edge.zip
- Cốc Cốc: https://github.com/Vinhdo5885/vdh-api-capture/releases/latest/download/VDH-API-Capture-CocCoc.zip

## Bắt được gì

- `fetch`, `XMLHttpRequest` (XHR), `WebSocket` (OPEN/MESSAGE/SEND/CLOSE/ERROR), `navigator.sendBeacon` và form submit của trang đang mở, kể cả trong iframe. WebSocket mở trước khi bật bắt thì cần **Reload tab & capture** trong Settings.
- Mỗi request gồm: thời gian, method, URL, query, request headers, request body (payload), HTTP status, response headers, response body, thời gian chạy, lỗi mạng nếu có. Form submit chỉ ghi được dữ liệu gửi đi, không đọc được response vì trình duyệt chuyển trang.
- Chỉ bắt ở tab đang bật công tắc; tab khác không bị bắt. Dữ liệu lưu trong phiên Chrome (tắt **Keep log in this Chrome session** trong Settings thì chỉ giữ bộ nhớ), không gửi đi đâu, addon không tự phát lại request.

## Che dữ liệu

- **Luôn che**: token, Authorization, cookie, mật khẩu (`password`, `userPwd`, `matKhau`…), secret, OTP — không có nút tắt phần này.
- **Mask personal data** trong Settings (mặc định bật, tắt được): CCCD/CMND, số điện thoại, email, ngày sinh, họ tên, địa chỉ, mã BHXH/BHYT, lương, tài khoản ngân hàng.
- Lưu ý: mã bệnh nhân/mã hồ sơ hoặc CCCD/số điện thoại nằm trong chuỗi tự do có thể chưa che hết nếu tên trường không khớp mẫu. Trước khi dán capture vào chat, rà lại bản copy trên máy và chỉ test trên bệnh nhân TEST.
- Body quá lớn bị cắt bớt và ghi rõ đã cắt; response nhị phân (ảnh, PDF, file) chỉ ghi loại và dung lượng.

## Cách dùng

1. Mở trang cần thao tác, bấm icon **Bắt API** trên thanh công cụ để mở Side Panel bên phải. Panel hiện badge **● IDLE** khi chưa bắt.
2. Bật công tắc **Capture active** (badge chuyển **● LIVE**, đồng hồ bắt đầu chạy) rồi thao tác như bình thường. Bật giữa chừng vẫn được: addon tự gắn vào tab đang mở, không load lại trang, chỉ ghi API từ lúc bật. Muốn bắt cả request lúc trang vừa mở, vào **Settings** (icon bánh răng) bấm **Reload tab & capture**.
3. Trước thao tác quan trọng (bấm Lưu, bấm Xóa…), vào **Settings**, gõ tên mốc ở mục **Marker** rồi bấm **Add marker** để biết request nào chạy sau thao tác đó.
4. Xem danh sách ở **Request log**: lọc bằng chip **All/Fetch/XHR/WebSocket**, ô tìm kiếm (phím tắt `/`), hoặc lọc Method/Status trong Settings. Bảng hiện Method/Endpoint/Type/Status/Time, 4 thẻ thống kê **Total requests/Successful/Failed/Avg. response** ở trên.
5. Bấm một dòng request trong Side Panel để xem **Request Inspector** với 4 tab **Response/Headers/Payload/Timing**; JSON có số dòng và nút **Copy**. Footer Side Panel có **Copy URL** và **Export HAR**; cần file JSON thì **Settings → Export Markdown/Copy JSON** hoặc nút **Export JSON** khi mở bản expanded bằng icon panel ở header.
6. Xong thì tắt công tắc. Gửi cho Trợ lý nhà: vào **Settings** bấm **Copy all (Markdown)** rồi dán vào chat (nhớ rà dữ liệu nhạy cảm trước khi dán). Cần file thì **Export HAR** ở footer Side Panel, hoặc **Export Markdown/Copy cURL/Copy JSON** trong Settings.
7. Muốn bắt đợt mới: **Settings → Refresh & capture new** — addon hỏi xác nhận, xóa request cũ, tải lại tab và bắt lại từ đầu. **Clear** ở thẻ Capture chỉ xóa danh sách của tab hiện tại.

Số trên icon addon là số request đã bắt của tab đó khi đang bắt. Dòng phiên bản nằm cuối Settings.

## Cài đặt (bản test, Load unpacked)

1. Tải ZIP theo trình duyệt ở link cố định phía trên, giải nén ra một thư mục cố định (đừng xóa thư mục này sau khi cài).
2. Mở `chrome://extensions` (Edge: `edge://extensions`, Cốc Cốc: `coccoc://extensions`).
3. Bật **Developer mode** (Chế độ nhà phát triển).
4. Bấm **Load unpacked** (Tải tiện ích đã giải nén), chọn đúng thư mục `VDH-API-Capture` chứa file `manifest.json`.
5. Ghim **VDH API Capture** ra thanh công cụ cho dễ bấm.
6. Mở trang cần bắt API, bấm icon addon, bật công tắc **Capture active** là bắt ngay trên tab đang mở, không cần tải lại trang.

Cập nhật bản mới: giải nén đè lên đúng thư mục cũ, vào trang tiện ích bấm **Reload** ở thẻ VDH API Capture, rồi tải lại tab đang thao tác.

## Giới hạn đã biết (0.9-test)

- Không bắt request của trang hệ thống trình duyệt (`chrome://…`), Chrome Web Store và trình xem PDF. WebSocket đã mở trước khi bật bắt không ghi lại được sự kiện cũ.
- Request chạy trước khi bật công tắc không được ghi; dùng **Reload tab & capture** hoặc **Refresh & capture new** để bắt từ đầu trang.
- Danh sách tối đa 500 request/tab, quá thì bỏ request cũ nhất và panel báo số đã bỏ ở dòng đếm Request log.
- Chưa nghiệm thu đầy đủ trên Chrome/HIS thật; mới kiểm chứng bằng test tự động dữ liệu giả.

## Kiểm thử

```text
node tests/run-tests.mjs
```

15 test: lọc/chip loại/thống kê/cURL/HAR/xuất Markdown, manifest không popup, icon mở Side Panel + nhãn Figma, hook fetch/XHR/sendBeacon/WebSocket, che token/mật khẩu/CCCD, lỗi mạng, tắt che dữ liệu cá nhân. Mã nguồn giữ vanilla JS Manifest V3, không CDN, không cần bước build.
