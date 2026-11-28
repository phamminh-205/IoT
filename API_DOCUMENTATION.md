# TÀI LIỆU KỸ THUẬT REST API - IOT SMART MONITOR

> **Hệ thống giám sát vi khí hậu & điều khiển thiết bị thông minh qua ESP32 WROOM-32**
> **Tác giả:** Phạm Quang Minh
> **Cơ chế xác thực:** JSON Web Token (JWT) Bearer Token
> **Phiên bản tài liệu:** 2.0.0
> **Tệp Postman đính kèm:** `IoT_Smart_Monitor.postman_collection.json`

---

## 1. TỔNG QUAN HỆ THỐNG

Hệ thống **IoT Smart Monitor** cung cấp bộ giao diện lập trình ứng dụng RESTful API kết hợp MQTT Broker và WebSocket (Socket.io) phục vụ thu thập dữ liệu cảm biến môi trường (Nhiệt độ, Độ ẩm, Ánh sáng, Độ bụi PM2.5) và điều khiển các thiết bị chấp hành (4 Đèn LED).

### 1.1 Thông số kết nối Backend

- **Base URL:** `http://localhost:5000`
- **Prefix API:** `/api`
- **Tài liệu trực quan & Tải Postman JSON:** `http://localhost:5000/api-docs`
- **Đường dẫn tải Postman Collection:** `http://localhost:5000/api-docs/postman`
- **Realtime WebSocket:** `ws://localhost:5000`
- **Cơ sở dữ liệu:** SQLite 3 (`backend/database/iot.db`)

---

## 2. QUY CHUẨN ĐỊNH DANH CỐ ĐỊNH (FIXED IDENTIFIERS)

Theo yêu cầu chuẩn hóa cấu hình hệ thống, toàn bộ ID của các cảm biến và thiết bị được thiết lập cố định (chuỗi ký tự đặc trưng, không sử dụng số thứ tự tăng dần tự động):

### 2.1 Cảm biến (Sensors)

| ID Cố định         | Tên cảm biến        | Loại cảm biến | Đơn vị đo | Dải giá trị tiêu chuẩn |
| :-------------------- | :--------------------- | :--------------- | :------------ | :-------------------------- |
| **`TEM01`**   | Cảm biến nhiệt độ | `TEMPERATURE`  | `°C`       | 0 - 50 °C                  |
| **`MOIS01`**  | Cảm biến độ ẩm    | `HUMIDITY`     | `%`         | 20 - 90 %                   |
| **`LIGHT01`** | Cảm biến ánh sáng  | `LIGHT`        | `LUX`       | 0 - 800 LUX (từ ADC 4095)  |
| **`DUST01`**  | Cảm biến độ bụi    | `DUST`         | `µg/m³`     | 0 - 100 µg/m³              |

### 2.2 Thiết bị chấp hành (Devices)

| ID Cố định      | Mã thiết bị (Code) | Tên thiết bị | Loại (Type) | Chân GPIO ESP32 | Lệnh hỗ trợ   |
| :----------------- | :-------------------- | :-------------- | :----------- | :--------------- | :--------------- |
| **`LED1`** | `LED1`              | Đèn 1         | `light`    | GPIO 21          | `ON` / `OFF` |
| **`LED2`** | `LED2`              | Đèn 2         | `light`    | GPIO 19          | `ON` / `OFF` |
| **`LED3`** | `LED3`              | Đèn 3         | `light`    | GPIO 18          | `ON` / `OFF` |
| **`LED4`** | `LED4`              | Đèn 4         | `light`    | GPIO 23          | `ON` / `OFF` |

---

## 3. CƠ CHẾ XÁC THỰC & PHÂN QUYỀN (JWT AUTHORIZATION)

### 3.1 Quy trình xác thực

1. Client gửi yêu cầu đăng nhập bằng `POST /api/auth/login` với `username` và `password`.
2. Backend xác thực thông tin tài khoản qua mật khẩu mã hóa **Bcrypt** trong database.
3. Nếu hợp lệ, Backend cấp phát một mã **JSON Web Token (JWT)** có thời hạn hiệu lực **24 giờ**.
4. Với mọi API dữ liệu nghiệp vụ (`/api/devices`, `/api/sensors`, `/api/actions`, `/api/stats`, `/api/user`), Client **BẮT BUỘC** đính kèm token trong Header:
   ```http
   Authorization: Bearer <your_jwt_token_here>
   ```
