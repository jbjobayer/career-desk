import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  Copy,
  Download,
  FileDown,
  FileText,
  ImagePlus,
  Loader2,
  RotateCcw,
  Share2,
  Sparkles,
  X,
} from 'lucide-react';
import { useApp } from '../../../context/AppContext';
import { useAuth } from '../../../context/AuthContext';
import { localizeDigits } from '../../../utils/formatters';
import { normalizeBanglaUnicode } from '../../../utils/banglaConverter';
import { extractTextFromPdfPages } from '../../../utils/pdfToolsEngine';
import {
  runImageOcr,
  runScannedPdfOcr,
  tableRowsToCsv,
  type OcrLanguageCode,
} from '../../../utils/ocrEngine';
import { runAiOcrExtract } from '../../../services/toolsAiService';
import {
  downloadBlob,
  downloadUint8Array,
  renderUnicodeTextToPdf,
  shareOrCopyOutput,
} from '../../../utils/toolExportUtils';
import { Card } from '../../ui/Card';
import { Button } from '../../ui/Button';
import { Select } from '../../ui/Input';
import { ProgressBar } from '../../ui/ProgressBar';

function getDefaultLangForOcrTool(toolId: string): OcrLanguageCode {
  switch (toolId) {
    case 'ocr-bangla':
      return 'ben';
    case 'ocr-english':
      return 'eng';
    case 'ocr-arabic':
      return 'ara';
    case 'ocr-bn-en':
      return 'ben+eng';
    default:
      return 'ben+eng';
  }
}

