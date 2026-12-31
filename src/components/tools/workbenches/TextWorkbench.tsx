import { useMemo, useState } from 'react';
import { diffLines } from 'diff';
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  FileDown,
  Loader2,
  RotateCcw,
  Share2,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../../../context/AppContext';
import { useAuth } from '../../../context/AuthContext';
import { localizeDigits } from '../../../utils/formatters';
import {
  convertBijoyToUnicode,
  convertUnicodeToBijoy,
  normalizeBanglaUnicode,
  runLocalBanglaSpellCheck,
  runLocalEnglishGrammarCheck,
  transliterateBanglaToRoman,
} from '../../../utils/banglaConverter';
import { runAiProofread, type AiProofreadIssue } from '../../../services/toolsAiService';
import { canvasToBlob, renderStyledTextCardCanvas } from '../../../utils/imageProcessing';
import {
  downloadBlob,
  downloadUint8Array,
  renderUnicodeTextToPdf,
  shareOrCopyOutput,
} from '../../../utils/toolExportUtils';
import { Card } from '../../ui/Card';
import { Button } from '../../ui/Button';
import { Input, Select } from '../../ui/Input';

export function TextWorkbench({ toolId }: { toolId: string }) {
  const { language } = useApp();
  const { session } = useAuth();
  const isBn = language === 'bn';

  const [text, setText] = useState('');
  const [secondaryText, setSecondaryText] = useState(''); // For Diff Compare or Output
  const [findStr, setFindStr] = useState('');
  const [replaceStr, setReplaceStr] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [useRegex, setUseRegex] = useState(false);

  // Format & Export controls
  const [pdfTitle, setPdfTitle] = useState('');
  const [imgBg, setImgBg] = useState('#0F172A');
  const [imgFg, setImgFg] = useState('#F8FAFC');
  const [imgSize, setImgSize] = useState(28);
  const [imgAlign, setImgAlign] = useState<'left' | 'center' | 'right'>('left');
  const [digitMode, setDigitMode] = useState<'keep' | 'to-bn' | 'to-en'>('keep');
  const [prefixStr, setPrefixStr] = useState('');
  const [suffixStr, setSuffixStr] = useState('');

  // Proofread & Export state
  const [issues, setIssues] = useState<AiProofreadIssue[]>([]);
  const [summary, setSummary] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [previewImgUrl, setPreviewImgUrl] = useState<string | null>(null);

  const stats = useMemo(() => {
    const trimmed = text.trim();
    const words = trimmed ? trimmed.split(/\s+/).filter(Boolean).length : 0;
    const charsWithSpaces = text.length;
    const charsNoSpaces = text.replace(/\s/g, '').length;
    const linesArr = text.length === 0 ? [] : text.split(/\r?\n/);
    const nonEmptyLines = linesArr.filter((l) => l.trim().length > 0).length;
    const blankLines = linesArr.length - nonEmptyLines;
    const sentences = trimmed
      ? trimmed.split(/[.!?।]+/).filter((s) => s.trim().length > 0).length
      : 0;
    const paragraphs = trimmed
      ? trimmed.split(/\n\s*\n/).filter((p) => p.trim().length > 0).length
      : 0;
    const utf8Bytes = new TextEncoder().encode(text).length;
    const readMinutes = Math.max(1, Math.ceil(words / 200));

    return {
      words,
      charsWithSpaces,
      charsNoSpaces,
      totalLines: linesArr.length,
      nonEmptyLines,
      blankLines,
      sentences,
      paragraphs,
      utf8Bytes,
      readMinutes,
    };
  }, [text]);

  const diffChunks = useMemo(() => {
    if (toolId !== 'txt-diff') return [];
    return diffLines(text, secondaryText);
  }, [toolId, text, secondaryText]);

  const diffStats = useMemo(() => {
    if (toolId !== 'txt-diff') return { added: 0, removed: 0, similarity: 100 };
    let added = 0;
    let removed = 0;
    let unchanged = 0;
    for (const part of diffChunks) {
      const len = part.value.length;
      if (part.added) added += len;
      else if (part.removed) removed += len;
      else unchanged += len;
    }
    const total = added + removed + unchanged;
    const similarity = total === 0 ? 100 : Math.round((unchanged / total) * 100);
    return { added, removed, similarity };
  }, [toolId, diffChunks]);

  const copyText = async (val: string) => {
    if (!val || !navigator.clipboard) return;
    await navigator.clipboard.writeText(val);
    setStatus(isBn ? 'ক্লিপবোর্ডে কপি হয়েছে!' : 'Copied to clipboard.');
  };

  const applyCase = (mode: 'upper' | 'lower' | 'title' | 'sentence' | 'toggle' | 'snake') => {
    let next = text;
    if (mode === 'upper') next = text.toUpperCase();
    else if (mode === 'lower') next = text.toLowerCase();
    else if (mode === 'title') {
      next = text.replace(/\S+/g, (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
    } else if (mode === 'sentence') {
      next = text.toLowerCase().replace(/(^\s*\w|[.!?]\s+\w)/g, (c) => c.toUpperCase());
    } else if (mode === 'toggle') {
      next = Array.from(text)
        .map((c) => (c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase()))
        .join('');
    } else if (mode === 'snake') {
      next = text.trim().toLowerCase().replace(/\s+/g, '_');
    }
    setText(next);
    setStatus(isBn ? 'টেক্সট রূপান্তরিত হয়েছে।' : 'Case converted.');
  };

  const handleSort = (mode: 'az' | 'za' | 'len-asc' | 'num' | 'reverse') => {
    const lines = text.split(/\r?\n/);
    let sorted: string[];
    if (mode === 'az') sorted = [...lines].sort((a, b) => a.localeCompare(b, 'bn'));
    else if (mode === 'za') sorted = [...lines].sort((a, b) => b.localeCompare(a, 'bn'));
    else if (mode === 'len-asc') sorted = [...lines].sort((a, b) => a.length - b.length);
    else if (mode === 'num') sorted = [...lines].sort((a, b) => (parseFloat(a) || 0) - (parseFloat(b) || 0));
    else sorted = [...lines].reverse();
    setText(sorted.join('\n'));
    setStatus(isBn ? 'লাইনগুলো সাজানো হয়েছে।' : 'Lines sorted.');
  };

  const handleFindReplace = () => {
    if (!findStr) return;
    try {
      const flags = caseSensitive ? 'g' : 'gi';
      const pattern = useRegex
        ? new RegExp(findStr, flags)
        : new RegExp(findStr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), flags);
      const next = text.replace(pattern, replaceStr);
      setText(next);
      setStatus(isBn ? 'প্রতিস্থাপন সম্পন্ন হয়েছে।' : 'Replaced matches.');
      setError(null);
    } catch {
      setError(isBn ? 'অবৈধ RegEx প্যাটার্ন।' : 'Invalid regular expression.');
    }
  };

  const handleLocalProofread = () => {
    setError(null);
    const res =
      toolId === 'txt-bn-spell'
        ? runLocalBanglaSpellCheck(text)
        : runLocalEnglishGrammarCheck(text);
    setSecondaryText(res.correctedText);
    setIssues(res.issues);
    setSummary(
      res.issues.length > 0
        ? isBn
          ? `লোকাল চেকারে ${localizeDigits(res.issues.length, language)}টি সংশোধন পাওয়া গেছে।`
          : `Found ${res.issues.length} quick local suggestion(s).`
        : isBn
          ? 'লোকাল নিয়মে কোনো সাধারণ ভুল পাওয়া যায়নি। গভীর যাচাইয়ের জন্য AI চেক ব্যবহার করুন।'
          : 'No basic local issues found. Try AI Deep Check for contextual grammar.',
    );
  };

  const handleAiProofread = async () => {
    setBusy(true);
    setError(null);
    setStatus(null);
    const res = await runAiProofread({
      text,
      mode: toolId === 'txt-bn-spell' ? 'bn-spell' : 'en-grammar',
      accessToken: session?.access_token,
    });
    setBusy(false);
    if (res.error || !res.data) {
      setError(res.error || 'AI proofreading failed.');
      return;
    }
    setSecondaryText(res.data.correctedText);
    setIssues(res.data.issues);
    setSummary(res.data.summary);
    setStatus(isBn ? 'AI বানান ও ব্যাকরণ যাচাই সম্পন্ন!' : 'AI proofreading complete.');
  };

  const handleExportPdf = async () => {
    if (!text.trim()) {
      setError(isBn ? 'PDF তৈরি করতে কিছু লিখুন।' : 'Enter text first.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const pdfBytes = await renderUnicodeTextToPdf(text, {
        title: pdfTitle || undefined,
        fontSize: 23,
      });
      downloadUint8Array(pdfBytes, 'career-desk-text.pdf');
      setStatus(isBn ? 'ইউনিকোড PDF ডাউনলোড হয়েছে!' : 'PDF downloaded.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PDF export failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleExportImage = async () => {
    if (!text.trim()) {
      setError(isBn ? 'ছবি তৈরি করতে কিছু লিখুন।' : 'Enter text first.');
      return;
    }
    const canvas = renderStyledTextCardCanvas(text, {
      bgColor: imgBg,
      textColor: imgFg,
      fontSize: imgSize,
      align: imgAlign,
      padding: 56,
      width: 1080,
    });
    const blob = await canvasToBlob(canvas, 'image/png', 1);
    setPreviewImgUrl(URL.createObjectURL(blob));
    downloadBlob(blob, 'career-desk-text-card.png');
    setStatus(isBn ? 'টেক্সট কার্ড ছবি ডাউনলোড হয়েছে!' : 'Text image downloaded.');
  };

  return (
    <div className="space-y-4">
      {/* Live Counters Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5">
        {[
          { label: isBn ? 'শব্দ' : 'Words', val: stats.words },
          { label: isBn ? 'অক্ষর' : 'Chars', val: stats.charsWithSpaces },
          { label: isBn ? 'স্পেস ছাড়া' : 'No Space', val: stats.charsNoSpaces },
          { label: isBn ? 'বাক্য' : 'Sentences', val: stats.sentences },
          { label: isBn ? 'অনুচ্ছেদ' : 'Paragraphs', val: stats.paragraphs },
          { label: isBn ? 'লাইন' : 'Lines', val: stats.totalLines },
        ].map((item) => (
          <Card key={item.label} className="px-3 py-2.5 text-center">
            <div className="text-lg font-bold font-mono tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
              {localizeDigits(item.val, language)}
            </div>
            <div className="text-[11.5px] text-[#475569] dark:text-[#94A3B8]">{item.label}</div>
          </Card>
        ))}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 dark:border-rose-500/30 dark:bg-rose-950/30 px-4 py-3 text-[13px] text-rose-800 dark:text-rose-200 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {status && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 dark:border-emerald-500/30 dark:bg-emerald-950/30 px-4 py-2.5 text-[13px] text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <Check className="h-4 w-4 shrink-0" />
          <span>{status}</span>
        </div>
      )}

      {/* Tool-specific Control Toolbar */}
      <Card className="p-4 space-y-3">
        {toolId === 'txt-to-pdf' && (
          <div className="flex flex-wrap items-center gap-2">
            <Input
              value={pdfTitle}
              onChange={(e) => setPdfTitle(e.target.value)}
              placeholder={isBn ? 'ঐচ্ছিক শিরোনাম…' : 'Optional PDF title…'}
              className="max-w-xs"
            />
            <Button variant="primary" size="sm" disabled={busy} onClick={() => void handleExportPdf()}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}
              <span>{isBn ? 'PDF তৈরি ও ডাউনলোড' : 'Export PDF'}</span>
            </Button>
          </div>
        )}

        {toolId === 'txt-to-image' && (
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <label className="flex items-center gap-1.5">
              <span>{isBn ? 'ব্যাকগ্রাউন্ড:' : 'BG:'}</span>
              <input type="color" value={imgBg} onChange={(e) => setImgBg(e.target.value)} />
            </label>
            <label className="flex items-center gap-1.5">
              <span>{isBn ? 'টেক্সট:' : 'Text:'}</span>
              <input type="color" value={imgFg} onChange={(e) => setImgFg(e.target.value)} />
            </label>
            <Input
              type="number"
              min={16}
              max={64}
              value={imgSize}
              onChange={(e) => setImgSize(Number(e.target.value) || 28)}
              className="w-20 h-9 min-h-[36px]"
            />
            <Select
              value={imgAlign}
              onChange={(e) => setImgAlign(e.target.value as 'left' | 'center' | 'right')}
              className="w-28 h-9 min-h-[36px]"
            >
              <option value="left">Left</option>
              <option value="center">Center</option>
              <option value="right">Right</option>
            </Select>
            <Button variant="primary" size="sm" onClick={() => void handleExportImage()}>
              <Download className="h-3.5 w-3.5" />
              <span>{isBn ? 'ছবি তৈরি ও ডাউনলোড' : 'Export PNG'}</span>
            </Button>
          </div>
        )}

        {toolId === 'txt-case' && (
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={() => applyCase('upper')}>UPPERCASE</Button>
            <Button variant="secondary" size="sm" onClick={() => applyCase('lower')}>lowercase</Button>
            <Button variant="secondary" size="sm" onClick={() => applyCase('title')}>Title Case</Button>
            <Button variant="secondary" size="sm" onClick={() => applyCase('sentence')}>Sentence case</Button>
            <Button variant="secondary" size="sm" onClick={() => applyCase('toggle')}>tOGGLE cASE</Button>
            <Button variant="secondary" size="sm" onClick={() => applyCase('snake')}>snake_case</Button>
          </div>
        )}

        {toolId === 'txt-clean-spaces' && (
          <div className="flex flex-wrap gap-2">
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setText((prev) =>
                  prev
                    .split(/\r?\n/)
                    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
                    .join('\n')
                    .replace(/\n{3,}/g, '\n\n'),
                );
                setStatus(isBn ? 'অতিরিক্ত স্পেস পরিষ্কার হয়েছে!' : 'Extra spaces removed.');
              }}
            >
              <span>{isBn ? 'অতিরিক্ত স্পেস দূর করুন' : 'Clean Extra Spaces'}</span>
            </Button>
          </div>
        )}

        {toolId === 'txt-dedupe-lines' && (
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-1.5 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={caseSensitive}
                onChange={(e) => setCaseSensitive(e.target.checked)}
              />
              <span>{isBn ? 'Case-Sensitive' : 'Case-sensitive'}</span>
            </label>
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                const seen = new Set<string>();
                const out: string[] = [];
                for (const line of text.split(/\r?\n/)) {
                  const key = caseSensitive ? line : line.toLowerCase();
                  if (!seen.has(key)) {
                    seen.add(key);
                    out.push(line);
                  }
                }
                setText(out.join('\n'));
                setStatus(isBn ? 'ডুপ্লিকেট লাইন বাদ দেওয়া হয়েছে!' : 'Duplicate lines removed.');
              }}
            >
              <span>{isBn ? 'ডুপ্লিকেট লাইন বাদ দিন' : 'Remove Duplicates'}</span>
            </Button>
          </div>
        )}

        {toolId === 'txt-remove-empty-lines' && (
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              setText((prev) =>
                prev
                  .split(/\r?\n/)
                  .filter((line) => line.trim().length > 0)
                  .join('\n'),
              );
              setStatus(isBn ? 'খালি লাইন বাদ দেওয়া হয়েছে!' : 'Empty lines removed.');
            }}
          >
            <span>{isBn ? 'সব খালি লাইন মুছুন' : 'Remove Empty Lines'}</span>
          </Button>
        )}

        {toolId === 'txt-sort' && (
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={() => handleSort('az')}>A → Z / অ → ৎ</Button>
            <Button variant="secondary" size="sm" onClick={() => handleSort('za')}>Z → A / ৎ → অ</Button>
            <Button variant="secondary" size="sm" onClick={() => handleSort('len-asc')}>{isBn ? 'দৈর্ঘ্য অনুযায়ী' : 'By Length'}</Button>
            <Button variant="secondary" size="sm" onClick={() => handleSort('num')}>{isBn ? 'সংখ্যা অনুযায়ী' : 'Numeric'}</Button>
            <Button variant="secondary" size="sm" onClick={() => handleSort('reverse')}>{isBn ? 'উল্টো ক্রম' : 'Reverse'}</Button>
          </div>
        )}

        {toolId === 'txt-find-replace' && (
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
            <div className="sm:col-span-4">
              <Input value={findStr} onChange={(e) => setFindStr(e.target.value)} placeholder={isBn ? 'খুঁজুন…' : 'Find…'} />
            </div>
            <div className="sm:col-span-4">
              <Input value={replaceStr} onChange={(e) => setReplaceStr(e.target.value)} placeholder={isBn ? 'বদলান…' : 'Replace with…'} />
            </div>
            <div className="sm:col-span-4 flex flex-wrap items-center gap-2 text-xs">
              <label className="flex items-center gap-1 cursor-pointer">
                <input type="checkbox" checked={caseSensitive} onChange={(e) => setCaseSensitive(e.target.checked)} />
                <span>Aa</span>
              </label>
              <label className="flex items-center gap-1 cursor-pointer">
                <input type="checkbox" checked={useRegex} onChange={(e) => setUseRegex(e.target.checked)} />
                <span>.*</span>
              </label>
              <Button variant="primary" size="sm" onClick={handleFindReplace}>
                {isBn ? 'বদলান' : 'Replace All'}
              </Button>
            </div>
          </div>
        )}

        {toolId === 'txt-format' && (
          <div className="space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <Input value={prefixStr} onChange={(e) => setPrefixStr(e.target.value)} placeholder={isBn ? 'লাইনের শুরুতে যোগ (যেমন • )' : 'Line prefix…'} />
              <Input value={suffixStr} onChange={(e) => setSuffixStr(e.target.value)} placeholder={isBn ? 'লাইনের শেষে যোগ…' : 'Line suffix…'} />
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  setText((prev) =>
                    prev
                      .split(/\r?\n/)
                      .map((l) => `${prefixStr}${l}${suffixStr}`)
                      .join('\n'),
                  );
                  setStatus(isBn ? 'প্রিফিক্স/সাফিক্স যুক্ত হয়েছে।' : 'Formatted lines.');
                }}
              >
                {isBn ? 'প্রিফিক্স/সাফিক্স যোগ' : 'Apply Prefix/Suffix'}
              </Button>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setText((prev) =>
                    prev
                      .split(/\r?\n/)
                      .map((l, idx) => `${idx + 1}. ${l}`)
                      .join('\n'),
                  );
                }}
              >
                {isBn ? 'লাইন নম্বর যোগ (1. 2. 3.)' : 'Add Line Numbers'}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setText((prev) => prev.replace(/<[^>]+>/g, ''))}
              >
                {isBn ? 'HTML ট্যাগ সরান' : 'Strip HTML Tags'}
              </Button>
            </div>
          </div>
        )}

        {toolId === 'txt-bn-unicode' && (
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={digitMode}
              onChange={(e) => setDigitMode(e.target.value as typeof digitMode)}
              className="w-48 h-9 min-h-[36px] text-xs"
            >
              <option value="keep">{isBn ? 'সংখ্যা অপরিবর্তিত' : 'Keep Digits As Is'}</option>
              <option value="to-bn">{isBn ? 'সংখ্যা বাংলায় (০-৯)' : 'Convert Digits → বাংলা'}</option>
              <option value="to-en">{isBn ? 'সংখ্যা ইংরেজিতে (0-9)' : 'Convert Digits → 0-9'}</option>
            </Select>
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setText((prev) => normalizeBanglaUnicode(prev, { digitMode }));
                setStatus(isBn ? 'বাংলা ইউনিকোড ঠিক করা হয়েছে!' : 'Bangla Unicode normalized.');
              }}
            >
              {isBn ? 'ইউনিকোড ঠিক করুন' : 'Normalize Unicode'}
            </Button>
          </div>
        )}

        {(toolId === 'txt-bijoy-to-unicode' ||
          toolId === 'txt-unicode-to-bijoy' ||
          toolId === 'txt-bn-font') && (
          <div className="flex flex-wrap gap-2">
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setSecondaryText(convertBijoyToUnicode(text));
                setStatus(isBn ? 'বিজয় থেকে ইউনিকোডে রূপান্তর সম্পন্ন!' : 'Converted Bijoy → Unicode.');
              }}
            >
              {isBn ? 'বিজয় → ইউনিকোড' : 'Bijoy → Unicode'}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setSecondaryText(convertUnicodeToBijoy(text));
                setStatus(isBn ? 'ইউনিকোড থেকে বিজয়ে রূপান্তর সম্পন্ন!' : 'Converted Unicode → Bijoy.');
              }}
            >
              {isBn ? 'ইউনিকোড → বিজয়' : 'Unicode → Bijoy'}
            </Button>
            {toolId === 'txt-bn-font' && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setSecondaryText(transliterateBanglaToRoman(text));
                  setStatus(isBn ? 'রোমান / ফোনেটিক রূপান্তর সম্পন্ন!' : 'Romanized preview ready.');
                }}
              >
                {isBn ? 'ইউনিকোড → রোমান (Banglish)' : 'Unicode → Romanized'}
              </Button>
            )}
          </div>
        )}

        {(toolId === 'txt-bn-spell' || toolId === 'txt-en-grammar') && (
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" onClick={handleLocalProofread}>
              <span>{isBn ? 'তাৎক্ষণিক লোকাল চেক' : 'Instant Local Check'}</span>
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={busy || !text.trim()}
              onClick={() => void handleAiProofread()}
            >
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
              <span>{isBn ? 'AI গভীর যাচাই (API)' : 'AI Deep Check'}</span>
            </Button>
            {secondaryText && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setText(secondaryText);
                  setStatus(isBn ? 'সংশোধিত লেখা মূল বক্সে নেওয়া হয়েছে।' : 'Applied corrected text.');
                }}
              >
                <Check className="h-3.5 w-3.5" />
                <span>{isBn ? 'সংশোধন প্রয়োগ করুন' : 'Apply Fix'}</span>
              </Button>
            )}
          </div>
        )}
      </Card>

      {/* Main Editors */}
      <div
        className={`grid gap-4 ${
          toolId === 'txt-diff' ||
          toolId === 'txt-bijoy-to-unicode' ||
          toolId === 'txt-unicode-to-bijoy' ||
          toolId === 'txt-bn-font' ||
          toolId === 'txt-bn-spell' ||
          toolId === 'txt-en-grammar'
            ? 'grid-cols-1 lg:grid-cols-2'
            : 'grid-cols-1'
        }`}
      >
        <Card className="p-4 space-y-2.5">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span>
              {toolId === 'txt-diff'
                ? isBn
                  ? 'মূল টেক্সট (Original)'
                  : 'Original Text'
                : isBn
                  ? 'ইনপুট টেক্সট'
                  : 'Input Text'}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void copyText(text)}
                className="text-[#2563EB] hover:underline cursor-pointer inline-flex items-center gap-1"
              >
                <Copy className="h-3 w-3" />
                {isBn ? 'কপি' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setText('');
                  setSecondaryText('');
                  setIssues([]);
                  setSummary(null);
                  setPreviewImgUrl(null);
                }}
                className="text-[#475569] hover:text-rose-600 cursor-pointer inline-flex items-center gap-1"
              >
                <RotateCcw className="h-3 w-3" />
                {isBn ? 'মুছুন' : 'Clear'}
              </button>
            </div>
          </div>

          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={10}
            placeholder={
              toolId === 'txt-bijoy-to-unicode'
                ? isBn
                  ? 'এখানে বিজয় (SutonnyMJ) কোডে লেখা পেস্ট করুন…'
                  : 'Paste Bijoy ANSI text here…'
                : isBn
                  ? 'এখানে আপনার বাংলা বা ইংরেজি লেখা পেস্ট করুন বা লিখুন…'
                  : 'Type or paste your text here…'
            }
            className="w-full rounded-xl border border-[#CBD5E1] dark:border-[#334666] bg-white dark:bg-[#0F172A] p-3.5 text-[14px] leading-[1.68] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/40"
          />

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[#475569] dark:text-[#94A3B8] font-mono tabular-nums">
            <span>
              {isBn
                ? `খালি লাইন: ${localizeDigits(stats.blankLines, language)} · UTF-8: ${localizeDigits(stats.utf8Bytes, language)} bytes · পঠন সময় ~${localizeDigits(stats.readMinutes, language)} মি.`
                : `Blank lines: ${stats.blankLines} · UTF-8: ${stats.utf8Bytes} B · ~${stats.readMinutes} min read`}
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() =>
                  downloadBlob(
                    new Blob([text], { type: 'text/plain;charset=utf-8' }),
                    'career-desk-text.txt',
                  )
                }
              >
                <Download className="h-3.5 w-3.5" />
                <span>TXT</span>
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => void shareOrCopyOutput({ title: 'Career Desk Text', text })}
              >
                <Share2 className="h-3.5 w-3.5" />
                <span>{isBn ? 'শেয়ার' : 'Share'}</span>
              </Button>
            </div>
          </div>
        </Card>

        {(toolId === 'txt-diff' ||
          toolId === 'txt-bijoy-to-unicode' ||
          toolId === 'txt-unicode-to-bijoy' ||
          toolId === 'txt-bn-font' ||
          toolId === 'txt-bn-spell' ||
          toolId === 'txt-en-grammar') && (
          <Card className="p-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span>
                {toolId === 'txt-diff'
                  ? isBn
                    ? 'তুলনীয় টেক্সট (Modified)'
                    : 'Modified Text'
                  : isBn
                    ? 'আউটপুট / সংশোধিত লেখা'
                    : 'Output / Corrected Text'}
              </span>
              <button
                type="button"
                onClick={() => void copyText(secondaryText)}
                className="text-[#2563EB] hover:underline cursor-pointer inline-flex items-center gap-1"
              >
                <Copy className="h-3 w-3" />
                {isBn ? 'কপি' : 'Copy'}
              </button>
            </div>
            <textarea
              value={secondaryText}
              onChange={(e) => setSecondaryText(e.target.value)}
              rows={10}
              placeholder={
                toolId === 'txt-diff'
                  ? isBn
                    ? 'তুলনা করার জন্য দ্বিতীয় লেখাটি এখানে দিন…'
                    : 'Paste second text to compare…'
                  : isBn
                    ? 'রূপান্তরিত বা সংশোধিত ফলাফল এখানে দেখা যাবে…'
                    : 'Converted output will appear here…'
              }
              className="w-full rounded-xl border border-[#CBD5E1] dark:border-[#334666] bg-[#F8FAFE] dark:bg-[#0F172A] p-3.5 text-[14px] leading-[1.68] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/40"
            />
          </Card>
        )}
      </div>

      {previewImgUrl && (
        <Card className="p-4 space-y-2">
          <p className="text-xs font-semibold">{isBn ? 'তৈরিকৃত ছবির প্রিভিউ' : 'Generated Card Preview'}</p>
          <img src={previewImgUrl} alt="Text Card" className="max-h-96 rounded-xl border mx-auto" />
        </Card>
      )}

      {/* Proofreading Issue List */}
      {(summary || issues.length > 0) && (
        <Card className="p-4 space-y-2.5">
          {summary && <p className="text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC]">{summary}</p>}
          {issues.length > 0 && (
            <div className="divide-y divide-[#E2E8F0] dark:divide-[#273651] text-xs">
              {issues.map((item, idx) => (
                <div key={idx} className="py-2 flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <span className="line-through text-rose-600 mr-2">{item.original}</span>
                    <span className="font-bold text-emerald-700 dark:text-emerald-300">→ {item.suggestion}</span>
                  </div>
                  <span className="text-[#475569] dark:text-[#94A3B8]">{item.reason}</span>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* Diff Result View */}
      {toolId === 'txt-diff' && (text || secondaryText) && (
        <Card className="p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold">
              {isBn ? 'তুলনার ফলাফল (Diff)' : 'Comparison Result'}
            </span>
            <span className="font-mono tabular-nums text-[#475569] dark:text-[#94A3B8]">
              {isBn
                ? `মিল: ${localizeDigits(diffStats.similarity, language)}% · যোগ: +${localizeDigits(diffStats.added, language)} · বাদ: -${localizeDigits(diffStats.removed, language)}`
                : `Similarity: ${diffStats.similarity}% · +${diffStats.added} · -${diffStats.removed}`}
            </span>
          </div>
          <pre className="rounded-xl border border-[#DDE4F0] dark:border-[#273651] bg-[#F8FAFC] dark:bg-[#0B1120] p-3 text-xs overflow-x-auto whitespace-pre-wrap leading-relaxed font-mono">
            {diffChunks.map((part, idx) => (
              <span
                key={idx}
                className={
                  part.added
                    ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-500/25 dark:text-emerald-200 block'
                    : part.removed
                      ? 'bg-rose-100 text-rose-900 dark:bg-rose-500/25 dark:text-rose-200 block line-through'
                      : 'block text-[#334155] dark:text-[#CBD5E1]'
                }
              >
                {part.added ? '+ ' : part.removed ? '- ' : '  '}
                {part.value}
              </span>
            ))}
          </pre>
        </Card>
      )}
    </div>
  );
}