5. Nếu không truyền Token hoặc Token sai/hết hạn, hệ thống trả về mã lỗi `401 Unauthorized` hoặc `403 Forbidden`.

### 3.2 Tài khoản mặc định hệ thống

- **Tên đăng nhập (Username):** `admin`
- **Mật khẩu (Password):** `admin123` (hoặc `123456`)

---

## 4. CHI TIẾT CÁC ENDPOINT REST API

### 4.1 NHÓM API XÁC THỰC (AUTHENTICATION)

#### `POST /api/auth/login` - Đăng nhập hệ thống & Lấy Token

- **Phân quyền:** Công khai (Public - Không cần Token)
- **Content-Type:** `application/json`
- **Request Body:**
  ```json
  {
    "username": "admin",
    "password": "admin123"
  }
  ```
- **Phản hồi thành công (`200 OK`):**
  ```json
  {
    "success": true,
    "message": "Đăng nhập thành công",
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "user": {
      "id": 1,
      "username": "admin",
      "name": "Phạm Quang Minh",
      "email": "minh1906.tb@gmail.com",
      "phone": "0337883566",
      "avatar": "/avatar.png"
    }
  }
  ```
- **Phản hồi lỗi (`401 Unauthorized`):**
  ```json
  {
    "success": false,
    "message": "Tài khoản hoặc mật khẩu không chính xác"
  }
  ```
- **Ví dụ cURL:**
  ```bash
  curl -X POST http://localhost:5000/api/auth/login \
    -H "Content-Type: application/json" \
    -d '{"username": "admin", "password": "admin123"}'
  ```

---

#### `GET /api/auth/me` - Lấy thông tin tài khoản đang đăng nhập

- **Phân quyền:** Yêu cầu Token (`Authorization: Bearer <token>`)
- **Headers:** `Authorization: Bearer {{authToken}}`
- **Phản hồi thành công (`200 OK`):**
  ```json
  {
    "success": true,
    "user": {
      "id": 1,
      "username": "admin",
      "name": "Phạm Quang Minh",
      "email": "minh1906.tb@gmail.com",
      "phone": "0337883566",
      "avatar": "/avatar.png",
      "github": "https://github.com/phamminh-205",
      "figma": "https://www.figma.com/design/MDQCtYqTHqcLJ2mG6eJQtH/IoT?node-id=0-1&p=f&t=kA9Gj1ZePaphSEzR-0",
      "pdf": "https://example.com/bao-cao-bai-tap-lon-iot.pdf",
      "api": "http://localhost:5000/api-docs"
    }
  }
  ```

---

#### `POST /api/auth/logout` - Đăng xuất tài khoản

- **Phân quyền:** Yêu cầu Token (`Authorization: Bearer <token>`)
- **Headers:** `Authorization: Bearer {{authToken}}`
- **Phản hồi thành công (`200 OK`):**
  ```json
  {
    "success": true,
    "message": "Đăng xuất thành công"
  }
  ```

---

### 4.2 NHÓM API QUẢN LÝ THIẾT BỊ (DEVICES)

#### `GET /api/devices` - Lấy danh sách thiết bị

- **Phân quyền:** Yêu cầu Token (`Authorization: Bearer <token>`)
- **Headers:** `Authorization: Bearer {{authToken}}`
- **Phản hồi thành công (`200 OK`):**
  ```json
  {
    "success": true,
    "count": 4,
    "data": [
      {
        "id": 1,
        "name": "Đèn 1",
        "code": "LED1",
        "type": "light",
        "state": true,
        "status": "ON",
        "lastSeen": "2026-11-08T21:40:00"
      },
      {
        "id": 2,
        "name": "Đèn 2",
        "code": "LED2",
        "type": "light",
        "state": false,
        "status": "OFF",
        "lastSeen": "2026-11-08T21:40:00"
      },
      {
        "id": 3,
        "name": "Đèn 3",
        "code": "LED3",
        "type": "light",
        "state": false,
        "status": "OFF",
        "lastSeen": "2026-11-08T21:40:00"
      },
      {
        "id": 4,
        "name": "Đèn 4",
        "code": "LED4",
        "type": "light",
        "state": false,
        "status": "OFF",
        "lastSeen": "2026-11-08T21:40:00"
      }
    ]
  }
  ```

---

#### `GET /api/devices/:id` - Lấy thông tin chi tiết một thiết bị