export function OcrWorkbench({ toolId }: { toolId: string }) {
  const { language } = useApp();
  const { session } = useAuth();
  const isBn = language === 'bn';

  const [ocrLang, setOcrLang] = useState<OcrLanguageCode>(() => getDefaultLangForOcrTool(toolId));
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const [resultText, setResultText] = useState('');
  const [tableRows, setTableRows] = useState<string[][]>([]);
  const [confidence, setConfidence] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const cancelRef = useRef<{ cancelled: boolean }>({ cancelled: false });
  const imgInputRef = useRef<HTMLInputElement | null>(null);
  const camInputRef = useRef<HTMLInputElement | null>(null);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setOcrLang(getDefaultLangForOcrTool(toolId));
    setError(null);
    setStatusNote(null);
  }, [toolId]);

  const isPdfPrimary = toolId === 'ocr-pdf' || toolId === 'ocr-scanned-pdf';
  const isTableMode = toolId === 'ocr-table';

  const handleFileChosen = (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setPreviewUrl(file.type.startsWith('image/') ? URL.createObjectURL(file) : null);
    setError(null);
    setStatusNote(null);
    setTableRows([]);
    setConfidence(null);
  };

  const handleCancel = () => {
    cancelRef.current.cancelled = true;
    setBusy(false);
    setProgress(0);
    setStatusNote(isBn ? 'OCR প্রক্রিয়া বাতিল করা হয়েছে।' : 'OCR cancelled.');
  };

  const handleRunOcr = async () => {
    if (!selectedFile) {
      setError(
        isBn
          ? 'প্রথমে একটি ছবি বা PDF ফাইল নির্বাচন করুন।'
          : 'Please choose an image or PDF file first.',
      );
      return;
    }

    cancelRef.current = { cancelled: false };
    setBusy(true);
    setProgress(5);
    setError(null);
    setStatusNote(null);
    setTableRows([]);

    try {
      const isPdf =
        selectedFile.type.includes('pdf') ||
        selectedFile.name.toLowerCase().endsWith('.pdf');

      if (isPdf) {
        if (toolId === 'ocr-pdf') {
          const textRes = await extractTextFromPdfPages(selectedFile, setProgress);
          if (textRes.fullText.trim().length > 20) {
            setResultText(textRes.fullText);
            setStatusNote(
              isBn
                ? `PDF থেকে টেক্সট বের করা হয়েছে (${localizeDigits(textRes.pageCount, language)} পৃষ্ঠা)।`
                : `Extracted embedded text (${textRes.pageCount} pages).`,
            );
            return;
          }
          // Fall back to scanned PDF OCR automatically!
        }

        const pdfOcr = await runScannedPdfOcr(selectedFile, ocrLang, {
          maxPages: 12,
          extractTable: isTableMode,
          cancelSignal: cancelRef.current,
          onProgress: (u) => {
            setProgress(u.progress);
            setStatusNote(
              u.page && u.totalPages
                ? isBn
                  ? `পৃষ্ঠা ${localizeDigits(u.page, language)}/${localizeDigits(u.totalPages, language)} পড়া হচ্ছে…`
                  : `Reading page ${u.page}/${u.totalPages}…`
                : u.status,
            );
          },
        });
        setResultText(pdfOcr.text);
        setConfidence(pdfOcr.confidence);
        setTableRows(pdfOcr.tableRows);
        setStatusNote(
          isBn
            ? `স্ক্যান করা PDF OCR সম্পন্ন (${localizeDigits(pdfOcr.processedPages, language)} পৃষ্ঠা)।`
            : `Scanned PDF OCR finished (${pdfOcr.processedPages} pages).`,
        );
      } else {
        const res = await runImageOcr(selectedFile, ocrLang, {
          extractTable: isTableMode,
          cancelSignal: cancelRef.current,
          onProgress: (u) => {
            setProgress(u.progress);
            setStatusNote(u.status);
          },
        });
        setResultText(res.text);
        setConfidence(res.confidence);
        setTableRows(res.tableRows);
        setStatusNote(
          isBn
            ? `OCR সম্পন্ন! (নির্ভুলতা ~${localizeDigits(res.confidence, language)}%)`
            : `OCR finished (~${res.confidence}% confidence).`,
        );
      }
    } catch (err) {
      if (err instanceof Error && err.message === 'CANCELLED') return;
      setError(
        err instanceof Error
          ? err.message
          : isBn
            ? 'OCR করতে সমস্যা হয়েছে।'
            : 'OCR failed.',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleRunAiOcr = async () => {
    if (!selectedFile || !selectedFile.type.startsWith('image/')) {
      setError(
        isBn
          ? 'AI OCR / টেবিল বের করার জন্য একটি ছবি নির্বাচন করুন।'
          : 'Select an image file to run AI OCR.',
      );
      return;
    }

    setBusy(true);
    setProgress(40);
    setError(null);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const res = typeof reader.result === 'string' ? reader.result : '';
          resolve(res.split(',')[1] ?? '');
        };
        reader.onerror = () => reject(new Error('Failed to read image'));
        reader.readAsDataURL(selectedFile);
      });

      const mime =
        selectedFile.type === 'image/png' || selectedFile.type === 'image/webp'
          ? selectedFile.type
          : 'image/jpeg';

      const aiRes = await runAiOcrExtract({
        imageBase64: base64,
        mimeType: mime,
        mode: isTableMode ? 'table' : 'text',
        languageHint:
          ocrLang === 'ben'
            ? 'Bengali (বাংলা)'
            : ocrLang === 'ara'
              ? 'Arabic'
              : ocrLang === 'eng'
                ? 'English'
                : 'Bangla and English',
        accessToken: session?.access_token,
      });

      if (aiRes.error || !aiRes.data) {
        setError(aiRes.error || 'AI OCR failed.');
        return;
      }

      setResultText(aiRes.data.text);
      if (aiRes.data.rows.length > 0) {
        setTableRows(aiRes.data.rows);
      }
      setStatusNote(isBn ? 'AI OCR বিশ্লেষণ সম্পন্ন হয়েছে!' : 'AI OCR completed.');
    } finally {
      setBusy(false);
      setProgress(0);
    }
  };

  const handleExportPdf = async () => {
    if (!resultText.trim()) return;
    const pdfBytes = await renderUnicodeTextToPdf(resultText, {
      title: isBn ? 'OCR এক্সট্রাক্ট করা নথি' : 'OCR Extracted Document',
      dir: ocrLang === 'ara' ? 'rtl' : 'ltr',
    });
    downloadUint8Array(pdfBytes, 'ocr-extracted.pdf');
  };

  return (
    <div className="space-y-4">
      <input
        ref={imgInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => {
          handleFileChosen(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={camInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          handleFileChosen(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={pdfInputRef}
        type="file"
        accept="application/pdf"
        className="hidden"
        onChange={(e) => {
          handleFileChosen(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Upload & Language Bar */}
      <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant={isPdfPrimary ? 'secondary' : 'primary'}
            size="sm"
            onClick={() => imgInputRef.current?.click()}
          >
            <ImagePlus className="h-4 w-4" />
            <span>{isBn ? 'ছবি নির্বাচন' : 'Choose Image'}</span>
          </Button>
          <Button variant="secondary" size="sm" onClick={() => camInputRef.current?.click()}>
            <Camera className="h-4 w-4" />
            <span>{isBn ? 'ক্যামেরা' : 'Camera'}</span>
          </Button>
          <Button
            variant={isPdfPrimary ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => pdfInputRef.current?.click()}
          >
            <FileText className="h-4 w-4" />
            <span>{isBn ? 'PDF নির্বাচন' : 'Choose PDF'}</span>
          </Button>

          <Select
            value={ocrLang}
            onChange={(e) => setOcrLang(e.target.value as OcrLanguageCode)}
            className="h-9 min-h-[36px] text-xs w-44"
          >
            <option value="ben+eng">{isBn ? 'বাংলা + ইংরেজি মিশ্র' : 'Bangla + English'}</option>
            <option value="ben">{isBn ? 'শুধু বাংলা (ben)' : 'Bangla (ben)'}</option>
            <option value="eng">{isBn ? 'শুধু ইংরেজি (eng)' : 'English (eng)'}</option>
            <option value="ara">{isBn ? 'আরবি (ara)' : 'Arabic (ara)'}</option>
          </Select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {busy ? (
            <Button variant="danger" size="sm" onClick={handleCancel}>
              <X className="h-3.5 w-3.5" />
              <span>{isBn ? 'বাতিল' : 'Cancel'}</span>
            </Button>
          ) : (
            <>
              <Button
                variant="primary"
                size="sm"
                disabled={!selectedFile}
                onClick={() => void handleRunOcr()}
              >
                <span>{isBn ? 'টেক্সট বের করুন (OCR)' : 'Run Browser OCR'}</span>
              </Button>
              {selectedFile?.type.startsWith('image/') && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleRunAiOcr()}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>{isBn ? 'AI OCR (টেবিল/নিখুঁত)' : 'AI OCR'}</span>
                </Button>
              )}
              {(selectedFile || resultText) && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setSelectedFile(null);
                    setPreviewUrl(null);
                    setResultText('');
                    setTableRows([]);
                    setConfidence(null);
                    setStatusNote(null);
                    setError(null);
                  }}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>{isBn ? 'রিসেট' : 'Reset'}</span>
                </Button>
              )}
            </>
          )}
        </div>
      </Card>

      {busy && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[#475569] dark:text-[#94A3B8]">
            <span className="flex items-center gap-1.5">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-violet-600" />
              <span>{statusNote || (isBn ? 'OCR প্রসেসিং চলছে…' : 'Running OCR…')}</span>
            </span>
            <span className="font-mono tabular-nums">{progress}%</span>
          </div>
          <ProgressBar value={progress} max={100} />
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 dark:border-rose-500/30 dark:bg-rose-950/30 px-4 py-3 text-[13px] text-rose-800 dark:text-rose-200 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {!busy && statusNote && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 dark:border-emerald-500/30 dark:bg-emerald-950/30 px-4 py-2.5 text-[13px] text-emerald-800 dark:text-emerald-200 flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <Check className="h-4 w-4 shrink-0" />
            <span>{statusNote}</span>
          </span>
          {confidence !== null && (
            <span className="font-mono tabular-nums text-xs">
              {localizeDigits(confidence, language)}%
            </span>
          )}
        </div>
      )}

      {/* Workspace Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {selectedFile && (
          <Card className="lg:col-span-5 p-4 space-y-2.5">
            <div className="text-xs font-semibold truncate">{selectedFile.name}</div>
            {previewUrl ? (
              <div className="rounded-xl overflow-hidden bg-slate-100 dark:bg-[#0B1120] border border-[#E2E8F0] dark:border-[#273651] flex items-center justify-center min-h-[220px]">
                <img src={previewUrl} alt={selectedFile.name} className="max-h-96 object-contain" />
              </div>
            ) : (
              <div className="rounded-xl bg-slate-50 dark:bg-[#0F172A] border border-[#E2E8F0] dark:border-[#273651] p-6 text-center text-xs text-[#475569] dark:text-[#94A3B8]">
                <FileText className="h-8 w-8 mx-auto mb-2 text-violet-600" />
                {isBn ? 'PDF নির্বাচিত। উপরের "টেক্সট বের করুন" বাটনে ক্লিক করুন।' : 'PDF selected. Click Run OCR above.'}
              </div>
            )}
          </Card>
        )}

        <Card className={`${selectedFile ? 'lg:col-span-7' : 'lg:col-span-12'} p-4 space-y-3`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold">
              {isBn ? 'বের করা টেক্সট (সম্পাদনাযোগ্য)' : 'Extracted Text (Editable)'}
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                variant="ghost"
                size="sm"
                onClick={() =>
                  setResultText((prev) =>
                    normalizeBanglaUnicode(prev.replace(/[ \t]+/g, ' ').trim()),
                  )
                }
              >
                {isBn ? 'বাংলা ও স্পেস ঠিক করুন' : 'Clean Text'}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={!resultText}
                onClick={() => void navigator.clipboard?.writeText(resultText)}
              >
                <Copy className="h-3.5 w-3.5" />
                <span>{isBn ? 'কপি' : 'Copy'}</span>
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={!resultText}
                onClick={() =>
                  downloadBlob(
                    new Blob([resultText], { type: 'text/plain;charset=utf-8' }),
                    'ocr-extracted.txt',
                  )
                }
              >
                <Download className="h-3.5 w-3.5" />
                <span>TXT</span>
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={!resultText}
                onClick={() => void handleExportPdf()}
              >
                <FileDown className="h-3.5 w-3.5" />
                <span>PDF</span>
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={!resultText}
                onClick={() => void shareOrCopyOutput({ title: 'OCR Result', text: resultText })}
              >
                <Share2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>

          <textarea
            value={resultText}
            onChange={(e) => setResultText(e.target.value)}
            dir={ocrLang === 'ara' ? 'rtl' : 'ltr'}
            rows={12}
            placeholder={
              isBn
                ? 'ছবি বা স্ক্যান করা PDF নির্বাচন করে OCR চালালে এখানে টেক্সট দেখা যাবে; অথবা সরাসরি পেস্ট করে সম্পাদনা ও PDF/TXT সংরক্ষণ করুন…'
                : 'Extracted OCR text will appear here for editing, copying, and PDF/TXT export…'
            }
            className="w-full rounded-xl border border-[#CBD5E1] dark:border-[#334666] bg-white dark:bg-[#0F172A] p-3.5 text-[14px] leading-[1.7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/40"
          />
        </Card>
      </div>

      {/* Table Data View when table rows exist */}
      {tableRows.length > 0 && (
        <Card className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold">
              {isBn
                ? `শনাক্তকৃত টেবিল (${localizeDigits(tableRows.length, language)} সারি)`
                : `Extracted Table (${tableRows.length} rows)`}
            </span>
            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                downloadBlob(
                  new Blob([tableRowsToCsv(tableRows)], { type: 'text/csv;charset=utf-8' }),
                  'extracted-table.csv',
                )
              }
            >
              <Download className="h-3.5 w-3.5" />
              <span>CSV</span>
            </Button>
          </div>
          <div className="overflow-x-auto rounded-xl border border-[#DDE4F0] dark:border-[#273651]">
            <table className="w-full text-xs text-left">
              <tbody>
                {tableRows.map((row, rIdx) => (
                  <tr
                    key={rIdx}
                    className="border-b last:border-b-0 border-[#E2E8F0] dark:border-[#273651]"
                  >
                    {row.map((cell, cIdx) => (
                      <td
                        key={cIdx}
                        className="px-3 py-2 border-r last:border-r-0 border-[#E2E8F0] dark:border-[#273651]"
                      >
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
