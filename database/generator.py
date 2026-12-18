import time
import random
from datetime import datetime, timedelta
import mysql.connector
from faker import Faker
import bcrypt

fake = Faker('id_ID')
Faker.seed(42)
random.seed(42)

DB_CONFIG = {
    'host': 'localhost',
    'port': 3306,
    'user': 'root',
    'password': '',
    'database': 'perpustakaan'
}

AES_KEY = 'kunci_rahasia_perpus_2026'

JML_KATEGORI = 3000
JML_ANGGOTA = 5000
JML_BUKU = 5000
JML_PEMINJAMAN = 1_000_000
BATCH_SIZE = 20000

def weighted_date():
    tahun = random.choices(
        [2021, 2022, 2023, 2024, 2025, 2026],
        weights=[5, 8, 12, 20, 27, 28],
        k=1
    )[0]
    bulan = random.choices(
        range(1, 13),
        weights=[6, 8, 10, 9, 10, 7, 5, 8, 11, 11, 9, 6],
        k=1
    )[0]
    hari = random.randint(1, 28)
    jam = int(random.triangular(8, 17, 11))
    menit = random.randint(0, 59)
    detik = random.randint(0, 59)
    dt = datetime(tahun, bulan, hari, jam, menit, detik)
    if dt.weekday() == 6 and random.random() < 0.85:
        dt += timedelta(days=1)
    return dt

