CREATE DATABASE IF NOT EXISTS perpustakaan
CHARACTER SET utf8mb4
COLLATE utf8mb4_unicode_ci;

USE perpustakaan;

CREATE TABLE kategori (
    id_kategori INT AUTO_INCREMENT PRIMARY KEY,
    kode_kategori VARCHAR(10) NOT NULL UNIQUE,
    nama_kategori VARCHAR(100) NOT NULL UNIQUE,
    deskripsi TEXT
) ENGINE=InnoDB;

CREATE TABLE anggota (
    id_anggota INT AUTO_INCREMENT PRIMARY KEY,
    nim_nik VARCHAR(20) NOT NULL UNIQUE,
    nama_lengkap VARCHAR(150) NOT NULL,
    email VARCHAR(150) NOT NULL UNIQUE,
    no_hp_encrypted VARBINARY(255) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role ENUM('admin', 'pustakawan', 'anggota') NOT NULL DEFAULT 'anggota',
    status_aktif TINYINT(1) NOT NULL DEFAULT 1,
    tanggal_daftar DATE NOT NULL,
    INDEX idx_anggota_nama (nama_lengkap)
) ENGINE=InnoDB;

CREATE TABLE buku (
    id_buku INT AUTO_INCREMENT PRIMARY KEY,
    id_kategori INT NOT NULL,
    isbn VARCHAR(20) NOT NULL UNIQUE,
    judul VARCHAR(255) NOT NULL,
    penulis VARCHAR(150) NOT NULL,
    penerbit VARCHAR(100) NOT NULL,
    tahun_terbit YEAR NOT NULL,
    stok_total INT NOT NULL DEFAULT 1,
    stok_tersedia INT NOT NULL DEFAULT 1,
    CONSTRAINT fk_buku_kategori 
        FOREIGN KEY (id_kategori) REFERENCES kategori(id_kategori)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT chk_stok_positif CHECK (stok_tersedia >= 0 AND stok_tersedia <= stok_total),
    INDEX idx_buku_judul (judul),
    INDEX idx_buku_penulis (penulis)
) ENGINE=InnoDB;

CREATE TABLE peminjaman (
    id_peminjaman BIGINT AUTO_INCREMENT PRIMARY KEY,
    kode_transaksi VARCHAR(30) NOT NULL UNIQUE,
    id_anggota INT NOT NULL,
    id_buku INT NOT NULL,
    tanggal_pinjam DATETIME NOT NULL,
    tanggal_jatuh_tempo DATE NOT NULL,
    tanggal_kembali DATETIME NULL,
    status ENUM('dipinjam', 'kembali', 'terlambat') NOT NULL DEFAULT 'dipinjam',
    CONSTRAINT fk_peminjaman_anggota 
        FOREIGN KEY (id_anggota) REFERENCES anggota(id_anggota)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_peminjaman_buku 
        FOREIGN KEY (id_buku) REFERENCES buku(id_buku)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT chk_tanggal_pinjam CHECK (tanggal_jatuh_tempo >= DATE(tanggal_pinjam)),
    INDEX idx_peminjaman_tanggal (tanggal_pinjam),
    INDEX idx_peminjaman_status (status),
    INDEX idx_peminjaman_anggota_status (id_anggota, status)
) ENGINE=InnoDB;

CREATE TABLE denda (
    id_denda INT AUTO_INCREMENT PRIMARY KEY,
    id_peminjaman BIGINT NOT NULL UNIQUE,
    jumlah_denda DECIMAL(12, 2) NOT NULL,
    status_bayar ENUM('belum_bayar', 'lunas') NOT NULL DEFAULT 'belum_bayar',
    tanggal_bayar DATETIME NULL,
    CONSTRAINT fk_denda_peminjaman 
        FOREIGN KEY (id_peminjaman) REFERENCES peminjaman(id_peminjaman)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT chk_jumlah_denda CHECK (jumlah_denda >= 0),
    INDEX idx_denda_status (status_bayar)
) ENGINE=InnoDB;

CREATE TABLE audit_log (
    id_log BIGINT AUTO_INCREMENT PRIMARY KEY,
    waktu_kejadian TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    user_db VARCHAR(100) NOT NULL,
    aksi ENUM('INSERT', 'UPDATE', 'DELETE') NOT NULL,
    nama_tabel VARCHAR(50) NOT NULL,
    id_record VARCHAR(50) NOT NULL,
    detail_perubahan TEXT
) ENGINE=InnoDB;