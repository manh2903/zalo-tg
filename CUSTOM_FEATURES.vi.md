# Chức năng custom: Auto Reply, AI Reply, Alert Webhook

Tài liệu này mô tả các chức năng được thêm riêng trên nhánh `manh-custom`.

## 1. Auto Reply theo keyword

Auto Reply dùng rule cố định: nếu tin nhắn Zalo chứa keyword thì bot trả lời bằng nội dung đã cấu hình.

Lệnh Telegram:

```text
/auto on
/auto off
/auto status
/auto list
/auto add keyword1, keyword2 => nội dung trả lời
/auto del <id>
/auto clear
```

Ví dụ:

```text
/auto add Xin chào, Hello, Hi => Chào bạn, mình có thể giúp gì?
/auto add giá, bao nhiêu => Bạn gửi giúp mình sản phẩm cần hỏi giá nhé.
```

Ghi chú:

- Một rule có thể có nhiều keyword, phân tách bằng dấu phẩy.
- Match không phân biệt hoa thường và bỏ dấu tiếng Việt.
- Rule lưu tại `data/auto-replies.json`.
- Nếu Auto Reply tắt bằng `/auto off`, rule vẫn còn nhưng không chạy.

## 2. AI Reply

AI Reply dùng API dạng OpenAI-compatible, có thể dùng OpenAI, DeepSeek, OpenRouter, Groq, LM Studio hoặc endpoint tương thích.

Cấu hình `.env`:

```env
AI_ENABLED=1
AI_API_KEY=your_api_key
AI_BASE_URL=https://api.deepseek.com
AI_MODEL=deepseek-v4-pro
AI_SYSTEM_PROMPT=Ban la tro ly cham soc khach hang. Tra loi ngan gon, lich su, dung ngon ngu cua khach.
AI_MAX_TOKENS=300
AI_TIMEOUT_MS=15000
```

Lệnh Telegram:

```text
/ai
/ai on
/ai off
/ai dm on
/ai dm off
```

Logic hoạt động:

```text
Zalo group:
1. Nếu match /auto keyword => trả lời rule.
2. Nếu không match và user @bot trực tiếp => gọi AI.
3. Nếu không @bot => im lặng.

Zalo DM:
1. Nếu match /auto keyword => trả lời rule.
2. Nếu không match và đã bật /ai dm on => gọi AI.
3. Nếu chưa bật /ai dm on => im lặng.
```

Ghi chú:

- `/ai on` bật AI tổng.
- `/ai dm on` chỉ bật AI fallback cho chat Zalo 1-1.
- Trạng thái runtime lưu tại `data/ai-settings.json`.
- API key/model/base URL vẫn lấy từ `.env`, cần restart bot sau khi sửa `.env`.
- Với DeepSeek, nên dùng:

```env
AI_BASE_URL=https://api.deepseek.com
AI_MODEL=deepseek-v4-pro
```

## 3. Alert Webhook sang Zalo

Alert Webhook cho phép hệ thống ngoài như Grafana gọi HTTP webhook vào bridge, sau đó bridge gửi alert thẳng sang Zalo chat/group theo `topicId`.

Cấu hình `.env`:

```env
WEBHOOK_ENABLED=1
WEBHOOK_PORT=3099
WEBHOOK_SECRET=dat_secret_tu_dat
WEBHOOK_TOPIC_ID=11
```

Các biến `GRAFANA_*` cũ vẫn được hỗ trợ fallback, nhưng nên dùng `WEBHOOK_*` cho cấu hình mới.

Các URL hỗ trợ:

```text
http://SERVER_IP:3099/grafana/alert/11?secret=dat_secret_tu_dat
http://SERVER_IP:3099/webhook/alert/11?secret=dat_secret_tu_dat
http://SERVER_IP:3099/alert/11?secret=dat_secret_tu_dat
```

Hoặc dùng query `topicId`:

```text
http://SERVER_IP:3099/webhook/alert?topicId=11&secret=dat_secret_tu_dat
```

Payload đơn giản:

```json
{
  "title": "Server down",
  "message": "CPU unreachable",
  "status": "firing",
  "url": "https://example.com"
}
```

Payload gửi text trực tiếp:

```json
{
  "text": "Alert: server down"
}
```

Payload gửi kèm ảnh:

```json
{
  "text": "CPU cao - ảnh panel Grafana",
  "imageUrl": "https://example.com/rendered-panel.png"
}
```

Payload gửi nhiều ảnh, tối đa 5 ảnh/lần:

```json
{
  "text": "Tổng hợp cảnh báo",
  "imageUrls": [
    "https://example.com/panel-1.png",
    "https://example.com/panel-2.png"
  ]
}
```

Payload gửi kèm video:

```json
{
  "text": "Cảnh báo có video đính kèm",
  "videoUrl": "https://example.com/clip.mp4"
}
```

Payload gửi nhiều video, tối đa 3 video/lần và tổng ảnh + video tối đa 5 file/lần:

```json
{
  "text": "Video giám sát",
  "videoUrls": [
    "https://example.com/cam-1.mp4",
    "https://example.com/cam-2.mp4"
  ]
}
```

Payload gửi kèm file:

```json
{
  "text": "Log lỗi mới",
  "fileUrl": "https://example.com/error.log"
}
```

Payload gửi nhiều file, tổng tất cả ảnh + video + file tối đa 5 file/lần:

```json
{
  "text": "Báo cáo định kỳ",
  "fileUrls": [
    "https://example.com/report.pdf",
    "https://example.com/error.log"
  ]
}
```

Grafana Contact Point:

```text
Type: Webhook
URL: http://SERVER_IP:3099/webhook/alert/11?secret=dat_secret_tu_dat
HTTP Method: POST
```

Ghi chú:

- `WEBHOOK_SECRET` là chuỗi tự đặt trong `.env`.
- Nếu không set secret, webhook không kiểm tra xác thực.
- Nên luôn đặt secret nếu port webhook public ra ngoài.
- `topicId` lấy từ `data/topics.json`.
- Bridge gửi thẳng sang Zalo bằng Zalo API, không phụ thuộc Telegram topic message.
- Nếu có `imageUrl`, `imageUrls`, `videoUrl`, `videoUrls`, `fileUrl` hoặc `fileUrls`, bridge tải media/file về temp rồi gửi kèm sang Zalo.
- Nếu tải media lỗi, bridge vẫn gửi phần text để không mất alert.
- Khi chạy thành công sẽ có log:

```text
[AlertWebhook] Listening on port 3099
[AlertWebhook] Forwarded to Zalo ... via topic 11
```

## 4. Lưu ý vận hành

Sau khi sửa `.env` hoặc build code mới:

```bash
npm run build
sudo systemctl restart zalo-tg
```

Kiểm tra log:

```bash
sudo journalctl -u zalo-tg -f
```

Nếu chạy local:

```bash
npm run build
npm start
```

## 5. Workflow Git khuyến nghị

Nhánh `main` dùng để pull code upstream.

Nhánh `manh-custom` dùng để giữ các chức năng custom.

Khi upstream có bản mới:

```bash
git switch main
git pull --no-rebase origin main
git switch manh-custom
git merge main
npm run build
```

Nếu đang có thay đổi chưa commit trên `manh-custom`, stash trước khi chuyển nhánh:

```bash
git stash push -u -m before-upstream-update
git switch main
git pull --no-rebase origin main
git switch manh-custom
git merge main
git stash pop
npm run build
```
