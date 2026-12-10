# 📋 Smart Task — Internal Task Tracker

**Smart Task** adalah aplikasi manajemen tugas internal berbasis web yang dirancang untuk mempermudah koordinasi antara **Manager** dan **Staff**. Aplikasi ini mendukung penugasan kolaboratif (*Multi-Assignee* / relasi *Many-to-Many*), pemantauan tenggat waktu (*deadline highlighting*), serta sinkronisasi status dan notifikasi secara **real-time** menggunakan WebSocket.

---

## ✨ Fitur Utama (MVP)

* **Autentikasi & Otorisasi Berbasis Role & Kepemilikan:**
  * Login & Register terproteksi **JWT (JSON Web Token)** dengan *hashing* password menggunakan `bcrypt`.
  * **Manager:** Dapat membuat/mengedit/menghapus *Project* dan *Task*, serta menugaskan banyak *Staff* sekaligus ke dalam satu tugas.
  * **Staff:** Hanya melihat tugas yang ditugaskan kepadanya dan hanya dapat memperbarui status tugas miliknya sendiri (`To Do` $\rightarrow$ `In Progress` $\rightarrow$ `Done`) yang divalidasi langsung di *middleware* backend.
* **Relasi Many-to-Many (Multi-Assignee):** Satu tugas dapat dikerjakan oleh lebih dari satu *Staff* secara bersamaan melalui tabel pivot `task_assignees`.
* **Update & Notifikasi Real-Time (Socket.IO):** Perubahan status tugas, pembuatan tugas baru, statistik dashboard, serta *badge* notifikasi lonceng ter-update otomatis di seluruh *client* yang aktif tanpa perlu *refresh* halaman.
* **Search, Filter & Pagination Server-Side:** Pencarian judul tugas, filter status, dan paginasi diproses langsung melalui query SQL di backend.
* **Highlight Deadline & UX States:** Penandaan visual otomatis untuk tugas yang mendekati tenggat waktu ($\le 2$ hari) maupun yang sudah melewati *due date* (*overdue*), dilengkapi *Skeleton Loading*, *Empty State*, *Error State*, dan *Optimistic UI Update*.

---

## 🛠️ Tech Stack

| Layer | Teknologi / Library |
| :--- | :--- |
| **Database** | MySQL (Relational Database dengan Connection Pool `mysql2`) |
| **Backend** | Node.js, Express.js |
| **Real-Time** | Socket.IO (WebSocket dengan Autentikasi JWT Handshake & Room) |
| **Frontend** | React.js (Vite) |
| **Styling & Ikon** | Tailwind CSS, Lucide React |
| **Tabel & Form** | TanStack Table (`@tanstack/react-table`), React Select (`react-select`) |
| **Utilitas & Keamanan** | `jsonwebtoken`, `bcrypt`, `validator`, `dompurify`, `dayjs`, `react-hot-toast` |

---

## 🗄️ Arsitektur & Skema Database (Relasi Many-to-Many)

Aplikasi ini menggunakan 4 tabel utama di MySQL dengan desain relasional yang ternormalisasi:

```text
+---------------+       1 : N       +---------------+
|   projects    |------------------>|     tasks     |
+---------------+                   +---------------+
| id (PK)       |                   | id (PK)       |
| name          |                   | project_id(FK)|
| description   |                   | title         |
| created_by(FK)|                   | description   |
| created_at    |                   | due_date      |
+---------------+                   | priority      |
                                    | status        |
+---------------+                   | created_by(FK)|
|     users     |                   +---------------+
+---------------+                           |
| id (PK)       |                           | N
| name          |       N : N               v
| email         |       via         +----------------+
| password_hash |------------------>| task_assignees | (Tabel Pivot)
| role          |                   +----------------+
+---------------+                   | task_id (PK,FK)|
                                    | user_id (PK,FK)|
                                    +----------------+
```

### Penjelasan Tabel Pivot (`task_assignees`)
* **Mengapa Menggunakan Tabel Pivot?** Dalam sistem kerja tim, satu tugas (*task*) sering kali dikerjakan oleh beberapa staf sekaligus, dan satu staf dapat memegang banyak tugas berbeda. Relasi *Many-to-Many* ($N:N$) tidak dapat ditampung hanya dengan satu kolom *Foreign Key* di tabel `tasks`.
* **Composite Primary Key `(task_id, user_id)`:** Mencegah duplikasi data di tingkat database sehingga seorang staf tidak mungkin ditugaskan dua kali pada tugas yang sama.
* **Referential Integrity (`ON DELETE CASCADE`):** Apabila sebuah tugas atau akun pengguna dihapus, baris relasi terkait di `task_assignees` otomatis ikut terhapus agar tidak menyisakan data yatim (*orphan records*).

---

## 📁 Struktur Direktori Proyek

