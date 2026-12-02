import React, { useEffect, useState } from 'react';
import { Download, ExternalLink, FileText, X } from 'lucide-react';
import type { CandidateDocument } from '../types';

interface DocumentPreviewModalProps {
  docItem: CandidateDocument | null;
  onClose: () => void;
}

export const DocumentPreviewModal: React.FC<DocumentPreviewModalProps> = ({
  docItem,
  onClose,
}) => {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);

  const isDataUrl = Boolean(docItem?.file_url?.startsWith('data:'));
  const isDemoPlaceholder = Boolean(docItem?.file_url?.startsWith('https://example.invalid/'));
  const isPdf = Boolean(
    docItem &&
      (docItem.file_url.startsWith('data:application/pdf') ||
        docItem.file_name.toLowerCase().endsWith('.pdf'))
  );
  const isImage = Boolean(
    docItem &&
      (docItem.file_url.startsWith('data:image/') ||
        /\.(jpg|jpeg|png|webp)$/i.test(docItem.file_name))
  );

  useEffect(() => {
    if (!docItem || !isDataUrl) {
      setBlobUrl(null);
      return;
    }
    let active = true;
    let createdUrl: string | null = null;

    fetch(docItem.file_url)
      .then((res) => res.blob())
      .then((blob) => {
        if (!active) return;
        createdUrl = URL.createObjectURL(blob);
        setBlobUrl(createdUrl);
      })
      .catch(() => {
        if (active) setBlobUrl(null);
      });

    return () => {
      active = false;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [docItem, isDataUrl]);

  if (!docItem) return null;

  const displayUrl = isDataUrl ? blobUrl || docItem.file_url : docItem.file_url;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl bg-white border border-[#E3ECE9] shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E3ECE9] bg-[#F4F8F7] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileText className="w-5 h-5 text-[#087F75] shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-[#243331] truncate">
                {docItem.document_type}
              </h3>
              <p className="text-xs text-[#71817E] truncate">{docItem.file_name}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {!isDemoPlaceholder && (
              <a
                href={displayUrl}
                download={docItem.file_name}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#087F75]/30 bg-white px-3 py-1.5 text-xs font-semibold text-[#075B55] hover:bg-[#087F75]/5"
              >
                <Download className="w-3.5 h-3.5" />
                Unduh
              </a>
            )}
            {!isDataUrl && !isDemoPlaceholder && (
              <a
                href={docItem.file_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#087F75] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#064A45]"
              >
                Tab Baru
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup pratinjau"
              className="p-1.5 rounded-lg text-[#71817E] hover:text-[#243331] hover:bg-white"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto bg-[#F4F8F7] p-4 flex items-center justify-center min-h-[360px]">
          {isDemoPlaceholder ? (
            <div className="max-w-md text-center rounded-2xl bg-white border border-[#E3ECE9] p-6 space-y-2">
              <FileText className="w-10 h-10 text-[#087F75] mx-auto" />
              <p className="text-sm font-bold text-[#243331]">Berkas Contoh Simulasi (DEMO)</p>
              <p className="text-xs text-[#71817E] leading-relaxed">
                Berkas <strong>{docItem.file_name}</strong> adalah contoh bawaan Mode Demo. Unggah berkas PDF/JPG/PNG Anda sendiri untuk melihat pratinjau langsung.
              </p>
            </div>
          ) : isImage ? (
            <img
              src={displayUrl}
              alt={docItem.file_name}
              className="max-w-full max-h-[70vh] rounded-xl border border-[#E3ECE9] bg-white object-contain shadow-sm"
            />
          ) : isPdf ? (
            <iframe
              title={docItem.file_name}
              src={displayUrl}
              className="w-full h-[70vh] rounded-xl border border-[#E3ECE9] bg-white"
            />
          ) : (
            <div className="text-center space-y-3">
              <p className="text-xs text-[#71817E]">
                Pratinjau langsung tidak tersedia untuk tipe berkas ini.
              </p>
              <a
                href={displayUrl}
                download={docItem.file_name}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#087F75] px-4 py-2 text-xs font-semibold text-white"
              >
                <Download className="w-4 h-4" />
                Unduh Berkas
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
