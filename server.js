require('dotenv').config();
const express = require('express');
const mysql = require('mysql2/promise');
const bcrypt = require('bcrypt');
const cors = require('cors');
const path = require('path');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Connection Pool (Konfigurasi untuk Tahap 3 & Tahap 4 JMeter)
const pool = mysql.createPool({
    host: process.env.DB_HOST || '127.0.0.1',
    port: process.env.DB_PORT || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'perpustakaan',
    waitForConnections: true,
    connectionLimit: 50,
    queueLimit: 0
});

// Middleware Validasi Role (RBAC Tingkat Aplikasi)
function cekRole(allowedRoles) {
    return (req, res, next) => {
        const userRole = req.headers['x-user-role'];
        if (!userRole || !allowedRoles.includes(userRole)) {
            return res.status(403).json({
                success: false,
                message: `Akses ditolak! Role '${userRole || 'tamu'}' tidak memiliki izin untuk operasi ini.`
            });
        }
        next();
    };
}

// =========================================================
// 1. LOGIN MULTI-ROLE
// =========================================================
app.post('/api/login', async (req, res) => {
    try {
        const { email, password } = req.body;
        if (!email || !password) {
            return res.status(400).json({ success: false, message: 'Email dan password wajib diisi' });
        }

        const [rows] = await pool.execute(
            `SELECT id_anggota, nim_nik, nama_lengkap, email, role, password_hash, status_aktif,
                    CAST(AES_DECRYPT(no_hp_encrypted, ?) AS CHAR) AS no_hp
             FROM anggota WHERE email = ? LIMIT 1`,
            [process.env.AES_KEY, email]
        );

        if (rows.length === 0) {
            return res.status(401).json({ success: false, message: 'Email tidak ditemukan' });
        }

        const user = rows[0];
        if (!user.status_aktif) {
            return res.status(403).json({ success: false, message: 'Akun dinonaktifkan' });
        }

        const match = await bcrypt.compare(password, user.password_hash);
        if (!match) {
            return res.status(401).json({ success: false, message: 'Password salah' });
        }

        delete user.password_hash;
        res.json({ success: true, message: 'Login berhasil', user });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

// =========================================================
// 2. CRUD KATEGORI (Read/Create/Update: Admin & Pustakawan | Delete: Admin)
// =========================================================
app.get('/api/kategori', cekRole(['admin', 'pustakawan']), async (req, res) => {
    try {
        const search = req.query.search ? `%${req.query.search}%` : '%';
        const [rows] = await pool.execute(
            `SELECT * FROM kategori WHERE nama_kategori LIKE ? OR kode_kategori LIKE ? ORDER BY id_kategori DESC LIMIT 50`,
            [search, search]
        );
        res.json({ success: true, data: rows });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

app.post('/api/kategori', cekRole(['admin', 'pustakawan']), async (req, res) => {
    try {
        const { kode_kategori, nama_kategori, deskripsi } = req.body;
        if (!kode_kategori || !nama_kategori) {
            return res.status(400).json({ success: false, message: 'Kode dan nama kategori wajib diisi' });
        }
        const [result] = await pool.execute(
            `INSERT INTO kategori (kode_kategori, nama_kategori, deskripsi) VALUES (?, ?, ?)`,
            [kode_kategori.trim(), nama_kategori.trim(), deskripsi || '']
        );
        res.status(201).json({ success: true, id: result.insertId, message: 'Kategori berhasil ditambahkan' });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

app.put('/api/kategori/:id', cekRole(['admin', 'pustakawan']), async (req, res) => {
    try {
        const { kode_kategori, nama_kategori, deskripsi } = req.body;
        if (!kode_kategori || !nama_kategori) {
            return res.status(400).json({ success: false, message: 'Kode dan nama kategori wajib diisi' });
        }
        const [result] = await pool.execute(
            `UPDATE kategori SET kode_kategori = ?, nama_kategori = ?, deskripsi = ? WHERE id_kategori = ?`,
            [kode_kategori.trim(), nama_kategori.trim(), deskripsi || '', req.params.id]
        );
        if (result.affectedRows === 0) {
            return res.status(404).json({ success: false, message: 'Kategori tidak ditemukan' });
        }
        res.json({ success: true, message: 'Kategori berhasil diperbarui' });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

app.delete('/api/kategori/:id', cekRole(['admin']), async (req, res) => {
    try {
        const [result] = await pool.execute(`DELETE FROM kategori WHERE id_kategori = ?`, [req.params.id]);
        if (result.affectedRows === 0) {
            return res.status(404).json({ success: false, message: 'Kategori tidak ditemukan' });
        }
        res.json({ success: true, message: 'Kategori dihapus' });
    } catch (err) {
        res.status(400).json({ success: false, message: 'Gagal hapus (masih dipakai buku): ' + err.message });
    }
});

// =========================================================
// 3. CRUD BUKU (Read: Semua Role Login | Create/Update: Admin & Pustakawan | Delete: Admin)
// =========================================================
app.get('/api/buku', cekRole(['admin', 'pustakawan', 'anggota', 'jmeter']), async (req, res) => {
    try {
        const search = req.query.search ? `%${req.query.search}%` : '%';
        const [rows] = await pool.execute(
            `SELECT b.*, k.nama_kategori 
             FROM buku b 
             JOIN kategori k ON b.id_kategori = k.id_kategori
             WHERE b.judul LIKE ? OR b.penulis LIKE ? OR b.isbn LIKE ?
             ORDER BY b.id_buku DESC LIMIT 50`,
            [search, search, search]
        );
        res.json({ success: true, data: rows });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

app.post('/api/buku', cekRole(['admin', 'pustakawan']), async (req, res) => {
    try {
        const { id_kategori, isbn, judul, penulis, penerbit, tahun_terbit, stok_total } = req.body;
        const stok = parseInt(stok_total);
        if (!id_kategori || !isbn || !judul || !penulis || !penerbit || !tahun_terbit || isNaN(stok) || stok < 0) {
            return res.status(400).json({ success: false, message: 'Data buku tidak lengkap atau stok tidak valid' });
        }
        const [result] = await pool.execute(
            `INSERT INTO buku (id_kategori, isbn, judul, penulis, penerbit, tahun_terbit, stok_total, stok_tersedia)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [id_kategori, isbn.trim(), judul.trim(), penulis.trim(), penerbit.trim(), tahun_terbit, stok, stok]
        );
        res.status(201).json({ success: true, id: result.insertId, message: 'Buku berhasil ditambahkan' });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

app.put('/api/buku/:id', cekRole(['admin', 'pustakawan']), async (req, res) => {
    try {
        const { id_kategori, isbn, judul, penulis, penerbit, tahun_terbit, stok_total, stok_tersedia } = req.body;
        const total = parseInt(stok_total);
        const tersedia = stok_tersedia !== undefined && stok_tersedia !== '' ? parseInt(stok_tersedia) : total;

        if (!id_kategori || !isbn || !judul || !penulis || !penerbit || !tahun_terbit || isNaN(total) || total < 0 || isNaN(tersedia) || tersedia < 0 || tersedia > total) {
            return res.status(400).json({ success: false, message: 'Data buku tidak valid (stok tersedia harus antara 0 dan stok total)' });
        }

        const [result] = await pool.execute(
            `UPDATE buku 
             SET id_kategori = ?, isbn = ?, judul = ?, penulis = ?, penerbit = ?, tahun_terbit = ?, stok_total = ?, stok_tersedia = ?
             WHERE id_buku = ?`,
            [id_kategori, isbn.trim(), judul.trim(), penulis.trim(), penerbit.trim(), tahun_terbit, total, tersedia, req.params.id]
        );
        if (result.affectedRows === 0) {
            return res.status(404).json({ success: false, message: 'Buku tidak ditemukan' });
        }
        res.json({ success: true, message: 'Buku berhasil diperbarui' });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

app.delete('/api/buku/:id', cekRole(['admin']), async (req, res) => {
    try {
        const [result] = await pool.execute(`DELETE FROM buku WHERE id_buku = ?`, [req.params.id]);
        if (result.affectedRows === 0) {
            return res.status(404).json({ success: false, message: 'Buku tidak ditemukan' });
        }
        res.json({ success: true, message: 'Buku dihapus' });
    } catch (err) {
        res.status(400).json({ success: false, message: 'Gagal hapus buku (memiliki riwayat transaksi): ' + err.message });
    }
});

// =========================================================
// 4. PENCARIAN & PAGINASI TABEL BESAR (1 JUTA BARIS)
//    - Admin & Pustakawan: Lihat semua transaksi
//    - Anggota: Hanya melihat riwayat peminjaman miliknya sendiri
// =========================================================
app.get('/api/peminjaman', cekRole(['admin', 'pustakawan', 'anggota', 'jmeter']), async (req, res) => {
    try {
        const userRole = req.headers['x-user-role'];
        const userId = parseInt(req.headers['x-user-id']);
        const page = Math.max(1, parseInt(req.query.page) || 1);
        const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 20));
        const offset = (page - 1) * limit;
        const status = req.query.status || '';
        const kode = req.query.kode || '';

        let conditions = [];
        let params = [];

        if (userRole === 'anggota') {
            if (!userId) {
                return res.status(400).json({ success: false, message: 'Header x-user-id wajib diisi untuk anggota' });
            }
            conditions.push('p.id_anggota = ?');
            params.push(userId);
        }

        if (status) {
            conditions.push('p.status = ?');
            params.push(status);
        }
        if (kode) {
            conditions.push('p.kode_transaksi LIKE ?');
            params.push(`${kode}%`);
        }

        const whereClause = conditions.length > 0 ? 'WHERE ' + conditions.join(' AND ') : '';

        const [rows] = await pool.query(
            `SELECT p.id_peminjaman, p.kode_transaksi, p.tanggal_pinjam, p.tanggal_jatuh_tempo, p.tanggal_kembali, p.status,
                    a.nim_nik, a.nama_lengkap, b.judul, b.isbn
             FROM peminjaman p
             JOIN anggota a ON p.id_anggota = a.id_anggota
             JOIN buku b ON p.id_buku = b.id_buku
             ${whereClause}
             ORDER BY p.id_peminjaman DESC
             LIMIT ? OFFSET ?`,
            [...params, limit, offset]
        );

        let totalRows = 1000000;
        if (conditions.length > 0) {
            const [countRes] = await pool.query(
                `SELECT COUNT(*) AS total FROM peminjaman p ${whereClause}`,
                params
            );
            totalRows = countRes[0].total;
        } else {
            const [estRes] = await pool.query(
                `SELECT table_rows AS total FROM information_schema.TABLES WHERE table_schema = ? AND table_name = 'peminjaman'`,
                [process.env.DB_NAME || 'perpustakaan']
            );
            totalRows = estRes[0]?.total || 1000000;
        }

        res.json({
            success: true,
            page,
            limit,
            total_data: totalRows,
            total_halaman: Math.max(1, Math.ceil(totalRows / limit)),
            data: rows
        });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

// =========================================================
// 5. TRANSAKSI MULTI-TABEL (Admin & Pustakawan + Simulasi JMeter)
// =========================================================
app.post('/api/transaksi/pinjam', cekRole(['admin', 'pustakawan', 'jmeter']), async (req, res) => {
    const conn = await pool.getConnection();
    try {
        const { id_anggota, id_buku } = req.body;
        if (!id_anggota || !id_buku) {
            return res.status(400).json({ success: false, message: 'id_anggota dan id_buku wajib diisi' });
        }

        await conn.beginTransaction();

        const [bukuRows] = await conn.execute(
            `SELECT stok_tersedia, judul FROM buku WHERE id_buku = ? FOR UPDATE`,
            [id_buku]
        );

        if (bukuRows.length === 0) {
            await conn.rollback();
            return res.status(404).json({ success: false, message: 'Buku tidak ditemukan' });
        }

        if (bukuRows[0].stok_tersedia <= 0) {
            await conn.rollback();
            return res.status(400).json({ success: false, message: 'Stok buku habis' });
        }

        const kodeTrx = `TRX-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

        const [insRes] = await conn.execute(
            `INSERT INTO peminjaman (kode_transaksi, id_anggota, id_buku, tanggal_pinjam, tanggal_jatuh_tempo, status)
             VALUES (?, ?, ?, NOW(), DATE_ADD(CURDATE(), INTERVAL 7 DAY), 'dipinjam')`,
            [kodeTrx, id_anggota, id_buku]
        );

        await conn.execute(
            `UPDATE buku SET stok_tersedia = stok_tersedia - 1 WHERE id_buku = ?`,
            [id_buku]
        );

        await conn.commit();
        res.status(201).json({
            success: true,
            message: 'Peminjaman berhasil diproses',
            kode_transaksi: kodeTrx,
            id_peminjaman: insRes.insertId
        });
    } catch (err) {
        await conn.rollback();
        res.status(500).json({ success: false, message: err.message });
    } finally {
        conn.release();
    }
});

app.post('/api/transaksi/kembali', cekRole(['admin', 'pustakawan']), async (req, res) => {
    const conn = await pool.getConnection();
    try {
        const { id_peminjaman, simulasi_telat_hari } = req.body;
        await conn.beginTransaction();

        const [pinjamRows] = await conn.execute(
            `SELECT * FROM peminjaman WHERE id_peminjaman = ? AND status != 'kembali' FOR UPDATE`,
            [id_peminjaman]
        );

        if (pinjamRows.length === 0) {
            await conn.rollback();
            return res.status(404).json({ success: false, message: 'Transaksi aktif tidak ditemukan' });
        }

        const trx = pinjamRows[0];
        const hariTelat = parseInt(simulasi_telat_hari) || 0;
        const statusAkhir = hariTelat > 0 ? 'terlambat' : 'kembali';

        await conn.execute(
            `UPDATE peminjaman SET tanggal_kembali = NOW(), status = ? WHERE id_peminjaman = ?`,
            [statusAkhir, id_peminjaman]
        );

        await conn.execute(
            `UPDATE buku SET stok_tersedia = stok_tersedia + 1 WHERE id_buku = ?`,
            [trx.id_buku]
        );

        let nominalDenda = 0;
        if (hariTelat > 0) {
            nominalDenda = hariTelat * 2000;
            await conn.execute(
                `INSERT INTO denda (id_peminjaman, jumlah_denda, status_bayar) VALUES (?, ?, 'belum_bayar')`,
                [id_peminjaman, nominalDenda]
            );
        }

        await conn.commit();
        res.json({
            success: true,
            message: 'Buku berhasil dikembalikan',
            status: statusAkhir,
            denda: nominalDenda
        });
    } catch (err) {
        await conn.rollback();
        res.status(500).json({ success: false, message: err.message });
    } finally {
        conn.release();
    }
});

// =========================================================
// 6. HALAMAN LAPORAN / AGREGASI (Admin & Pustakawan + JMeter)
// =========================================================
app.get('/api/laporan', cekRole(['admin', 'pustakawan', 'jmeter']), async (req, res) => {
    try {
        const [topBuku] = await pool.query(`
            SELECT b.id_buku, b.isbn, b.judul, b.penulis, COUNT(p.id_peminjaman) AS total_dipinjam
            FROM peminjaman p
            JOIN buku b ON p.id_buku = b.id_buku
            GROUP BY b.id_buku, b.isbn, b.judul, b.penulis
            ORDER BY total_dipinjam DESC
            LIMIT 10
        `);

        const [bulanan] = await pool.query(`
            SELECT DATE_FORMAT(tanggal_pinjam, '%Y-%m') AS bulan,
                   COUNT(*) AS jumlah_transaksi,
                   SUM(CASE WHEN status = 'terlambat' THEN 1 ELSE 0 END) AS jumlah_terlambat
            FROM peminjaman
            WHERE tanggal_pinjam >= DATE_SUB(CURDATE(), INTERVAL 12 MONTH)
            GROUP BY bulan
            ORDER BY bulan DESC
        `);

        res.json({ success: true, top_buku: topBuku, rekap_bulanan: bulanan });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`Server Perpustakaan berjalan di http://localhost:${PORT}`);
});