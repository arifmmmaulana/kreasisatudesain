import React, { useState, useEffect, useMemo } from "react";
import {
  Trash2,
  RefreshCw,
  Search,
  HardDrive,
  CheckCircle2,
  AlertCircle,
  Film,
  Image as ImageIcon,
  File as FileIcon,
  Copy,
  Check,
  ExternalLink,
  Eye,
  X,
  Loader2,
  ShieldAlert,
} from "lucide-react";
import type { MediaUsageRef } from "@/lib/db";

interface StorageMediaItem {
  key: string;
  url: string;
  size: number;
  uploaded: string | null;
  contentType: string;
  mediaType: "image" | "video" | "other";
  inUse: boolean;
  usedBy: MediaUsageRef[];
}

interface StorageSummary {
  totalFiles: number;
  totalSize: number;
  usedFiles: number;
  usedSize: number;
  unusedFiles: number;
  unusedSize: number;
}

type StatusFilter = "all" | "used" | "unused";
type TypeFilter = "all" | "image" | "video";
type SortBy = "newest" | "largest" | "name";

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  let value = bytes;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex++;
  }
  return `${value >= 10 || unitIndex === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[unitIndex]}`;
}

function formatDate(iso: string | null): string {
  if (!iso) return "-";
  try {
    return new Intl.DateTimeFormat("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export default function StorageManager() {
  const [items, setItems] = useState<StorageMediaItem[]>([]);
  const [summary, setSummary] = useState<StorageSummary>({
    totalFiles: 0,
    totalSize: 0,
    usedFiles: 0,
    usedSize: 0,
    unusedFiles: 0,
    unusedSize: 0,
  });
  const [loading, setLoading] = useState(true);
  const [deletingKeys, setDeletingKeys] = useState<Set<string>>(new Set());
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());

  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<SortBy>("newest");

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [previewItem, setPreviewItem] = useState<StorageMediaItem | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadStorage = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/storage");
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Gagal memuat data storage R2");
      }
      setItems(Array.isArray(data.items) ? data.items : []);
      if (data.summary) setSummary(data.summary);
      setSelectedKeys(new Set());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat data storage");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStorage();
  }, []);

  useEffect(() => {
    if (!previewItem) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPreviewItem(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [previewItem]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = items.filter((item) => {
      if (statusFilter === "used" && !item.inUse) return false;
      if (statusFilter === "unused" && item.inUse) return false;
      if (typeFilter === "image" && item.mediaType !== "image") return false;
      if (typeFilter === "video" && item.mediaType !== "video") return false;
      if (q) {
        const keyMatch = item.key.toLowerCase().includes(q);
        const refMatch = item.usedBy.some((r) => r.label.toLowerCase().includes(q));
        if (!keyMatch && !refMatch) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === "largest") return b.size - a.size;
      if (sortBy === "name") return a.key.localeCompare(b.key);
      const timeA = a.uploaded ? Date.parse(a.uploaded) : 0;
      const timeB = b.uploaded ? Date.parse(b.uploaded) : 0;
      return timeB - timeA;
    });
  }, [items, statusFilter, typeFilter, searchQuery, sortBy]);

  const unusedVisibleKeys = useMemo(
    () => filteredItems.filter((i) => !i.inUse).map((i) => i.key),
    [filteredItems]
  );

  const selectedBytes = useMemo(() => {
    const byKey = new Map(items.map((i) => [i.key, i.size]));
    let total = 0;
    selectedKeys.forEach((key) => {
      total += byKey.get(key) ?? 0;
    });
    return total;
  }, [items, selectedKeys]);

  const toggleSelect = (key: string) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const selectAllUnused = () => {
    const unusedKeys = items.filter((i) => !i.inUse).map((i) => i.key);
    setSelectedKeys(new Set(unusedKeys));
  };

  const clearSelection = () => setSelectedKeys(new Set());

  const handleCopyUrl = async (item: StorageMediaItem) => {
    try {
      await navigator.clipboard.writeText(item.url);
      setCopiedKey(item.key);
      setTimeout(() => {
        setCopiedKey((curr) => (curr === item.key ? null : curr));
      }, 1800);
    } catch {
      // ignore clipboard errors in restricted contexts
    }
  };

  const deleteKeys = async (keys: string[]) => {
    if (keys.length === 0) return;
    const label =
      keys.length === 1
        ? `Hapus file "${keys[0]}" secara permanen dari Cloudflare R2?`
        : `Hapus ${keys.length} file yang tidak digunakan secara permanen dari Cloudflare R2?`;
    if (!confirm(label)) return;

    setError(null);
    setNotice(null);
    setDeletingKeys(new Set(keys));
    try {
      const res = await fetch("/api/storage", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ keys }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Gagal menghapus file dari R2");
      }
      setNotice(
        `Berhasil menghapus ${data.deletedCount ?? keys.length} file dari R2 (menghemat ${formatBytes(data.freedBytes ?? 0)}).`
      );
      await loadStorage();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menghapus file");
    } finally {
      setDeletingKeys(new Set());
    }
  };

  return (
    <div className="space-y-6">
      {/* Alerts */}
      {error && (
        <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-stone-200 bg-white p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-stone-500">
            <span>Total Storage R2</span>
            <HardDrive className="w-4 h-4 text-brand" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-stone-900">{summary.totalFiles}</span>
            <span className="text-sm text-stone-500">file &middot; {formatBytes(summary.totalSize)}</span>
          </div>
        </div>

        <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-emerald-700">
            <span>Digunakan di Website</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-emerald-800">{summary.usedFiles}</span>
            <span className="text-sm text-emerald-700/80">file &middot; {formatBytes(summary.usedSize)}</span>
          </div>
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-amber-800">
            <span>Tidak Digunakan (Bisa Dihapus)</span>
            <ShieldAlert className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-amber-900">{summary.unusedFiles}</span>
            <span className="text-sm text-amber-800/80">
              file &middot; hemat {formatBytes(summary.unusedSize)}
            </span>
          </div>
        </div>
      </div>

      {/* Filter & Bulk Action Toolbar */}
      <div className="rounded-xl border border-stone-200 bg-white p-4 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Status Filter Tabs */}
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { key: "all", label: `Semua (${summary.totalFiles})` },
                { key: "used", label: `Digunakan (${summary.usedFiles})` },
                { key: "unused", label: `Tidak Digunakan (${summary.unusedFiles})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusFilter(tab.key)}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  statusFilter === tab.key
                    ? "bg-brand text-white"
                    : "bg-stone-100 text-stone-600 hover:bg-stone-200"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Search, Type, Sort, Refresh */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:flex-initial min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama file / proyek..."
                className="w-full rounded-lg border border-stone-300 bg-white pl-8 pr-3 py-1.5 text-xs text-stone-800 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
              />
            </div>

            <select
              aria-label="Filter tipe media"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as TypeFilter)}
              className="rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-700 focus:border-brand focus:outline-none"
            >
              <option value="all">Semua Tipe</option>
              <option value="image">Gambar</option>
              <option value="video">Video</option>
            </select>

            <select
              aria-label="Urutkan media"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortBy)}
              className="rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-700 focus:border-brand focus:outline-none"
            >
              <option value="newest">Terbaru</option>
              <option value="largest">Ukuran Terbesar</option>
              <option value="name">Nama (A–Z)</option>
            </select>

            <button
              type="button"
              onClick={loadStorage}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-100 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </div>
        </div>

        {/* Bulk Actions Row */}
        {summary.unusedFiles > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-stone-100">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={selectAllUnused}
                className="rounded-lg border border-stone-300 bg-stone-50 px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-100 cursor-pointer"
              >
                Pilih Semua Tidak Digunakan ({summary.unusedFiles})
              </button>
              {selectedKeys.size > 0 && (
                <button
                  type="button"
                  onClick={clearSelection}
                  className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-stone-500 hover:text-stone-800 cursor-pointer"
                >
                  Batalkan pilihan ({selectedKeys.size})
                </button>
              )}
            </div>

            {selectedKeys.size > 0 && (
              <button
                type="button"
                disabled={deletingKeys.size > 0}
                onClick={() => deleteKeys(Array.from(selectedKeys))}
                className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60 cursor-pointer transition-colors"
              >
                {deletingKeys.size > 0 ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" />
                )}
                Hapus Terpilih ({selectedKeys.size} file &middot; {formatBytes(selectedBytes)})
              </button>
            )}
          </div>
        )}
      </div>

      {/* Media Grid */}
      {loading ? (
        <div className="rounded-xl border border-stone-200 bg-white py-16 flex flex-col items-center justify-center text-stone-500 gap-2">
          <Loader2 className="w-6 h-6 animate-spin text-brand" />
          <span className="text-sm">Memindai file R2 dan referensi database D1...</span>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-xl border border-stone-200 bg-white py-14 px-6 text-center">
          <p className="text-sm text-stone-500">
            {items.length === 0
              ? "Belum ada media tersimpan di bucket R2."
              : "Tidak ada file media yang cocok dengan filter saat ini."}
          </p>
          {unusedVisibleKeys.length === 0 && statusFilter === "unused" && summary.totalFiles > 0 && (
            <p className="text-xs text-emerald-700 mt-2 font-medium">
              Semua file media di R2 saat ini sedang digunakan secara aktif di website.
            </p>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredItems.map((item) => {
            const isSelected = selectedKeys.has(item.key);
            const isDeleting = deletingKeys.has(item.key);
            return (
              <div
                key={item.key}
                className={`rounded-xl border bg-white overflow-hidden flex flex-col transition-all ${
                  isSelected
                    ? "border-brand ring-2 ring-brand/20"
                    : "border-stone-200 hover:border-stone-300"
                }`}
              >
                {/* Media Preview */}
                <div className="relative aspect-[16/10] bg-stone-100 overflow-hidden group">
                  {item.mediaType === "image" ? (
                    <img
                      src={item.url}
                      alt={item.key}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  ) : item.mediaType === "video" ? (
                    <video
                      src={item.url}
                      muted
                      preload="metadata"
                      className="h-full w-full object-cover bg-stone-900"
                    />
                  ) : (
                    <div className="h-full w-full flex flex-col items-center justify-center text-stone-400 gap-1">
                      <FileIcon className="w-8 h-8" />
                      <span className="text-xs">{item.contentType}</span>
                    </div>
                  )}

                  {/* Top-left: Checkbox (only for unused) or Type Badge */}
                  <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                    {!item.inUse && (
                      <label className="inline-flex items-center justify-center rounded-md bg-white/95 p-1 shadow-xs border border-stone-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelect(item.key)}
                          aria-label={`Pilih ${item.key}`}
                          className="h-3.5 w-3.5 accent-brand cursor-pointer"
                        />
                      </label>
                    )}
                    <span className="inline-flex items-center gap-1 rounded-md bg-stone-900/75 px-2 py-0.5 text-[11px] font-semibold text-white">
                      {item.mediaType === "video" ? (
                        <Film className="w-3 h-3" />
                      ) : item.mediaType === "image" ? (
                        <ImageIcon className="w-3 h-3" />
                      ) : (
                        <FileIcon className="w-3 h-3" />
                      )}
                      {item.mediaType === "video" ? "Video" : item.mediaType === "image" ? "Gambar" : "File"}
                    </span>
                  </div>

                  {/* Top-right: Usage Status Badge */}
                  <span
                    className={`absolute top-2.5 right-2.5 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold shadow-xs ${
                      item.inUse
                        ? "bg-emerald-600 text-white"
                        : "bg-amber-100 text-amber-900 border border-amber-300"
                    }`}
                  >
                    {item.inUse ? "Digunakan" : "Tidak Digunakan"}
                  </span>

                  {/* Preview Button */}
                  <button
                    type="button"
                    onClick={() => setPreviewItem(item)}
                    title="Lihat preview penuh"
                    className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-md bg-stone-900/75 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-stone-900 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Preview
                  </button>
                </div>

                {/* Details */}
                <div className="p-4 flex-1 flex flex-col gap-3">
                  <div>
                    <div
                      className="text-xs font-semibold text-stone-900 break-all line-clamp-2"
                      title={item.key}
                    >
                      {item.key}
                    </div>
                    <div className="text-[11px] text-stone-500 mt-1">
                      {formatBytes(item.size)} &middot; {formatDate(item.uploaded)}
                    </div>
                  </div>

                  {/* Usage References */}
                  <div className="flex-1">
                    {item.inUse ? (
                      <div className="rounded-lg bg-emerald-50/70 border border-emerald-200/80 p-2.5 space-y-1">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-emerald-800">
                          Digunakan pada:
                        </div>
                        <ul className="space-y-1">
                          {item.usedBy.map((ref, i) => (
                            <li key={`${ref.source}-${i}`}>
                              <a
                                href={ref.href}
                                className="inline-flex items-center gap-1 text-xs font-medium text-emerald-900 hover:underline break-words"
                              >
                                <span>{ref.label}</span>
                                <ExternalLink className="w-3 h-3 shrink-0 opacity-70" />
                              </a>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : (
                      <div className="rounded-lg bg-amber-50/70 border border-amber-200/80 p-2.5 text-xs text-amber-900">
                        Media ini tidak direferensikan oleh proyek maupun Hero &amp; Video. Aman untuk dihapus.
                      </div>
                    )}
                  </div>

                  {/* Card Footer Actions */}
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-stone-100">
                    <button
                      type="button"
                      onClick={() => handleCopyUrl(item)}
                      className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-xs font-medium text-stone-600 hover:bg-stone-100 cursor-pointer"
                    >
                      {copiedKey === item.key ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          Tersalin
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Salin URL
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={item.inUse || isDeleting}
                      title={
                        item.inUse
                          ? "Lepaskan media ini dari Proyek atau Hero & Video terlebih dahulu sebelum menghapus"
                          : "Hapus permanen dari R2"
                      }
                      onClick={() => deleteKeys([item.key])}
                      className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                        item.inUse
                          ? "border border-stone-200 bg-stone-100 text-stone-400 cursor-not-allowed"
                          : "border border-red-200 bg-red-50 text-red-600 hover:bg-red-100 cursor-pointer disabled:opacity-50"
                      }`}
                    >
                      {isDeleting ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" />
                      )}
                      {isDeleting ? "Menghapus..." : "Hapus"}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Full Preview Modal */}
      {previewItem && (
        <div
          className="fixed inset-0 z-50 bg-stone-950/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewItem(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-4xl w-full overflow-hidden shadow-2xl border border-stone-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-stone-200">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-stone-900 truncate">{previewItem.key}</div>
                <div className="text-xs text-stone-500">
                  {formatBytes(previewItem.size)} &middot; {previewItem.contentType}
                </div>
              </div>
              <button
                type="button"
                aria-label="Tutup preview"
                onClick={() => setPreviewItem(null)}
                className="rounded-lg border border-stone-200 p-1.5 text-stone-500 hover:bg-stone-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-stone-900 flex items-center justify-center max-h-[75vh] overflow-hidden">
              {previewItem.mediaType === "video" ? (
                <video
                  src={previewItem.url}
                  controls
                  autoPlay
                  className="max-h-[75vh] w-full object-contain"
                />
              ) : previewItem.mediaType === "image" ? (
                <img
                  src={previewItem.url}
                  alt={previewItem.key}
                  className="max-h-[75vh] w-full object-contain"
                />
              ) : (
                <div className="py-20 text-stone-300 text-sm">Preview tidak tersedia untuk tipe file ini.</div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
