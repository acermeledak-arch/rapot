-- ======================================
-- Rekap Data Rapot — Supabase Setup SQL
-- Run this in: Supabase Dashboard → SQL Editor
-- ======================================

-- Tabel Siswa (identitas unik via NIS)
CREATE TABLE IF NOT EXISTS students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nis TEXT UNIQUE NOT NULL,
  nisn TEXT,
  nama TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Tabel Nilai per Semester
CREATE TABLE IF NOT EXISTS grades (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID REFERENCES students(id) ON DELETE CASCADE,
  kelas INT NOT NULL,
  kelas_huruf TEXT,
  semester INT NOT NULL,
  tahun_ajaran TEXT,
  wali_kelas TEXT,
  pai INT,
  pp INT,
  bindo INT,
  bing INT,
  mtk INT,
  ipa INT,
  ips INT,
  pjok INT,
  seni INT,
  inf INT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(student_id, kelas, semester)
);

-- Index untuk query cepat
CREATE INDEX IF NOT EXISTS idx_grades_kelas_semester ON grades(kelas, semester);
CREATE INDEX IF NOT EXISTS idx_students_nis ON students(nis);

-- Enable Row Level Security (RLS) - allow all for anon key
ALTER TABLE students ENABLE ROW LEVEL SECURITY;
ALTER TABLE grades ENABLE ROW LEVEL SECURITY;

-- Policies: allow all operations for anon
CREATE POLICY "Allow all for students" ON students FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Allow all for grades" ON grades FOR ALL USING (true) WITH CHECK (true);

-- Tabel PDF Files (metadata file PDF yang diupload)
CREATE TABLE IF NOT EXISTS pdf_files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  file_name TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  file_size BIGINT,
  wali_kelas TEXT,
  kelas INT,
  semester INT,
  kelas_huruf TEXT,
  uploaded_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pdf_files_wali ON pdf_files(wali_kelas);
ALTER TABLE pdf_files ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow all for pdf_files" ON pdf_files FOR ALL USING (true) WITH CHECK (true);
