import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Copy,
  Download,
  Eraser,
  EyeOff,
  Hash,
  ImagePlus,
  Square,
  Undo2,
} from 'lucide-react';

type DrawTool = 'rect' | 'arrow' | 'badge' | 'redact';

type AnnotationOp =
  | { type: 'rect'; x: number; y: number; w: number; h: number }
  | { type: 'arrow'; x1: number; y1: number; x2: number; y2: number }
  | { type: 'badge'; x: number; y: number; num: number }
  | { type: 'redact'; x: number; y: number; w: number; h: number };

interface CanvasAnnotatorTabProps {
  isActive: boolean;
}

export const CanvasAnnotatorTab = React.memo(function CanvasAnnotatorTab({
  isActive,
}: CanvasAnnotatorTabProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const imageRef = useRef<HTMLImageElement | null>(null);
  const opsRef = useRef<AnnotationOp[]>([]);
  const draftOpRef = useRef<AnnotationOp | null>(null);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const toolRef = useRef<DrawTool>('rect');

  const [tool, setTool] = useState<DrawTool>('rect');
  const [hasImage, setHasImage] = useState(false);
  const [opCount, setOpCount] = useState(0);
  const [copied, setCopied] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    toolRef.current = tool;
  }, [tool]);

  const drawOp = useCallback((ctx: CanvasRenderingContext2D, op: AnnotationOp, scaleRef: number) => {
    const strokeW = Math.max(3, Math.round(scaleRef * 3.5));

    if (op.type === 'rect') {
      ctx.save();
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = strokeW;
      ctx.strokeRect(op.x, op.y, op.w, op.h);
      ctx.restore();
    } else if (op.type === 'redact') {
      ctx.save();
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(op.x, op.y, op.w, op.h);
      ctx.restore();
    } else if (op.type === 'arrow') {
      const dx = op.x2 - op.x1;
      const dy = op.y2 - op.y1;
      const len = Math.hypot(dx, dy);
      if (len < 4) return;
      const angle = Math.atan2(dy, dx);
      const headLen = Math.max(14, strokeW * 4.2);

      ctx.save();
      ctx.strokeStyle = '#ef4444';
      ctx.fillStyle = '#ef4444';
      ctx.lineWidth = strokeW;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(op.x1, op.y1);
      ctx.lineTo(op.x2 - Math.cos(angle) * (headLen * 0.5), op.y2 - Math.sin(angle) * (headLen * 0.5));
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(op.x2, op.y2);
      ctx.lineTo(
        op.x2 - headLen * Math.cos(angle - Math.PI / 6),
        op.y2 - headLen * Math.sin(angle - Math.PI / 6)
      );
      ctx.lineTo(
        op.x2 - headLen * Math.cos(angle + Math.PI / 6),
        op.y2 - headLen * Math.sin(angle + Math.PI / 6)
      );
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else if (op.type === 'badge') {
      const radius = Math.max(14, Math.round(scaleRef * 15));
      ctx.save();
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(op.x, op.y, radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(2, Math.round(scaleRef * 2));
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = `700 ${Math.round(radius * 1.15)}px "JetBrains Mono", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(op.num), op.x, op.y + 1);
      ctx.restore();
    }
  }, []);

  const renderCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    const img = imageRef.current;
    if (!canvas || !img) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const scaleRef = Math.max(1, canvas.width / 960);
    for (const op of opsRef.current) {
      drawOp(ctx, op, scaleRef);
    }
    if (draftOpRef.current) {
      drawOp(ctx, draftOpRef.current, scaleRef);
    }
  }, [drawOp]);

  const scheduleRender = useCallback(() => {
    if (rafIdRef.current !== null) return;
    rafIdRef.current = window.requestAnimationFrame(() => {
      rafIdRef.current = null;
      renderCanvas();
    });
  }, [renderCanvas]);

  const loadImageBlob = useCallback(
    (blob: Blob) => {
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        const canvas = canvasRef.current;
        if (!canvas) return;
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        imageRef.current = img;
        opsRef.current = [];
        draftOpRef.current = null;
        setOpCount(0);
        setHasImage(true);
        setStatusMessage(null);
        renderCanvas();
      };
      img.src = url;
    },
    [renderCanvas]
  );

  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      if (!isActive) return;
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            loadImageBlob(file);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [isActive, loadImageBlob]);

  useEffect(() => {
    return () => {
      if (rafIdRef.current !== null) {
        window.cancelAnimationFrame(rafIdRef.current);
      }
    };
  }, []);

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!hasImage) return;
    const pt = getCanvasPoint(e);
    const activeTool = toolRef.current;

    if (activeTool === 'badge') {
      const nextNum =
        opsRef.current.filter((op) => op.type === 'badge').length + 1;
      opsRef.current.push({ type: 'badge', x: pt.x, y: pt.y, num: nextNum });
      setOpCount(opsRef.current.length);
      scheduleRender();
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartRef.current = pt;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const start = dragStartRef.current;
    if (!start) return;
    const pt = getCanvasPoint(e);
    const activeTool = toolRef.current;

    if (activeTool === 'rect' || activeTool === 'redact') {
      draftOpRef.current = {
        type: activeTool,
        x: Math.min(start.x, pt.x),
        y: Math.min(start.y, pt.y),
        w: Math.abs(pt.x - start.x),
        h: Math.abs(pt.y - start.y),
      };
    } else if (activeTool === 'arrow') {
      draftOpRef.current = {
        type: 'arrow',
        x1: start.x,
        y1: start.y,
        x2: pt.x,
        y2: pt.y,
      };
    }
    scheduleRender();
  };

  const handlePointerUp = () => {
    if (!dragStartRef.current) return;
    dragStartRef.current = null;
    if (draftOpRef.current) {
      const op = draftOpRef.current;
      const isValid =
        op.type === 'arrow'
          ? Math.hypot(op.x2 - op.x1, op.y2 - op.y1) > 4
          : op.type === 'rect' || op.type === 'redact'
          ? op.w > 3 && op.h > 3
          : true;
      if (isValid) {
        opsRef.current.push(op);
        setOpCount(opsRef.current.length);
      }
      draftOpRef.current = null;
      scheduleRender();
    }
  };

  const handleUndo = () => {
    if (opsRef.current.length === 0) return;
    opsRef.current.pop();
    setOpCount(opsRef.current.length);
    scheduleRender();
  };

  const handleClearDrawings = () => {
    opsRef.current = [];
    draftOpRef.current = null;
    setOpCount(0);
    scheduleRender();
  };

  const handleCopyPng = async () => {
    const canvas = canvasRef.current;
    if (!canvas || !hasImage) return;
    canvas.toBlob(async (blob) => {
      if (!blob) return;
      try {
        await navigator.clipboard.write([
          new ClipboardItem({ 'image/png': blob }),
        ]);
        setCopied(true);
        setStatusMessage(null);
        window.setTimeout(() => setCopied(false), 1800);
      } catch {
        setStatusMessage('クリップボード書き込みがブラウザに拒否されました。PNGダウンロードをご利用ください。');
      }
    }, 'image/png');
  };

  const handleDownloadPng = () => {
    const canvas = canvasRef.current;
    if (!canvas || !hasImage) return;
    const link = document.createElement('a');
    link.download = `infodesk-annotated-${Date.now()}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('image/')) {
      loadImageBlob(file);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      {/* ツールバー */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'rect' as DrawTool, label: '赤枠', icon: Square },
            { id: 'arrow' as DrawTool, label: '矢印', icon: ArrowUpRight },
            { id: 'badge' as DrawTool, label: '連番バッジ', icon: Hash },
            { id: 'redact' as DrawTool, label: '黒塗りマスク', icon: EyeOff },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTool(id)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                tool === id
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-blue-400'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          ))}

          <span className="mx-1 h-4 w-px bg-slate-200 dark:bg-slate-700" />

          <button
            type="button"
            onClick={handleUndo}
            disabled={!hasImage || opCount === 0}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 disabled:opacity-40 hover:border-slate-400 cursor-pointer"
          >
            <Undo2 className="w-3.5 h-3.5" />
            <span>1つ戻す</span>
          </button>
          <button
            type="button"
            onClick={handleClearDrawings}
            disabled={!hasImage || opCount === 0}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 disabled:opacity-40 hover:text-rose-600 cursor-pointer"
          >
            <Eraser className="w-3.5 h-3.5" />
            <span>描画クリア</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) loadImageBlob(file);
              e.target.value = '';
            }}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-blue-500 whitespace-nowrap cursor-pointer"
          >
            <ImagePlus className="w-3.5 h-3.5" />
            <span>画像を開く</span>
          </button>

          <button
            type="button"
            onClick={handleCopyPng}
            disabled={!hasImage}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-40 transition-colors whitespace-nowrap cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'クリップボードへコピー済' : '加工画像をコピー'}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadPng}
            disabled={!hasImage}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 disabled:opacity-40 hover:border-blue-500 whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>PNG保存</span>
          </button>
        </div>
      </div>

      {statusMessage && (
        <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-900 rounded px-3 py-1.5">
          {statusMessage}
        </p>
      )}

      {/* Canvasエリア */}
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={handleDrop}
        className="relative flex items-center justify-center min-h-[380px] rounded-md border border-dashed border-slate-300 dark:border-slate-700 bg-slate-100/70 dark:bg-slate-950/60 p-3 overflow-auto"
      >
        {!hasImage && (
          <div className="text-center space-y-2 py-10 px-4">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
              Ctrl+V でスクリーンショットを貼り付け
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              または画像をドラッグ＆ドロップ / 右上の「画像を開く」から読み込みます（メモリ内処理・サーバー保存なし）
            </p>
          </div>
        )}

        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className={`max-w-full max-h-[520px] h-auto rounded shadow-sm touch-none ${
            hasImage ? 'block cursor-crosshair' : 'hidden'
          }`}
        />
      </div>
    </div>
  );
});
