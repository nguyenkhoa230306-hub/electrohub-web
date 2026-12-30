# ElectroHub – Góc Học Tập Điện - Điện Tử

> **"Lưu tài liệu gọn gàng, ôn tập dễ dàng"**

**ElectroHub** là website học tập tĩnh (HTML5, CSS3, Vanilla JavaScript ES Modules) dành cho sinh viên ngành **Kỹ thuật Điện - Điện tử**, dùng để lưu trữ, tìm kiếm tiếng Việt không dấu, xem trước đa định dạng và đồng bộ tài liệu trực tiếp lên **GitHub Repository** thông qua **GitHub Contents API**, tương thích 100% với **GitHub Pages**.

---

## 1. Tính năng nổi bật

- **Giao diện hiện đại Sáng / Tối (Light & Dark Mode):** Tông màu chủ đạo **Trắng – Xanh dương đậm – Cam**, sử dụng phông chữ tiếng Việt **Be Vietnam Pro** và **JetBrains Mono** dễ đọc, responsive mượt trên điện thoại, máy tính bảng và máy tính để bàn.
- **Khởi tạo 8 phân vùng môn học trống:** Các học phần (*Cơ sở Điện tử Công suất, Mạch điện, Điện tử tương tự, Kỹ thuật số, Vi xử lý, Giải tích, Điều khiển tự động, Trường điện từ*) được để trống hoàn toàn (không kèm tài liệu mẫu) để chủ website tự quản lý học liệu thực tế.
- **Quyền quản trị độc quyền cho Chủ sở hữu (`nguyenkhoa230306-hub`):** Toàn bộ khu vực tải tài liệu lên, tạo/xóa phân vùng và sửa/xóa tài liệu đều bị ẩn và khóa đối với người xem thông thường. Chỉ khi chủ sở hữu bấm nút **`Chủ web`** ở góc phải trên và xác thực bằng **Fine-grained Personal Access Token** có quyền ghi của chính tài khoản `nguyenkhoa230306-hub` thì bảng quản trị mới mở khóa.
- **Bấm vào là Đọc trực tiếp trên Web (Không cần tải về máy):** Tập trung hỗ trợ gọn gàng các định dạng tài liệu học tập & văn phòng thông dụng (bấm thẳng vào tên tài liệu hoặc nút **Xem trên web**):
  - **PDF (`.pdf`)** — mở ngay trong khung đọc nhúng kèm chế độ Toàn màn hình
  - **Word (`.docx`)** — hiển thị tiêu đề, đoạn văn, in đậm/nghiêng/gạch chân, danh sách, bảng biểu và hình ảnh nhúng
  - **Excel & Bảng dữ liệu (`.xlsx`, `.csv`, `.tsv`)** — đọc trực tiếp bảng tính nhiều sheet ngay trên trình duyệt
  - **PowerPoint (`.pptx`)** — đọc trực tiếp nội dung và hình ảnh từng trang chiếu (slide)
  - **Hình ảnh (`.png`, `.jpg`, `.jpeg`, `.webp`, `.svg`, `.bmp`)** — phóng to, thu nhỏ và xoay ảnh 90°
  - **Văn bản & Ghi chú (`.txt`, `.md`)** — trình bày dạng trang giấy sạch sẽ, dễ đọc
- **Quản trị tài liệu qua GitHub Contents API:**
  - Kéo thả tệp để commit tự động vào `docs/[môn]/[tên-tệp]` và cập nhật `data/documents.json`.
  - Cảnh báo ngay khi tệp **lớn hơn 25 MB** hoặc **trùng tên tệp** trong thư mục môn học (yêu cầu xác nhận trước khi ghi đè).
  - Hỗ trợ **Chỉnh sửa** thông tin và **Xóa tài liệu** kèm hộp thoại xác nhận.
  - Có sẵn **Chế độ Giả lập API (Mock Test)** để kiểm thử toàn bộ luồng tải lên / sửa / xóa trên trình duyệt mà không cần dùng token thật.