- **Phân quyền:** Yêu cầu Token (`Authorization: Bearer <token>`)
- **Path Params:** `id` (1, 2, hoặc 3)
- **Phản hồi thành công (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "id": 1,
      "name": "Đèn 1",
      "code": "LED1",
      "type": "light",
      "state": true,
      "status": "ON",
      "lastSeen": "2026-11-08T21:40:00"
    }
  }
  ```

---

#### `POST /api/devices/:id/commands` - Bật/Tắt thiết bị (Gửi lệnh MQTT)

- **Phân quyền:** Yêu cầu Token (`Authorization: Bearer <token>`)
- **Path Params:** `id` (1, 2, hoặc 3)
- **Headers:**
  - `Authorization: Bearer {{authToken}}`
  - `Content-Type: application/json`
- **Request Body:**
  ```json
  {
    "action": "ON"
  }
  ```

  *(Giá trị `action` nhận `"ON"` hoặc `"OFF"`. Nếu không truyền, hệ thống tự động đảo trạng thái hiện tại).*
- **Phản hồi thành công (`200 OK`):**
  ```json
  {
    "success": true,
    "message": "Đã gửi lệnh ON tới thiết bị",
    "commandId": 35,
    "action": "ON"
  }
  ```
- **Ví dụ cURL:**
  ```bash
  curl -X POST http://localhost:5000/api/devices/1/commands \
    -H "Authorization: Bearer $AUTH_TOKEN" \
    -H "Content-Type: application/json" \
    -d '{"action": "ON"}'
  ```

---

### 4.3 NHÓM API CẢM BIẾN & DỮ LIỆU ĐO (SENSORS)

#### `GET /api/sensors` - Lấy danh mục các cảm biến

- **Phân quyền:** Yêu cầu Token (`Authorization: Bearer <token>`)
- **Phản hồi thành công (`200 OK`):**
  ```json
  {
    "success": true,
    "count": 3,
    "data": [
      {
        "id": 1,
        "sensor_code": "TEM01",
        "sensor_name": "Cảm biến nhiệt độ",
        "sensor_type": "TEMPERATURE",
        "unit": "°C"
      },
      {
        "id": 2,
        "sensor_code": "MOIS01",
        "sensor_name": "Cảm biến độ ẩm",
        "sensor_type": "HUMIDITY",
        "unit": "%"
      },
      {
        "id": 3,
        "sensor_code": "LIGHT01",
        "sensor_name": "Cảm biến ánh sáng",
        "sensor_type": "LIGHT",
        "unit": "LUX"
      }
    ]
  }
  ```

---

#### `GET /api/sensors/data` - Lọc và tìm kiếm dữ liệu đo cảm biến

- **Phân quyền:** Yêu cầu Token (`Authorization: Bearer <token>`)
- **Query Parameters:**
  - `page`: Số trang (mặc định: `1`)
  - `pageSize`: Số bản ghi mỗi trang (mặc định: `10`)
  - `sensor_name`: Tìm theo tên cảm biến (ví dụ: `nhiệt độ`)
  - `sensor_type`: Lọc theo loại cảm biến (`TEMPERATURE`, `HUMIDITY`, `LIGHT`)
  - `value`: Tìm kiếm theo giá trị đo
  - `time`: Lọc theo mốc thời gian (chuỗi ngày giờ `YYYY-MM-DDTHH:mm:ss`)
  - `from` / `to`: Lọc theo khoảng thời gian
- **Lưu ý ID:** Trường `id` và `sensorId` được gán cố định theo loại cảm biến:
  - Nhiệt độ -> `TEM01`
  - Độ ẩm -> `MOIS01`
  - Ánh sáng -> `LIGHT01`
- **Phản hồi thành công (`200 OK`):**
  ```json
  {
    "success": true,
    "total": 1250,
    "page": 1,
    "pageSize": 10,
    "totalPages": 125,
    "data": [
      {
        "id": "TEM01",
        "sensorId": "TEM01",
        "recordId": 1250,
        "name": "Cảm biến nhiệt độ",
        "type": "TEMPERATURE",
        "value": 31.4,
        "unit": "°C",
        "time": "2026-11-08T21:40:00"
      },
      {
        "id": "MOIS01",
        "sensorId": "MOIS01",
        "recordId": 1249,
        "name": "Cảm biến độ ẩm",
        "type": "HUMIDITY",
        "value": 62,
        "unit": "%",
        "time": "2026-11-08T21:40:00"
      },
      {
        "id": "LIGHT01",
        "sensorId": "LIGHT01",
        "recordId": 1248,
        "name": "Cảm biến ánh sáng",
        "type": "LIGHT",
        "value": 520,
        "unit": "LUX",
        "time": "2026-11-08T21:40:00"
      }
    ]
  }
  ```

---

#### `GET /api/sensors/chart` - Dữ liệu chuỗi thời gian vẽ biểu đồ Dashboard

- **Phân quyền:** Yêu cầu Token (`Authorization: Bearer <token>`)
- **Query Parameters:** `limit` (mặc định: `12`)
- **Phản hồi thành công (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "temps": [
        { "value": 30.5, "time": "2026-11-08T21:30:00" },
        { "value": 31.4, "time": "2026-11-08T21:35:00" }
      ],
      "hums": [
        { "value": 65, "time": "2026-11-08T21:30:00" },
        { "value": 62, "time": "2026-11-08T21:35:00" }
      ],
      "lights": [
        { "value": 480, "time": "2026-11-08T21:30:00" },
        { "value": 520, "time": "2026-11-08T21:35:00" }
      ]
    }
  }
  ```

