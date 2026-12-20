@echo off
setlocal

:: ===== KONFIGURASI =====
set "MYSQLDUMP=D:\laragon\bin\mysql\mysql-8.4.3-winx64\bin\mysqldump.exe"
set "BACKUP_DIR=D:\laragon\www\tubes-backup"
set "DB_NAME=perpustakaan"
set "DB_USER=root"
set "RETENSI_HARI=14"

:: Format tanggal YYYY-MM-DD (aman di semua setting regional Windows)
for /f %%I in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd"') do set "TANGGAL=%%I"
set "NAMA_FILE=full_%TANGGAL%.sql"
set "LOG_FILE=%BACKUP_DIR%\simulasi\backup_log.txt"

:: Pastikan folder tujuan tersedia
if not exist "%BACKUP_DIR%\salinan1_utama" mkdir "%BACKUP_DIR%\salinan1_utama"
if not exist "%BACKUP_DIR%\salinan2_media_lain" mkdir "%BACKUP_DIR%\salinan2_media_lain"
if not exist "%BACKUP_DIR%\salinan3_offsite" mkdir "%BACKUP_DIR%\salinan3_offsite"
if not exist "%BACKUP_DIR%\simulasi" mkdir "%BACKUP_DIR%\simulasi"

echo [%TANGGAL% %TIME%] Mulai backup %DB_NAME%... >> "%LOG_FILE%"

:: 1. Full Backup (MySQL 8.4: pakai --source-data=2)
"%MYSQLDUMP%" -u %DB_USER% --single-transaction --routines --triggers --source-data=2 %DB_NAME% > "%BACKUP_DIR%\salinan1_utama\%NAMA_FILE%"

if errorlevel 1 (
    echo [%TANGGAL% %TIME%] GAGAL saat mysqldump! >> "%LOG_FILE%"
    exit /b 1
)

:: 2. Salin ke 2 folder lainnya (aturan 3-2-1)
copy /Y "%BACKUP_DIR%\salinan1_utama\%NAMA_FILE%" "%BACKUP_DIR%\salinan2_media_lain\%NAMA_FILE%" >nul
copy /Y "%BACKUP_DIR%\salinan1_utama\%NAMA_FILE%" "%BACKUP_DIR%\salinan3_offsite\%NAMA_FILE%" >nul

:: 3. Rotasi: hapus file backup lebih lama dari 14 hari
forfiles /P "%BACKUP_DIR%\salinan1_utama" /M full_*.sql /D -%RETENSI_HARI% /C "cmd /c del /F /Q @path" 2>nul
forfiles /P "%BACKUP_DIR%\salinan2_media_lain" /M full_*.sql /D -%RETENSI_HARI% /C "cmd /c del /F /Q @path" 2>nul
forfiles /P "%BACKUP_DIR%\salinan3_offsite" /M full_*.sql /D -%RETENSI_HARI% /C "cmd /c del /F /Q @path" 2>nul

echo [%TANGGAL% %TIME%] Backup dan salin 3 folder SELESAI (%NAMA_FILE%). >> "%LOG_FILE%"
echo Backup selesai: %NAMA_FILE%
endlocal