- **Bảo mật nghiêm ngặt:**
  - Chỉ quản trị viên xác thực bằng **Fine-grained Personal Access Token** mới được tải lên, sửa, xóa.
  - Tuyệt đối không lưu token trong mã nguồn; chỉ lưu tạm trong `sessionStorage` của tab hiện tại và xóa sạch khi bấm **Đăng xuất** hoặc đóng tab.
  - Chống XSS toàn diện (`escapeHTML`, kiểm tra giao thức URL an toàn, parser Markdown/code không chèn raw HTML).

---

## 2. Cấu trúc thư mục dự án

```text
.
├── index.html                  # Giao diện trang chủ & các hộp thoại xem trước, sửa, xóa
├── .nojekyll                   # Đảm bảo GitHub Pages phục vụ nguyên vẹn mọi thư mục tĩnh
├── package.json                # Cấu hình chạy máy chủ tĩnh tiện lợi nếu dùng Node.js
├── README.md                   # Tài liệu hướng dẫn sử dụng và triển khai
├── assets/
│   ├── css/
│   │   └── styles.css          # Hệ thống biến màu Sáng/Tối, bố cục, hiệu ứng và responsive
│   ├── img/
│   │   ├── favicon.svg         # Biểu tượng tia sét & sóng điện tử
│   │   └── hero-illustration.svg # Minh họa máy hiện sóng, xung PWM, bo mạch MCU & sổ mạch RLC
│   └── js/
│       ├── app.js              # Điều phối giao diện, bộ lọc, tìm kiếm, sự kiện form
│       ├── github-api.js       # Tích hợp GitHub Contents API + Chế độ Giả lập (Mock API)
│       ├── preview.js          # Bộ đọc trực tiếp PDF, Word (.docx), Excel (.xlsx), Slide (.pptx), Ảnh & Văn bản
│       └── utils.js            # Chuẩn hóa tiếng Việt không dấu, Base64 UTF-8, chống XSS
├── data/
│   └── documents.json          # Danh mục metadata các tài liệu (kèm 10 tài liệu mẫu)
└── docs/                       # Thư mục lưu tệp tài liệu thực tế phân theo từng môn học
    ├── co-so-dien-tu-cong-suat/
    ├── mach-dien/
    ├── dien-tu-tuong-tu/
    ├── ky-thuat-so/
    ├── vi-xu-ly/
    ├── giai-tich/
    ├── dieu-khien-tu-dong/
    └── truong-dien-tu/
```

---

## 3. Cách chạy dự án trên máy cục bộ

Vì ứng dụng sử dụng ES Modules (`<script type="module">`) và tải tệp `data/documents.json` qua `fetch()`, bạn cần mở trang qua một máy chủ HTTP tĩnh thay vì nháy đúp mở trực tiếp giao thức `file://`.

### Cách 1: Dùng Node.js / npm (nếu máy đã cài Node.js)

```bash
npm install
npm start
```

Sau đó mở trình duyệt truy cập: `http://localhost:8000`

### Cách 2: Dùng Python (không cần cài thêm thư viện)

```bash
python -m http.server 8000
```

Sau đó mở trình duyệt truy cập: `http://localhost:8000`

### Cách 3: Dùng VS Code Live Server

1. Mở thư mục dự án bằng **Visual Studio Code**.
2. Cài tiện ích mở rộng **Live Server**.
3. Nhấp chuột phải vào `index.html` → chọn **Open with Live Server**.

---

## 4. Hướng dẫn tạo GitHub Fine-grained Personal Access Token

Để đảm bảo an toàn tối đa, bạn **chỉ tạo Fine-grained Token** giới hạn đúng **1 repository** và chỉ cấp duy nhất quyền **Contents (Read and write)**:

1. Đăng nhập vào GitHub → bấm ảnh đại diện góc phải trên → **Settings**.
2. Cuộn xuống cuối thanh bên trái, chọn **Developer settings**.
3. Chọn **Personal access tokens** → **Fine-grained tokens** → bấm **Generate new token**.
4. Điền thông tin token:
   - **Token name:** `ElectroHub-Docs-Admin`
   - **Expiration:** Nên đặt ngắn hạn (`7 days` hoặc `30 days`).
   - **Repository access:** Chọn **Only select repositories** → chọn **đúng 1 repository** chứa website học tập này (ví dụ: `username/electrohub-docs`).
5. Mở mục **Permissions** → **Repository permissions**:
   - Tìm dòng **Contents** → đổi từ *No access* sang **`Read and write`**.
   - Giữ tất cả các quyền khác ở trạng thái *No access* (`Metadata` sẽ tự động ở mức *Read-only* theo yêu cầu của GitHub).
6. Bấm **Generate token** và sao chép mã `github_pat_...` vừa hiển thị.

> **Lưu ý bảo mật quan trọng:**
> - **Tuyệt đối không** dán token vào bất kỳ tệp `.js`, `.html`, `.json` nào trong mã nguồn.
> - Chỉ dán token vào ô **Fine-grained Token** trong mục **Kết nối GitHub Repository** trên giao diện web khi cần tải tài liệu lên. Token chỉ nằm trong `sessionStorage` và sẽ tự mất khi bạn bấm **Đăng xuất** hoặc đóng tab trình duyệt.

---

## 5. Cấu hình Repository và bật GitHub Pages

### Bước 1: Đẩy mã nguồn lên GitHub

Khởi tạo Git và đẩy toàn bộ thư mục dự án lên một repository mới trên GitHub (ví dụ `electrohub-docs`, nhánh `main`):

```bash
git init
git add .
git commit -m "feat: khoi tao website hoc tap ElectroHub"
git branch -M main
git remote add origin https://github.com/<username>/<ten-repo>.git
git push -u origin main
```

### Bước 2: Bật GitHub Pages

1. Truy cập trang repository trên GitHub → chọn tab **Settings**.
2. Ở menu bên trái, chọn **Pages**.
3. Tại mục **Build and deployment**:
   - **Source:** Chọn `Deploy from a branch`.
   - **Branch:** Chọn nhánh `main` và thư mục `/ (root)` → bấm **Save**.
4. Chờ khoảng 1–2 phút để GitHub Pages xuất bản trang web tại địa chỉ:
   `https://<username>.github.io/<ten-repo>/`

### Bước 3: Sử dụng chức năng tải tài liệu lên

1. Mở địa chỉ website của bạn và cuộn xuống mục **Tải tài liệu lên GitHub**.
2. Ở khung bên trái (**Kết nối GitHub Repository**), nhập:
   - **Chủ sở hữu (Owner):** `<username>` của bạn
   - **Tên Repository:** `<ten-repo>`
   - **Nhánh làm việc:** `main`
   - **Fine-grained Token:** mã `github_pat_...` vừa tạo ở Mục 4
3. Bấm **Kết nối & Mở quyền Quản trị**.
4. Kéo thả tệp cần chia sẻ (nhỏ hơn 25 MB), chọn môn học, phân loại, nhập tiêu đề và mô tả rồi bấm **Đưa tài liệu lên GitHub**.
   - Tệp sẽ được commit tự động vào `docs/[môn]/[tên-tệp]`.
   - Danh mục `data/documents.json` sẽ được cập nhật tự động.
   - Sau khoảng 30–60 giây, GitHub Pages tự động cập nhật để mọi sinh viên truy cập đều thấy tài liệu mới.

---

## 6. Tùy chỉnh thông tin cá nhân

- Để đổi tên tác giả ở chân trang (`Thiết kế bởi ...`) hoặc email liên hệ, chỉnh sửa phần `<footer>` ở cuối tệp `index.html`.
- Để thêm môn học mới, bổ sung một phần tử vào mảng `SUBJECTS` trong tệp `assets/js/utils.js`.
