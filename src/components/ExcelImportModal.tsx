import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
  X,
} from 'lucide-react';

export interface PreviewColumn<T> {
  header: string;
  render: (row: T) => React.ReactNode;
}

interface ExcelImportModalProps<T> {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle: string;
  templateFileName: string;
  onDownloadTemplate: () => void;
  parseFile: (file: File) => Promise<T[]>;
  isDuplicateRow: (row: T) => boolean;
  previewColumns: PreviewColumn<T>[];
  onConfirmImport: (validRows: T[]) => Promise<number>;
}

export function ExcelImportModal<T>({
  isOpen,
  onClose,
  title,
  subtitle,
  templateFileName,
  onDownloadTemplate,
  parseFile,
  isDuplicateRow,
  previewColumns,
  onConfirmImport,
}: ExcelImportModalProps<T>) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string>('');
  const [parsedRows, setParsedRows] = useState<T[]>([]);
  const [selectedIndices, setSelectedIndices] = useState<Set<number>>(new Set());
  const [parseError, setParseError] = useState<string>('');
  const [parsing, setParsing] = useState(false);
  const [importing, setImporting] = useState(false);

  if (!isOpen) return null;

  const resetState = () => {
    setFileName('');
    setParsedRows([]);
    setSelectedIndices(new Set());
    setParseError('');
  };

  const handleClose = () => {
    if (importing) return;
    resetState();
    onClose();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setParseError('');
    setParsing(true);
    setFileName(file.name);
    try {
      const rows = await parseFile(file);
      if (rows.length === 0) {
        setParsedRows([]);
        setSelectedIndices(new Set());
        setParseError(
          'Tidak ada baris data yang valid ditemukan. Pastikan menggunakan header kolom sesuai template (.xlsx).'
        );
        return;
      }
      setParsedRows(rows);
      const initialSelected = new Set<number>();
      rows.forEach((row, idx) => {
        if (!isDuplicateRow(row)) {
          initialSelected.add(idx);
        }
      });
      setSelectedIndices(initialSelected);
    } catch (err) {
      setParsedRows([]);
      setSelectedIndices(new Set());
      setParseError(
        err instanceof Error ? err.message : 'Gagal membaca berkas Excel/CSV. Periksa format berkas Anda.'
      );
    } finally {
      setParsing(false);
      e.target.value = '';
    }
  };

  const toggleRow = (idx: number) => {
    if (isDuplicateRow(parsedRows[idx])) return;
    setSelectedIndices((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) {
        next.delete(idx);
      } else {
        next.add(idx);
      }
      return next;
    });
  };

  const duplicateCount = parsedRows.filter((r) => isDuplicateRow(r)).length;
  const readyRows = parsedRows.filter((_, idx) => selectedIndices.has(idx));

  const handleConfirm = async () => {
    if (readyRows.length === 0) return;
    setImporting(true);
    try {
      await onConfirmImport(readyRows);
      resetState();
      onClose();
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl bg-white border border-[#E3ECE9] shadow-xl overflow-hidden">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-[#E3ECE9] flex items-start justify-between gap-4 bg-[#F4F8F7]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#087F75]/10 text-[#075B55] flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#243331]">{title}</h3>
              <p className="text-xs text-[#71817E]">{subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="p-1.5 rounded-lg text-[#71817E] hover:text-[#243331] hover:bg-white"
            aria-label="Tutup modal impor"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Step 1: Download Template */}
          <div className="rounded-xl border border-[#D6A928]/50 bg-[#F4E7B5]/35 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs font-bold text-[#064A45]">
                Langkah 1 — Unduh Template Isian Resmi (.xlsx)
              </p>
              <p className="text-xs text-[#243331]/80 leading-relaxed">
                Gunakan berkas <span className="font-mono text-[11px]">{templateFileName}</span> yang sudah dilengkapi format kolom, contoh data, dan panduan pengisian.
              </p>
            </div>
            <button
              type="button"
              onClick={onDownloadTemplate}
              className="min-h-[40px] shrink-0 inline-flex items-center justify-center gap-2 rounded-xl bg-[#075B55] px-4 py-2 text-xs font-semibold text-white hover:bg-[#064A45] transition-colors"
            >
              <Download className="w-4 h-4 text-[#F4E7B5]" />
              Unduh Template (.xlsx)
            </button>
          </div>

          {/* Step 2: Upload Filled File */}
          <div className="space-y-2">
            <p className="text-xs font-bold text-[#243331]">
              Langkah 2 — Unggah Berkas Isian (.xlsx, .xls, atau .csv)
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={parsing || importing}
              className="w-full rounded-xl border-2 border-dashed border-[#087F75]/35 bg-[#F4F8F7]/60 hover:bg-[#F4F8F7] hover:border-[#087F75] px-4 py-6 text-center transition-colors"
            >
              <Upload className="w-6 h-6 text-[#087F75] mx-auto mb-2" />
              <p className="text-sm font-semibold text-[#075B55]">
                {parsing
                  ? 'Membaca berkas Excel...'
                  : fileName
                    ? `Berkas dipilih: ${fileName} (klik untuk ganti)`
                    : 'Klik di sini untuk memilih berkas .xlsx / .csv'}
              </p>
              <p className="mt-1 text-xs text-[#71817E]">
                Sistem akan memeriksa format kolom dan menampilkan pratinjau data sebelum disimpan.
              </p>
            </button>
          </div>

          {parseError && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 flex items-start gap-2.5 text-xs text-red-800">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{parseError}</span>
            </div>
          )}

          {/* Step 3: Preview Table */}
          {parsedRows.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold text-[#243331]">
                  Langkah 3 — Pratinjau Data ({readyRows.length} siap diimpor
                  {duplicateCount > 0 ? ` · ${duplicateCount} sudah terdaftar` : ''})
                </p>
                <span className="text-[11px] text-[#71817E]">
                  Hapus centang jika ada baris contoh yang tidak ingin diimpor.
                </span>
              </div>

              <div className="rounded-xl border border-[#E3ECE9] overflow-hidden">
                <div className="max-h-64 overflow-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F4F8F7] text-[#71817E] border-b border-[#E3ECE9] sticky top-0">
                      <tr>
                        <th className="px-3 py-2.5 w-10">Pilih</th>
                        {previewColumns.map((col) => (
                          <th key={col.header} className="px-3 py-2.5 font-semibold">
                            {col.header}
                          </th>
                        ))}
                        <th className="px-3 py-2.5 font-semibold">Keterangan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E3ECE9]">
                      {parsedRows.map((row, idx) => {
                        const isDup = isDuplicateRow(row);
                        const checked = selectedIndices.has(idx);
                        return (
                          <tr
                            key={idx}
                            className={isDup ? 'bg-amber-50/50 text-[#71817E]' : 'hover:bg-[#F4F8F7]/50'}
                          >
                            <td className="px-3 py-2">
                              <input
                                type="checkbox"
                                checked={checked}
                                disabled={isDup}
                                onChange={() => toggleRow(idx)}
                                className="w-4 h-4 accent-[#087F75]"
                              />
                            </td>
                            {previewColumns.map((col) => (
                              <td key={col.header} className="px-3 py-2">
                                {col.render(row)}
                              </td>
                            ))}
                            <td className="px-3 py-2 whitespace-nowrap">
                              {isDup ? (
                                <span className="text-amber-700 font-medium">Sudah terdaftar</span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Siap impor
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-4 border-t border-[#E3ECE9] bg-[#F4F8F7] flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={handleClose}
            disabled={importing}
            className="min-h-[40px] rounded-xl border border-[#E3ECE9] bg-white px-4 py-2 text-xs font-semibold text-[#243331] hover:bg-[#F4F8F7]"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={readyRows.length === 0 || importing}
            className="min-h-[40px] rounded-xl bg-[#087F75] px-5 py-2 text-xs font-semibold text-white hover:bg-[#064A45] disabled:opacity-50"
          >
            {importing
              ? 'Mengimpor data...'
              : `Impor ${readyRows.length} Data Terpilih`}
          </button>
        </div>
      </div>
    </div>
  );
}
