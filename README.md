# Sistem Informasi Manajemen Perpustakaan (`perpustakaan`)

Tugas Besar Mata Kuliah **Sistem Basis Data** — Implementasi basis data relasional **MySQL 8.x (InnoDB)** berskala besar ($\ge 1.000.000$ baris) beserta aplikasi web (Node.js/Express), pengujian beban (*stress test* Apache JMeter), pemulihan bencana (*Backup & Point-in-Time Recovery*), dan pengamanan basis data berlapis (RBAC, Enkripsi AES, *Prepared Statements*, dan *Audit Log*).

---

## 1. Arsitektur Sistem

```mermaid
flowchart LR
    Client["Browser Pengguna\n& Apache JMeter"] -->|HTTP REST JSON :3000| FE["Frontend\nHTML5 + Tailwind + JS"]
    FE -->|Fetch API| BE["Backend\nNode.js + Express\n(Connection Pool: 50)"]
    BE -->|TCP/IP :3306\nPrepared Statements| DB[("MySQL 8.x InnoDB\nperpustakaan\n(1.000.000+ Baris)")]
    DB -->|mysqldump &\nBinary Log ROW| BKP1[("Backup Lokal\nSSD / Task Scheduler")]
    BKP1 -->|Salinan Off-site\nAturan 3-2-1| BKP2[("Backup Cloud /\nMedia Eksternal")]
```

---

## 2. Struktur Repositori

```text
├── database/
│   ├── schema.sql              # Skrip DDL pembuatan database, tabel, constraint, dan index
│   └── generator.py            # Skrip Python Faker untuk generate 1.000.000+ baris data
├── public/
│   └── index.html              # Antarmuka web (Login, Paginasi 1 Juta Baris, Transaksi, CRUD, Laporan)
├── jmeter/
│   ├── rencana.jmx             # Skenario Load Test & Stress Test Apache JMeter
│   ├── jmeterexport_csv.py     # Skrip eksport data dinamis ke CSV
│   └── data_uji.csv            # Dataset dinamis (email, kode transaksi, ID buku/anggota)
├── scripts/
│   └── backup_harian.bat       # Skrip otomatisasi backup & rotasi file
├── .env.example                # Template konfigurasi environment variable
├── .gitignore                  # Daftar file/folder yang diabaikan Git
├── package.json                # Daftar dependensi Node.js
├── server.js                   # REST API Backend Express + MySQL2 Connection Pool
└── README.md                   # Dokumentasi proyek dan petunjuk instalasi
```

---

## 3. Prasyarat Sistem

Pastikan perangkat sudah terpasang komponen berikut sebelum menjalankan aplikasi:
- **MySQL 8.x** (Engine InnoDB, misalnya melalui **Laragon** atau MySQL Server)
- **Node.js** v18+ dan **NPM**
- **Python 3.9+** (khusus untuk menjalankan skrip generator data 1 juta baris)
- **Apache JMeter 5.6+** (khusus untuk menjalankan pengujian beban)

---

## 4. Petunjuk Instalasi & Menjalankan Aplikasi

### Langkah 1: Clone Repositori
```bash
git clone <URL_REPOSITORI_GITHUB_KELOMPOK>
cd tubessbd
```

### Langkah 2: Setup Database MySQL
1. Jalankan layanan **MySQL 8.x** (pada Laragon, klik **Start All**).
2. Impor file `database/schema.sql` melalui terminal MySQL atau phpMyAdmin:
   ```bash
   mysql -u root < database/schema.sql
   ```
3. Jalankan skrip generator untuk mengisi $\ge 1.000.000$ baris data fiktif:
   ```bash
   pip install faker mysql-connector-python bcrypt
   python database/generator.py
   ```

### Langkah 3: Konfigurasi Environment Variable
Salin file `.env.example` menjadi `.env` di direktori utama proyek, lalu sesuaikan kredensial database lokal:
```env
PORT=3000
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=
DB_NAME=perpustakaan
AES_KEY=kunci_rahasia_perpus_2026
```

### Langkah 4: Instalasi Dependensi & Jalankan Server
```bash
npm install
node server.js
```
Setelah muncul pesan `Server Perpustakaan berjalan di http://localhost:3000`, buka browser dan akses **`http://localhost:3000`**.

---

## 5. Akun Uji Multi-Role

Untuk menguji fitur autentikasi dan hak akses pada aplikasi, gunakan akun bawaan berikut (seluruhnya menggunakan kata sandi **`password123`**):

| Role | Email | Hak Akses Utama |
| :--- | :--- | :--- |
| **Admin** | `admin@perpus.ac.id` | Akses penuh CRUD (Tambah, Lihat, Edit, Hapus) `buku` & `kategori`, lihat seluruh `peminjaman`, transaksi pinjam/kembali, dan laporan agregasi |
| **Pustakawan** | `pustakawan@perpus.ac.id` | Tambah, lihat, dan edit `buku` & `kategori` (tanpa hapus), lihat seluruh `peminjaman`, transaksi pinjam/kembali, dan laporan agregasi |
| **Anggota** | `anggota@perpus.ac.id` | Lihat & cari katalog `buku` (*read-only*) serta melihat riwayat peminjaman pribadinya sendiri |

---

## 6. Pengujian Beban (Apache JMeter)

Pastikan server `node server.js` sudah berjalan, lalu jalankan pengujian dalam mode non-GUI dari folder `jmeter/`:

- **Load Test (beban normal, mis. 25 thread selama 120 detik):**
  ```bash
  jmeter -n -t rencana.jmx -Jthreads=25 -Jrampup=15 -Jduration=120 -l hasil_load_25.jtl -e -o laporan_load_25
  ```
- **Stress Test Bertahap (10, 25, 50, 100, 200 thread, masing-masing 120 detik):**
  ```bash
  jmeter -n -t rencana.jmx -Jthreads=100 -Jrampup=30 -Jduration=120 -l hasil_100.jtl -e -o laporan_100
  ```

---

## 7. Anggota Kelompok
1. **[Nama Anggota 1 - NIM]** — Desain ERD, Skema Database (`schema.sql`), Generator 1 Juta Baris, Backup & Recovery (PITR)
2. **[Nama Anggota 2 - NIM]** — Backend REST API (`server.js`), Transaksi Atomik, RBAC, Enkripsi AES, SQL Injection, & Audit Trigger
3. **[Nama Anggota 3 - NIM]** — Frontend Antarmuka Web (`index.html`), Diagram Arsitektur, & Dokumentasi Repositori
4. **[Nama Anggota 4 - NIM]** — Pengujian Beban Apache JMeter (`rencana.jmx`), Analisis Bottleneck, Video Demo, & Laporan