---

### 4.4 NHÓM API THỐNG KÊ & LỊCH SỬ THAO TÁC

#### `GET /api/stats` - Số liệu 4 thẻ thống kê đầu Dashboard

- **Phân quyền:** Yêu cầu Token (`Authorization: Bearer <token>`)
- **Phản hồi thành công (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "totalDevices": 3,
      "avgTemp": 31.4,
      "avgHumidity": 62,
      "avgLight": 520
    }
  }
  ```

---

#### `GET /api/actions` - Lọc & tìm kiếm lịch sử thao tác bật/tắt thiết bị

- **Phân quyền:** Yêu cầu Token (`Authorization: Bearer <token>`)
- **Query Parameters:**
  - `page`: Số trang (mặc định: `1`)
  - `pageSize`: Số bản ghi mỗi trang (mặc định: `10`)
  - `deviceName`: Tên thiết bị (`Đèn 1`, `Đèn 2`, `Đèn 3`)
  - `action`: Thao tác thực hiện (`ON`, `OFF`)
  - `status`: Trạng thái thực thi (`ON`, `OFF`, `LOADING`, `FAILED`)
  - `time`: Tìm theo mốc thời gian
- **Lưu ý ID:** Trường `id` và `deviceId` được định danh cố định theo thiết bị:
  - Đèn 1 -> `LED1`
  - Đèn 2 -> `LED2`
  - Đèn 3 -> `LED3`
- **Phản hồi thành công (`200 OK`):**
  ```json
  {
    "success": true,
    "total": 45,
    "page": 1,
    "pageSize": 10,
    "totalPages": 5,
    "data": [
      {
        "id": "LED1",
        "deviceId": "LED1",
        "recordId": 45,
        "deviceName": "Đèn 1",
        "action": "ON",
        "status": "ON",
        "onTime": "2026-11-08T21:40:00",
        "responseTime": "2026-11-08T21:40:01"
      },
      {
        "id": "LED2",
        "deviceId": "LED2",
        "recordId": 44,
        "deviceName": "Đèn 2",
        "action": "OFF",
        "status": "OFF",
        "onTime": "2026-11-08T21:30:00",
        "responseTime": "2026-11-08T21:30:01"
      }
    ]
  }
  ```

---

### 4.5 NHÓM API HỒ SƠ NGƯỜI DÙNG (USER PROFILE)

#### `GET /api/user/profile` - Lấy thông tin cá nhân

- **Phân quyền:** Yêu cầu Token (`Authorization: Bearer <token>`)
- **Phản hồi thành công (`200 OK`):**
  ```json
  {
    "success": true,
    "data": {
      "id": 1,
      "username": "admin",
      "name": "Phạm Quang Minh",
      "email": "minh1906.tb@gmail.com",
      "phone": "0337883566",
      "avatar": "/avatar.png",
      "github": "https://github.com/phamminh-205",
      "figma": "https://www.figma.com/design/MDQCtYqTHqcLJ2mG6eJQtH/IoT?node-id=0-1&p=f&t=kA9Gj1ZePaphSEzR-0",
      "pdf": "https://example.com/bao-cao-bai-tap-lon-iot.pdf",
      "api": "http://localhost:5000/api-docs"
    }
  }
  ```

---

#### `PUT /api/user/profile` - Cập nhật thông tin cá nhân

- **Phân quyền:** Yêu cầu Token (`Authorization: Bearer <token>`)
- **Headers:**
  - `Authorization: Bearer {{authToken}}`
  - `Content-Type: application/json`
- **Request Body:**
  ```json
  {
    "name": "Phạm Quang Minh",
    "email": "minh1906.tb@gmail.com",
    "phone": "0337883566",
    "github": "https://github.com/phamminh-205",
    "figma": "https://www.figma.com/design/MDQCtYqTHqcLJ2mG6eJQtH/IoT?node-id=0-1&p=f&t=kA9Gj1ZePaphSEzR-0",
    "pdf": "https://example.com/bao-cao-bai-tap-lon-iot.pdf",
    "api": "http://localhost:5000/api-docs"
  }
  ```
- **Phản hồi thành công (`200 OK`):**
  ```json
  {
    "success": true,
    "message": "Cập nhật thông tin thành công",
    "data": { ... }
  }
  ```

---

## 5. HƯỚNG DẪN CHẠY TRÊN POSTMAN

Tệp Collection đầy đủ đã được đóng gói chuẩn **Postman Collection v2.1.0** tại:
👉 `IoT_Smart_Monitor.postman_collection.json`

### 5.1 Các bước thực hiện

1. **Khởi động Backend:**
   ```bash
   npm run backend
   # hoặc: cd backend && npm start
   ```
2. **Import tệp vào Postman:**
   - Mở ứng dụng Postman.
   - Chọn nút **Import** ở góc trên cùng bên trái.
   - Kéo thả tệp `IoT_Smart_Monitor.postman_collection.json` (hoặc nhấn Choose Files).
   - Nhấn **Import**.
3. **Cơ chế tự động lưu Token (Auto Auth Script):**
   - Mở thư mục `01. Xác thực (Authentication)`.
   - Chạy request `1.1 Đăng nhập lấy JWT Token (POST /api/auth/login)`.
   - Đoạn mã kiểm thử (Tests script) sẽ tự động lưu chuỗi JWT token trả về vào biến collection `{{authToken}}`:
     ```javascript
     var json = pm.response.json();
     if (json.token) {
         pm.collectionVariables.set("authToken", json.token);
     }
     ```
4. **Kiểm thử các Endpoint còn lại:**
   - Tất cả các request trong các thư mục `02. Quản lý Thiết bị`, `03. Cảm biến`, `04. Lịch sử & Thống kê`, `05. Hồ sơ Người dùng` đều tự động kế thừa cấu hình Authorization kiểu `Bearer Token` từ cấp độ Collection.
   - Bạn chỉ cần nhấn **Send** trên từng request mà không cần copy paste thủ công mã token!
5. **Chạy toàn bộ kiểm thử tự động (Collection Runner):**
   - Chuột phải vào Collection **IoT Smart Monitor API Collection** -> chọn **Run collection**.
   - Nhấn nút **Run IoT Smart Monitor API Collection**.
   - Postman sẽ chạy tự động toàn bộ 18 test cases và hiển thị kết quả màu xanh `PASSED` cho tất cả các bài kiểm tra.

---

## 6. MÃ LỖI HTTP TIÊU CHUẨN (ERROR CODES)

| Mã HTTP                                | Ý nghĩa                 | Mô tả                                                                                |
| :-------------------------------------- | :------------------------ | :------------------------------------------------------------------------------------- |
| **`200 OK`**                    | Thành công              | Yêu cầu xử lý thành công và trả về dữ liệu                                  |
| **`400 Bad Request`**           | Dữ liệu không hợp lệ | Thiếu tham số hoặc dữ liệu body gửi lên không đúng định dạng              |
| **`401 Unauthorized`**          | Chưa xác thực          | Không gửi Header `Authorization: Bearer <token>` hoặc đăng nhập sai mật khẩu |
| **`403 Forbidden`**             | Bị từ chối             | Token JWT không hợp lệ hoặc đã hết hạn 24 giờ                                 |
| **`404 Not Found`**             | Không tìm thấy         | ID thiết bị, cảm biến hoặc tài nguyên không tồn tại                          |
| **`500 Internal Server Error`** | Lỗi máy chủ            | Lỗi xử lý cơ sở dữ liệu SQLite hoặc lỗi hệ thống backend                    |

---

*Tài liệu được cập nhật ngày 08/11/2026. Mọi thắc mắc xin liên hệ tác giả qua email: `minh1906.tb@gmail.com`.*