```text
task-tracker-app/
├── backend/
│   ├── database/
│   │   └── schema.sql            # Skema DDL 4 tabel & dummy data awal
│   ├── src/
│   │   ├── config/               # Koneksi pool MySQL (db.js) & setup Socket.IO (socket.js)
│   │   ├── controllers/          # Logika endpoint (auth, project, task, user)
│   │   ├── middleware/           # Autentikasi JWT, RBAC role & Global Error Handler
│   │   ├── routes/               # Definisi rute API (/api/auth & /api)
│   │   ├── services/             # Helper query JOIN terpusat (taskService.js)
│   │   └── utils/                # Sanitasi input freetext (sanitizer.js)
│   ├── .env.example              # Template environment variables
│   ├── app.js                    # Entry point server Express & HTTP
│   └── package.json
└── frontend/
    ├── docs/screenshots/         # Dokumentasi tangkapan layar aplikasi
    ├── src/
    │   ├── components/           # Layout, ProtectedRoute, TaskForm, UXStates
    │   ├── pages/                # Login, Dashboard, Tasks, TaskDetail, ProjectDetail
    │   ├── services/             # Konfigurasi Axios Interceptor & Socket Client
    │   └── utils/                # Sanitasi input sisi client (DOMPurify)
    └── package.json
```

---

## 🚀 Cara Setup & Menjalankan di Lokal (Dari Nol)

### Prasyarat
* **Node.js** versi 18 LTS atau lebih baru
* **MySQL Server** (XAMPP / Laragon / MySQL Workbench)
* **Git**

### 1. Clone Repositori
```bash
git clone [https://github.com/](https://github.com/)<username-github-anda>/task-tracker-app.git
cd task-tracker-app
```

### 2. Setup Database MySQL
1. Buka MySQL client (phpMyAdmin, MySQL Workbench, atau terminal MySQL).
2. Buat database baru bernama `task_tracker_db`:
   ```sql
   CREATE DATABASE task_tracker_db;
   USE task_tracker_db;
   ```
3. Jalankan skrip SQL dari file `backend/database/schema.sql` untuk membuat tabel `users`, `projects`, `tasks`, dan `task_assignees`.

### 3. Setup & Jalankan Backend
```bash
cd backend
npm install
```
Buat file `.env` di dalam folder `backend/` (salin dari `.env.example`) dan sesuaikan kredensial MySQL Anda:
```env
PORT=3000
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=
DB_NAME=task_tracker_db
JWT_SECRET=rahasia_jwt_task_tracker_2026
```
Jalankan server backend:
```bash
node app.js
```
> Server berjalan di `http://localhost:3000` dengan Socket.IO aktif.

### 4. Setup & Jalankan Frontend
Buka terminal baru, masuk ke folder `frontend/`, lalu jalankan:
```bash
cd frontend
npm install
npm run dev
```
> Aplikasi frontend dapat diakses melalui browser di `http://localhost:5173`.

---

## ⚡ Panduan Demo Real-Time (Pengujian 2 Browser)

Untuk membuktikan fitur **WebSocket (Socket.IO)** berjalan secara instan tanpa *refresh* halaman, ikuti langkah berikut:

1. **Siapkan 2 Jendela Browser Berdampingan:**
   * **Browser 1 (Mode Normal):** Buka `http://localhost:5173` dan login menggunakan akun **Manager**.
   * **Browser 2 (Mode Incognito / Private Window):** Buka `http://localhost:5173` dan login menggunakan akun **Staff** (misalnya: *Andi Staff*).
2. **Skenario 1 — Penugasan Tugas Baru (`task:created` & `task:assigned`):**
   * Pada **Browser 1 (Manager)**, buka menu **Tasks** $\rightarrow$ klik **Buat Task Baru**.
   * Isi judul, pilih *Project*, tentukan *Due Date*, lalu pada kolom **Assign Staff** ketik dan pilih **2 orang Staff** (termasuk akun yang login di Browser 2), lalu klik **Simpan Tugas**.
   * **Hasil Real-Time:** Daftar tugas di layar Manager langsung bertambah, dan pada **Browser 2 (Staff)** ikon lonceng notifikasi di pojok kanan atas langsung memunculkan *badge* merah + *toast* notifikasi tanpa menekan tombol *Refresh*.
3. **Skenario 2 — Pembaruan Status Tugas (`task:updated`):**
   * Pada **Browser 1 (Manager)**, buka halaman **Dashboard** untuk memantau grafik dan kartu statistik.
   * Pada **Browser 2 (Staff)**, klik tugas yang baru ditugaskan dan ubah statusnya dari **To Do** menjadi **Done**.
   * **Hasil Real-Time:** Angka **Completed** dan grafik batang pada **Dashboard Manager (Browser 1)** langsung bergerak naik secara otomatis, disertai notifikasi masuk ke lonceng Manager.

---

## 📸 Tangkapan Layar Aplikasi (Screenshots)

> *Simpan hasil tangkapan layar aplikasi Anda ke dalam folder `frontend/docs/screenshots/` dengan nama file berikut agar otomatis tampil di GitHub:*

### 1. Halaman Login
![Halaman Login](docs/screenshots/halaman_login.png)

### 2. Dashboard 
![Dashboard](docs/screenshots/dashboard.png)

### 3. Form Tasks
![Form Tasks](docs/screenshots/form_tasks.png)

### 4. Tabel Tasks
![Tabel Tasks](docs/screenshots/tabel_tasks.png)

### 5. Detail Tasks
![Detail Tasks](docs/screenshots/detail_tasks.png)
