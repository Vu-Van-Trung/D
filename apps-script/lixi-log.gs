/**
 * LOG LÌ XÌ -> GOOGLE SHEETS
 * Mỗi lần có người mở lì xì trên trang countdown, bảng tính thêm 1 dòng:
 * thời gian, tên (nếu mở bằng link ?ten=...), số tiền, lời chúc, mở từ đâu, lần thứ mấy...
 *
 * CÁCH CÀI (làm 1 lần, khoảng 5 phút, dùng tài khoản Google của bạn):
 *  1. Mở https://sheets.new để tạo bảng tính mới, đặt tên ví dụ "Log lì xì Tết 2027".
 *  2. Tệp > Cài đặt > Múi giờ: chọn (GMT+07:00) Bangkok/Hà Nội/Jakarta > Lưu.
 *  3. Tiện ích mở rộng (Extensions) > Apps Script.
 *  4. Xóa hết code mẫu, dán TOÀN BỘ file này vào, bấm Lưu (Ctrl+S).
 *  5. Triển khai (Deploy) > Tùy chọn triển khai mới (New deployment)
 *       - Bấm bánh răng > chọn "Ứng dụng web" (Web app)
 *       - Thực thi dưới dạng (Execute as): Tôi (Me)
 *       - Người có quyền truy cập (Who has access): Bất kỳ ai (Anyone)
 *     > Triển khai > Cấp quyền truy cập (chọn tài khoản của bạn > Advanced > Go to ... > Allow).
 *  6. Sao chép "URL ứng dụng web" (dạng https://script.google.com/macros/s/.../exec).
 *  7. Dán URL đó vào dòng  const LIXI_LOG_URL = '';  trong script.js, rồi đẩy lên GitHub.
 *
 * Sửa code này sau khi đã triển khai: Deploy > Manage deployments > bút chì > Version: New version > Deploy
 * (giữ nguyên URL cũ).
 */

const SHEET_NAME = 'Lì xì';
const HEADERS = ['Thời gian', 'Tên (?ten=)', 'Số tiền', 'Lời chúc', 'Mở từ', 'Lần thứ', 'Mã người xem', 'Thiết bị', 'Múi giờ'];
const MIN_AMOUNT = 5000;
const MAX_AMOUNT = 50000;
const STEP = 1000;

function doPost(e) {
  let data;
  try {
    data = JSON.parse(e.postData.contents);
  } catch (err) {
    return reply('bad json');
  }

  // Chỉ nhận dữ liệu đúng dạng trang gửi, để hạn chế người khác gửi dòng rác
  const amount = Number(data && data.amount);
  if (!data || data.type !== 'lixi' || !Number.isInteger(amount) ||
      amount < MIN_AMOUNT || amount > MAX_AMOUNT || amount % STEP !== 0) {
    return reply('ignored');
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = getSheet();
    sheet.appendRow([
      new Date(),
      clean(data.name, 50),
      amount,
      clean(data.wish, 120),
      clean(data.source, 20),
      Math.max(0, Math.min(100000, parseInt(data.count, 10) || 0)),
      clean(data.visitor, 20),
      clean(data.device, 20),
      clean(data.tz, 40)
    ]);
  } finally {
    lock.releaseLock();
  }
  return reply('ok');
}

// Mở URL /exec trên trình duyệt để kiểm tra web app còn chạy
function doGet() {
  return reply('Lì xì log đang chạy');
}

function getSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
    sheet.appendRow(HEADERS);
    sheet.getRange(1, 1, 1, HEADERS.length)
      .setFontWeight('bold').setBackground('#c0392b').setFontColor('#ffffff');
    sheet.setFrozenRows(1);
    sheet.getRange('A:A').setNumberFormat('dd/MM/yyyy HH:mm:ss');
    sheet.getRange('C:C').setNumberFormat('#,##0"đ"');
  }
  return sheet;
}

// Cắt ngắn chuỗi và chặn "công thức" (=, +, -, @) bị Sheets tự chạy
function clean(value, max) {
  let s = String(value == null ? '' : value).slice(0, max);
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return s;
}

function reply(text) {
  return ContentService.createTextOutput(text).setMimeType(ContentService.MimeType.TEXT);
}
