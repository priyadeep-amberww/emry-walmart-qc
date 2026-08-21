import React, { useState } from 'react';
import { X, ZoomIn, ZoomOut, ExternalLink, Image as ImageIcon } from 'lucide-react';

interface ImageCompareModalProps {
  isOpen: boolean;
  onClose: () => void;
  ejdUrl: string;
  walmartUrl: string;
  similarityScore: number;
  title?: string;
}

export const ImageCompareModal: React.FC<ImageCompareModalProps> = ({
  isOpen,
  onClose,
  ejdUrl,
  walmartUrl,
  similarityScore,
  title,
}) => {
  const [zoomLevel, setZoomLevel] = useState<number>(1);

  if (!isOpen) return null;

  const scoreColor =
    similarityScore >= 70
      ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40'
      : similarityScore >= 50
      ? 'bg-amber-500/20 text-amber-400 border-amber-500/40'
      : 'bg-rose-500/20 text-rose-400 border-rose-500/40';

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-surface-900 border border-surface-700 rounded-2xl w-full max-w-5xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-surface-800 bg-surface-950/60">
          <div className="flex items-center space-x-3">
            <ImageIcon className="w-5 h-5 text-brand-400" />
            <div>
              <h2 className="text-sm font-bold text-slate-100">Perceptual Image Hash Inspector</h2>
              {title && <p className="text-xs text-slate-400 truncate max-w-xl">{title}</p>}
            </div>
          </div>

          <div className="flex items-center space-x-3">
            <div className={`px-3 py-1 rounded-full text-xs font-mono font-bold border ${scoreColor}`}>
              Similarity: {similarityScore > 0 ? `${similarityScore.toFixed(0)}%` : 'N/A'}
            </div>

            {/* Zoom Controls */}
            <div className="flex items-center space-x-1 bg-surface-800 rounded-lg p-1 border border-surface-700">
              <button
                onClick={() => setZoomLevel((z) => Math.max(0.5, z - 0.25))}
                className="p-1 text-slate-300 hover:text-white rounded hover:bg-surface-700"
                title="Zoom Out"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <span className="text-[11px] font-mono px-1.5 text-slate-400 font-bold">
                {Math.round(zoomLevel * 100)}%
              </span>
              <button
                onClick={() => setZoomLevel((z) => Math.min(3, z + 0.25))}
                className="p-1 text-slate-300 hover:text-white rounded hover:bg-surface-700"
                title="Zoom In"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
            </div>

            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-surface-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Side-by-side Images Container */}
        <div className="p-6 overflow-auto flex-1 grid grid-cols-2 gap-6 bg-surface-950/40">
          {/* Left: Vendor (EJD) Image */}
          <div className="flex flex-col bg-surface-900/90 rounded-xl border border-surface-800 overflow-hidden shadow-inner">
            <div className="px-4 py-2 bg-surface-950/80 border-b border-surface-800 flex items-center justify-between">
              <span className="text-xs font-bold text-brand-400">Vendor Image (EJD Portal)</span>
              {ejdUrl && (
                <a
                  href={ejdUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-slate-400 hover:text-brand-300 text-xs flex items-center gap-1"
                >
                  <span>Open URL</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
            <div className="p-4 flex-1 flex items-center justify-center min-h-[300px] overflow-hidden bg-black/30">
              {ejdUrl ? (
                <img
                  src={ejdUrl}
                  alt="EJD Product"
                  style={{ transform: `scale(${zoomLevel})` }}
                  className="max-h-[360px] max-w-full object-contain rounded transition-transform duration-150"
                  onError={(e) => {
                    (e.target as HTMLElement).style.display = 'none';
                  }}
                />
              ) : (
                <div className="text-slate-500 text-xs flex flex-col items-center gap-2">
                  <ImageIcon className="w-8 h-8 opacity-40" />
                  <span>No Vendor Image URL</span>
                </div>
              )}
            </div>
          </div>

          {/* Right: Walmart Marketplace Image */}
          <div className="flex flex-col bg-surface-900/90 rounded-xl border border-surface-800 overflow-hidden shadow-inner">
            <div className="px-4 py-2 bg-surface-950/80 border-b border-surface-800 flex items-center justify-between">
              <span className="text-xs font-bold text-blue-400">Walmart Listing Image</span>
              {walmartUrl && (
                <a
                  href={walmartUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-slate-400 hover:text-blue-300 text-xs flex items-center gap-1"
                >
                  <span>Open URL</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
            <div className="p-4 flex-1 flex items-center justify-center min-h-[300px] overflow-hidden bg-black/30">
              {walmartUrl ? (
                <img
                  src={walmartUrl}
                  alt="Walmart Product"
                  style={{ transform: `scale(${zoomLevel})` }}
                  className="max-h-[360px] max-w-full object-contain rounded transition-transform duration-150"
                  onError={(e) => {
                    (e.target as HTMLElement).style.display = 'none';
                  }}
                />
              ) : (
                <div className="text-slate-500 text-xs flex flex-col items-center gap-2">
                  <ImageIcon className="w-8 h-8 opacity-40" />
                  <span>No Walmart Image URL</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer info */}
        <div className="px-6 py-3 bg-surface-950 border-t border-surface-800 flex items-center justify-between text-xs text-slate-400">
          <span>
            Algorithm: <b className="text-slate-300">dHash (Difference) + pHash (Average/Frequency)</b>
          </span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-surface-800 hover:bg-surface-700 text-slate-200 rounded-lg font-semibold transition-colors"
          >
            Close Inspector
          </button>
        </div>
      </div>
    </div>
  );
};
