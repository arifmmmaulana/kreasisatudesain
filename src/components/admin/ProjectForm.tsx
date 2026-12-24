import React, { useState, useRef } from "react";
import { Upload, Trash2, ArrowLeft, ArrowRight, Image as ImageIcon, Plus, Star, Loader2 } from "lucide-react";

export interface ProjectFormInitialData {
  id: string;
  title: string;
  category: string;
  location: string;
  year: string;
  coverImage: string;
  description: string;
  highlights: string[];
  gallery: string[];
}

interface Props {
  mode: "create" | "edit";
  initialData?: ProjectFormInitialData;
}

const CATEGORIES = ["Rumah Tinggal", "Komersial", "Interior", "Renovasi"] as const;

export default function ProjectForm({ mode, initialData }: Props) {
  const [title, setTitle] = useState(initialData?.title ?? "");
  const [category, setCategory] = useState(initialData?.category ?? "Rumah Tinggal");
  const [location, setLocation] = useState(initialData?.location ?? "");
  const [year, setYear] = useState(initialData?.year ?? String(new Date().getFullYear()));
  const [coverImage, setCoverImage] = useState(initialData?.coverImage ?? "");
  const [description, setDescription] = useState(initialData?.description ?? "");
  const [highlightsText, setHighlightsText] = useState(
    (initialData?.highlights ?? []).join(", ")
  );
  const [gallery, setGallery] = useState<string[]>(initialData?.gallery ?? []);
  const [manualGalleryUrl, setManualGalleryUrl] = useState("");

  const [uploadingCover, setUploadingCover] = useState(false);
  const [uploadingGallery, setUploadingGallery] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const coverInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  async function uploadSingleFile(file: File): Promise<string> {
    const formData = new FormData();
    formData.append("file", file);
    const res = await fetch("/api/upload", {
      method: "POST",
      body: formData,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.url) {
      throw new Error(data.error || `Gagal upload ${file.name}`);
    }
    return data.url as string;
  }

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setNotice(null);
    setUploadingCover(true);
    try {
      const url = await uploadSingleFile(file);
      setCoverImage(url);
      setGallery((prev) => (prev.includes(url) ? prev : [url, ...prev]));
      setNotice("Cover image berhasil diupload ke R2.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal upload cover image");
    } finally {
      setUploadingCover(false);
      if (coverInputRef.current) coverInputRef.current.value = "";
    }
  };

  const handleGalleryUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    setError(null);
    setNotice(null);
    setUploadingGallery(true);
    try {
      const uploadedUrls: string[] = [];
      for (const file of files) {
        const url = await uploadSingleFile(file);
        uploadedUrls.push(url);
      }
      setGallery((prev) => [...prev, ...uploadedUrls]);
      if (!coverImage && uploadedUrls[0]) {
        setCoverImage(uploadedUrls[0]);
      }
      setNotice(`${uploadedUrls.length} foto galeri berhasil diupload ke R2.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal upload foto galeri");
    } finally {
      setUploadingGallery(false);
      if (galleryInputRef.current) galleryInputRef.current.value = "";
    }
  };

  const handleAddManualUrl = () => {
    const url = manualGalleryUrl.trim();
    if (!url) return;
    if (!gallery.includes(url)) {
      setGallery((prev) => [...prev, url]);
    }
    if (!coverImage) {
      setCoverImage(url);
    }
    setManualGalleryUrl("");
  };

  const moveGalleryItem = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= gallery.length) return;
    setGallery((prev) => {
      const next = [...prev];
      const temp = next[index];
      next[index] = next[target];
      next[target] = temp;
      return next;
    });
  };

  const removeGalleryItem = (index: number) => {
    setGallery((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (!coverImage.trim()) {
      setError("Cover image wajib diisi (upload gambar atau masukkan URL).");
      return;
    }

    setSubmitting(true);
    try {
      const highlights = highlightsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      const finalGallery =
        gallery.length > 0 ? gallery : [coverImage.trim()];

      const payload = {
        title: title.trim(),
        category,
        location: location.trim(),
        year: year.trim(),
        cover_image: coverImage.trim(),
        description: description.trim(),
        highlights,
        gallery: finalGallery,
      };

      const endpoint =
        mode === "edit" && initialData
          ? `/api/projects/${encodeURIComponent(initialData.id)}`
          : "/api/projects";
      const method = mode === "edit" ? "PUT" : "POST";

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Gagal menyimpan proyek");
      }

      window.location.href = "/admin/projects";
    } catch (err) {
      setError(err instanceof Error ? err.message : "Terjadi kesalahan saat menyimpan");
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {notice}
        </div>
      )}

      {/* Informasi Dasar */}
      <div className="rounded-xl border border-stone-200 bg-white p-6 space-y-5">
        <h2 className="text-base font-semibold text-stone-900 border-b border-stone-100 pb-3">
          Informasi Proyek
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="title" className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1.5">
              Judul Proyek *
            </label>
            <input
              id="title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Rumah Tinggal Cibubur"
              className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
          </div>

          <div>
            <label htmlFor="category" className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1.5">
              Kategori *
            </label>
            <select
              id="category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-2">
            <label htmlFor="location" className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1.5">
              Lokasi *
            </label>
            <input
              id="location"
              type="text"
              required
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Contoh: Cibubur Country, Bogor"
              className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
          </div>

          <div>
            <label htmlFor="year" className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1.5">
              Tahun *
            </label>
            <input
              id="year"
              type="text"
              required
              value={year}
              onChange={(e) => setYear(e.target.value)}
              placeholder="2025"
              className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
          </div>
        </div>

        <div>
          <label htmlFor="description" className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1.5">
            Deskripsi
          </label>
          <textarea
            id="description"
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Deskripsi konsep arsitektur, material, dan keunggulan desain..."
            className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
          />
        </div>

        <div>
          <label htmlFor="highlights" className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1.5">
            Highlights (pisah dengan koma)
          </label>
          <input
            id="highlights"
            type="text"
            value={highlightsText}
            onChange={(e) => setHighlightsText(e.target.value)}
            placeholder="Tropical Modern, Pencahayaan Alami, Material Kayu & Kaca"
            className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
          />
        </div>
      </div>

      {/* Cover Image */}
      <div className="rounded-xl border border-stone-200 bg-white p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-stone-100 pb-3">
          <div>
            <h2 className="text-base font-semibold text-stone-900">Cover Image *</h2>
            <p className="text-xs text-stone-500">
              Upload gambar langsung ke Cloudflare R2 atau masukkan path/URL gambar.
            </p>
          </div>
          <div>
            <input
              ref={coverInputRef}
              type="file"
              accept="image/webp,image/jpeg,image/png,image/avif,image/gif"
              onChange={handleCoverUpload}
              className="hidden"
              id="cover-upload"
            />
            <button
              type="button"
              disabled={uploadingCover}
              onClick={() => coverInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-lg bg-brand px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-dark disabled:opacity-60 cursor-pointer transition-colors"
            >
              {uploadingCover ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Upload className="w-4 h-4" />
              )}
              {uploadingCover ? "Mengupload..." : "Upload Cover"}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
          <div className="md:col-span-2">
            <label htmlFor="coverImage" className="block text-xs font-semibold uppercase tracking-wider text-stone-600 mb-1.5">
              URL / Path Cover Image
            </label>
            <input
              id="coverImage"
              type="text"
              required
              value={coverImage}
              onChange={(e) => setCoverImage(e.target.value)}
              placeholder="/images/r2/... atau /images/projects/..."
              className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
          </div>

          <div className="aspect-[16/10] w-full overflow-hidden rounded-lg border border-stone-200 bg-stone-100 flex items-center justify-center">
            {coverImage ? (
              <img
                src={coverImage}
                alt="Preview cover"
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex flex-col items-center gap-1 text-stone-400">
                <ImageIcon className="w-6 h-6" />
                <span className="text-xs">Belum ada cover</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Galeri Foto Proyek */}
      <div className="rounded-xl border border-stone-200 bg-white p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-stone-100 pb-3">
          <div>
            <h2 className="text-base font-semibold text-stone-900">
              Galeri Foto Proyek ({gallery.length})
            </h2>
            <p className="text-xs text-stone-500">
              Foto-foto yang ditampilkan di lightbox portofolio. Anda bisa upload banyak foto sekaligus dan atur urutannya.
            </p>
          </div>
          <div>
            <input
              ref={galleryInputRef}
              type="file"
              accept="image/webp,image/jpeg,image/png,image/avif,image/gif"
              multiple
              onChange={handleGalleryUpload}
              className="hidden"
              id="gallery-upload"
            />
            <button
              type="button"
              disabled={uploadingGallery}
              onClick={() => galleryInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-lg bg-brand px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-dark disabled:opacity-60 cursor-pointer transition-colors"
            >
              {uploadingGallery ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Upload className="w-4 h-4" />
              )}
              {uploadingGallery ? "Mengupload..." : "Upload Foto Galeri"}
            </button>
          </div>
        </div>

        {/* Tambah URL manual */}
        <div className="flex gap-2">
          <input
            type="text"
            value={manualGalleryUrl}
            onChange={(e) => setManualGalleryUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleAddManualUrl();
              }
            }}
            placeholder="Atau tambah URL gambar manual, mis. /images/projects/..."
            className="flex-1 rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
          />
          <button
            type="button"
            onClick={handleAddManualUrl}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-stone-50 px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-100 cursor-pointer transition-colors"
          >
            <Plus className="w-4 h-4" />
            Tambah URL
          </button>
        </div>

        {/* Grid Galeri */}
        {gallery.length === 0 ? (
          <div className="rounded-lg border border-dashed border-stone-300 bg-stone-50 py-8 text-center text-sm text-stone-500">
            Belum ada foto galeri. Jika dibiarkan kosong, Cover Image otomatis dijadikan foto galeri pertama.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {gallery.map((url, idx) => {
              const isCover = url === coverImage;
              return (
                <div
                  key={`${url}-${idx}`}
                  className="overflow-hidden rounded-lg border border-stone-200 bg-stone-50 flex flex-col"
                >
                  <div className="relative aspect-[16/10] bg-stone-100">
                    <img
                      src={url}
                      alt={`Galeri ${idx + 1}`}
                      className="h-full w-full object-cover"
                    />
                    <span className="absolute top-2 left-2 rounded bg-stone-900/75 px-2 py-0.5 text-[11px] font-semibold text-white">
                      #{idx + 1}
                    </span>
                    {isCover && (
                      <span className="absolute top-2 right-2 inline-flex items-center gap-1 rounded bg-brand px-2 py-0.5 text-[11px] font-semibold text-white">
                        <Star className="w-3 h-3 fill-current" />
                        Cover
                      </span>
                    )}
                  </div>

                  <div className="p-2.5 flex items-center justify-between gap-2 bg-white border-t border-stone-100">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveGalleryItem(idx, -1)}
                        title="Geser kiri"
                        className="rounded border border-stone-200 p-1.5 text-stone-600 hover:bg-stone-100 disabled:opacity-35 cursor-pointer"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === gallery.length - 1}
                        onClick={() => moveGalleryItem(idx, 1)}
                        title="Geser kanan"
                        className="rounded border border-stone-200 p-1.5 text-stone-600 hover:bg-stone-100 disabled:opacity-35 cursor-pointer"
                      >
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                      {!isCover && (
                        <button
                          type="button"
                          onClick={() => setCoverImage(url)}
                          className="rounded border border-stone-200 px-2 py-1 text-[11px] font-medium text-stone-600 hover:bg-brand-light hover:text-brand-dark cursor-pointer"
                        >
                          Jadikan Cover
                        </button>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => removeGalleryItem(idx)}
                      title="Hapus foto dari galeri"
                      className="rounded border border-red-200 bg-red-50 p-1.5 text-red-600 hover:bg-red-100 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Actions */}
      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={submitting || uploadingCover || uploadingGallery}
          className="inline-flex items-center gap-2 rounded-lg bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-60 cursor-pointer transition-colors"
        >
          {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
          {submitting
            ? "Menyimpan..."
            : mode === "edit"
              ? "Simpan Perubahan"
              : "Simpan Proyek"}
        </button>
        <a
          href="/admin/projects"
          className="rounded-lg bg-stone-200 px-4 py-2.5 text-sm font-semibold text-stone-700 hover:bg-stone-300 transition-colors"
        >
          Batal
        </a>
      </div>
    </form>
  );
}