def main():
    start_time = time.time()

    conn = mysql.connector.connect(**DB_CONFIG)
    cursor = conn.cursor()

    cursor.execute("SET autocommit = 0;")
    cursor.execute("SET unique_checks = 0;")
    cursor.execute("SET foreign_key_checks = 0;")

    t0 = time.time()
    topik_dasar = [
        "Informatika", "Sistem Informasi", "Matematika", "Fisika", "Sastra",
        "Ekonomi", "Manajemen", "Hukum", "Psikologi", "Sejarah",
        "Biologi", "Kimia", "Teknik Elektro", "Arsitektur", "Filsafat"
    ]
    data_kategori = []
    for i in range(1, JML_KATEGORI + 1):
        kode = f"KAT-{i:04d}"
        nama = f"{random.choice(topik_dasar)} - Subbidang {i}"
        deskripsi = fake.sentence(nb_words=10)
        data_kategori.append((kode, nama, deskripsi))

    cursor.executemany(
        "INSERT INTO kategori (kode_kategori, nama_kategori, deskripsi) VALUES (%s, %s, %s)",
        data_kategori
    )
    conn.commit()
    print(f"[1/5] Kategori ({JML_KATEGORI:,} baris) selesai dalam {time.time() - t0:.2f} detik.")

    t0 = time.time()
    default_hash = bcrypt.hashpw(b"password123", bcrypt.gensalt(rounds=4)).decode('utf-8')

    data_anggota = [
        ("1201230001", "Admin Perpustakaan", "admin@perpus.ac.id", "081200000001", default_hash, "admin", 1, "2021-01-10"),
        ("1201230002", "Budi Pustakawan", "pustakawan@perpus.ac.id", "081200000002", default_hash, "pustakawan", 1, "2021-02-15"),
        ("1201230003", "Nabil Mahasiswa", "anggota@perpus.ac.id", "081200000003", default_hash, "anggota", 1, "2023-08-20"),
    ]

    for i in range(4, JML_ANGGOTA + 1):
        nim = f"1202{i:06d}"
        nama = fake.name()
        email = f"user{i}_{fake.user_name()}@student.perpus.ac.id"
        no_hp = f"08{random.randint(11, 99)}{random.randint(10000000, 99999999)}"
        role = random.choices(['anggota', 'pustakawan', 'admin'], weights=[97, 2.5, 0.5], k=1)[0]
        aktif = random.choices([1, 0], weights=[92, 8], k=1)[0]
        tgl_daftar = fake.date_between(start_date='-5y', end_date='today')
        data_anggota.append((nim, nama, email, no_hp, default_hash, role, aktif, tgl_daftar))

    cursor.executemany(
        """INSERT INTO anggota 
           (nim_nik, nama_lengkap, email, no_hp_encrypted, password_hash, role, status_aktif, tanggal_daftar) 
           VALUES (%s, %s, %s, AES_ENCRYPT(%s, %s), %s, %s, %s, %s)""",
        [(r[0], r[1], r[2], r[3], AES_KEY, r[4], r[5], r[6], r[7]) for r in data_anggota]
    )
    conn.commit()
    print(f"[2/5] Anggota ({JML_ANGGOTA:,} baris) selesai dalam {time.time() - t0:.2f} detik.")

    t0 = time.time()
    kata_judul = ["Pengantar", "Algoritma", "Dasar-Dasar", "Analisis", "Implementasi", "Teori", "Praktikum", "Modern", "Sistem", "Panduan"]
    objek_judul = ["Basis Data", "Jaringan Komputer", "Kecerdasan Buatan", "Struktur Data", "Sistem Operasi", "Pemrograman Web", "Keamanan Siber", "Kalkulus", "Statistika", "Rekayasa Perangkat Lunak"]

    data_buku = []
    for i in range(1, JML_BUKU + 1):
        id_kat = int(random.betavariate(1.5, 4.0) * (JML_KATEGORI - 1)) + 1
        isbn = f"978-602-{i:06d}-{i % 10}"
        judul = f"{random.choice(kata_judul)} {random.choice(objek_judul)} Edisi {random.randint(1, 5)} (#{i})"
        penulis = fake.name()
        penerbit = random.choice(["Informatika Bandung", "Andi Offset", "Erlangga", "Gramedia", "Deepublish", "Telkom Press"])
        tahun = random.randint(2010, 2026)
        stok_total = random.choices([2, 3, 5, 10, 15], weights=[15, 25, 35, 15, 10], k=1)[0]
        stok_tersedia = random.randint(1, stok_total)
        data_buku.append((id_kat, isbn, judul, penulis, penerbit, tahun, stok_total, stok_tersedia))

    cursor.executemany(
        """INSERT INTO buku 
           (id_kategori, isbn, judul, penulis, penerbit, tahun_terbit, stok_total, stok_tersedia) 
           VALUES (%s, %s, %s, %s, %s, %s, %s, %s)""",
        data_buku
    )
    conn.commit()
    print(f"[3/5] Buku ({JML_BUKU:,} baris) selesai dalam {time.time() - t0:.2f} detik.")

    t0 = time.time()
    total_denda = 0
    batch_pinjam = []
    batch_denda = []

    for i in range(1, JML_PEMINJAMAN + 1):
        kode_trx = f"TRX-{i:08d}"
        id_ang = int(random.betavariate(1.2, 3.5) * (JML_ANGGOTA - 1)) + 1
        id_bk = int(random.betavariate(1.1, 4.5) * (JML_BUKU - 1)) + 1

        tgl_pinjam = weighted_date()
        tgl_jatuh_tempo = (tgl_pinjam + timedelta(days=7)).date()

        status = random.choices(['kembali', 'dipinjam', 'terlambat'], weights=[82, 10, 8], k=1)[0]

        if status == 'kembali':
            durasi_kembali = random.randint(1, 7)
            tgl_kembali = tgl_pinjam + timedelta(days=durasi_kembali)
        elif status == 'terlambat':
            telat_hari = random.choices([1, 2, 3, 5, 7, 14, 30], weights=[30, 25, 15, 12, 8, 6, 4], k=1)[0]
            tgl_kembali = tgl_pinjam + timedelta(days=7 + telat_hari)
            nominal_denda = telat_hari * 2000.00
            status_bayar = random.choices(['lunas', 'belum_bayar'], weights=[75, 25], k=1)[0]
            tgl_bayar = (tgl_kembali + timedelta(minutes=random.randint(5, 120))) if status_bayar == 'lunas' else None
            batch_denda.append((i, nominal_denda, status_bayar, tgl_bayar))
            total_denda += 1
        else: # dipinjam
            tgl_kembali = None

        batch_pinjam.append((kode_trx, id_ang, id_bk, tgl_pinjam, tgl_jatuh_tempo, tgl_kembali, status))

        if len(batch_pinjam) >= BATCH_SIZE:
            cursor.executemany(
                """INSERT INTO peminjaman 
                   (kode_transaksi, id_anggota, id_buku, tanggal_pinjam, tanggal_jatuh_tempo, tanggal_kembali, status) 
                   VALUES (%s, %s, %s, %s, %s, %s, %s)""",
                batch_pinjam
            )
            if batch_denda:
                cursor.executemany(
                    """INSERT INTO denda 
                       (id_peminjaman, jumlah_denda, status_bayar, tanggal_bayar) 
                       VALUES (%s, %s, %s, %s)""",
                    batch_denda
                )
            conn.commit()
            batch_pinjam.clear()
            batch_denda.clear()
            if i % 100_000 == 0:
                print(f"   -> Progress peminjaman: {i:,} / {JML_PEMINJAMAN:,} baris ({time.time() - t0:.1f} dtk)")

    cursor.execute("SET foreign_key_checks = 1;")
    cursor.execute("SET unique_checks = 1;")
    cursor.execute("SET autocommit = 1;")
    conn.commit()

    cursor.close()
    conn.close()

    total_waktu = time.time() - start_time
    print(f"[4/5] Peminjaman ({JML_PEMINJAMAN:,} baris) selesai.")
    print(f"[5/5] Denda ({total_denda:,} baris) selesai.")
    print(f"=== SELESAI! TOTAL WAKTU PROSES: {total_waktu:.2f} DETIK ===")

if __name__ == "__main__":
    main()