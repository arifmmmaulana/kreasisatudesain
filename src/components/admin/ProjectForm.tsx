import React, { useState, useRef, useEffect } from "react";
import {
  Upload,
  Trash2,
  ArrowLeft,
  ArrowRight,
  Image as ImageIcon,
  Plus,
  Star,
  Loader2,
  Tags,
  Pencil,
  Check,
  X,
} from "lucide-react";
import type { CategoryItem } from "@/lib/db";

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
  initialCategories?: CategoryItem[];
}

const FALLBACK_CATEGORIES: CategoryItem[] = [
  { id: 1, name: "Rumah Tinggal", sort_order: 0, project_count: 0 },
  { id: 2, name: "Komersial", sort_order: 1, project_count: 0 },
  { id: 3, name: "Interior", sort_order: 2, project_count: 0 },
  { id: 4, name: "Renovasi", sort_order: 3, project_count: 0 },
];

export default function ProjectForm({ mode, initialData, initialCategories }: Props) {
  const [categories, setCategories] = useState<CategoryItem[]>(
    initialCategories && initialCategories.length > 0
      ? initialCategories
      : FALLBACK_CATEGORIES
  );
  const [title, setTitle] = useState(initialData?.title ?? "");
  const [category, setCategory] = useState(
    initialData?.category ??
      initialCategories?.[0]?.name ??
      FALLBACK_CATEGORIES[0].name
  );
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

  // Category Manager Modal state
  const [isCatModalOpen, setIsCatModalOpen] = useState(false);
  const [newCatName, setNewCatName] = useState("");
  const [editingCatId, setEditingCatId] = useState<number | null>(null);
  const [editingCatName, setEditingCatName] = useState("");
  const [catBusy, setCatBusy] = useState(false);
  const [catError, setCatError] = useState<string | null>(null);
  const [catNotice, setCatNotice] = useState<string | null>(null);

  const coverInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isCatModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsCatModalOpen(false);
        setEditingCatId(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isCatModalOpen]);

  const refreshCategories = async () => {
    try {
      const res = await fetch("/api/categories");
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        setCategories(data);
      }
    } catch {
      // keep existing categories on transient error
    }
  };

  const openCategoryModal = async () => {
    setCatError(null);
    setCatNotice(null);
    setEditingCatId(null);
    setIsCatModalOpen(true);
    await refreshCategories();
  };

  const handleAddCategory = async () => {
    const trimmed = newCatName.trim();
    if (!trimmed) {
      setCatError("Nama kategori wajib diisi.");
      return;
    }
    setCatError(null);
    setCatNotice(null);
    setCatBusy(true);
    try {
      const res = await fetch("/api/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Gagal menambah kategori");
      }
      const created = data as CategoryItem;
      setCategories((prev) => [...prev, created]);
      setCategory(created.name);
      setNewCatName("");
      setCatNotice(`Kategori "${created.name}" ditambahkan dan otomatis dipilih.`);
    } catch (err) {
      setCatError(err instanceof Error ? err.message : "Gagal menambah kategori");
    } finally {
      setCatBusy(false);
    }
  };

  const startRenameCategory = (cat: CategoryItem) => {
    setCatError(null);
    setCatNotice(null);
    setEditingCatId(cat.id);
    setEditingCatName(cat.name);
  };

  const handleSaveRename = async (cat: CategoryItem) => {
    const trimmed = editingCatName.trim();
    if (!trimmed) {
      setCatError("Nama kategori tidak boleh kosong.");
      return;
    }
    if (trimmed === cat.name) {
      setEditingCatId(null);
      return;
    }
    setCatError(null);
    setCatNotice(null);
    setCatBusy(true);
    try {
      const res = await fetch(`/api/categories/${cat.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Gagal mengubah nama kategori");
      }
      const updated = data.category as CategoryItem;
      const oldName = (data.oldName as string) || cat.name;
      const updatedProjects = Number(data.updatedProjects ?? 0);

      setCategories((prev) =>
        prev.map((c) => (c.id === cat.id ? updated : c))
      );
      if (category === oldName) {
        setCategory(updated.name);
      }
      setEditingCatId(null);
      setCatNotice(
        updatedProjects > 0
          ? `Kategori diubah menjadi "${updated.name}" (${updatedProjects} proyek ikut diperbarui).`
          : `Kategori diubah menjadi "${updated.name}".`
      );
    } catch (err) {
      setCatError(err instanceof Error ? err.message : "Gagal mengubah nama kategori");
    } finally {
      setCatBusy(false);
    }
  };

  const handleDeleteCategory = async (cat: CategoryItem) => {
    if (cat.project_count > 0 || categories.length <= 1) return;
    if (!confirm(`Hapus kategori "${cat.name}"?`)) return;

    setCatError(null);
    setCatNotice(null);
    setCatBusy(true);
    try {
      const res = await fetch(`/api/categories/${cat.id}`, {
        method: "DELETE",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Gagal menghapus kategori");
      }
      const remaining = categories.filter((c) => c.id !== cat.id);
      setCategories(remaining);
      if (category === cat.name && remaining[0]) {
        setCategory(remaining[0].name);
      }
      setCatNotice(`Kategori "${cat.name}" berhasil dihapus.`);
    } catch (err) {
      setCatError(err instanceof Error ? err.message : "Gagal menghapus kategori");
    } finally {
      setCatBusy(false);
    }
  };

  // Ensure current category value is always selectable even if legacy
  const selectableCategoryNames = categories.some((c) => c.name === category)
    ? categories.map((c) => c.name)
    : [category, ...categories.map((c) => c.name)].filter(Boolean);

  async function uploadSingleFile(file: File): Promise<string> {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("kind", "image");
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
    <>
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
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label htmlFor="category" className="block text-xs font-semibold uppercase tracking-wider text-stone-600">
                  Kategori *
                </label>
                <button
                  type="button"
                  onClick={openCategoryModal}
                  className="inline-flex items-center gap-1 rounded-md bg-brand-light px-2 py-0.5 text-[11px] font-semibold text-brand-dark hover:bg-brand/20 cursor-pointer transition-colors"
                >
                  <Tags className="w-3 h-3" />
                  Kelola Kategori
                </button>
              </div>
              <select
                id="category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
              >
                {selectableCategoryNames.map((catName) => (
                  <option key={catName} value={catName}>
                    {catName}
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

      {/* Modal Kelola Kategori (CRUD) */}
      {isCatModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-stone-950/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => {
            setIsCatModalOpen(false);
            setEditingCatId(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="category-modal-title"
            className="w-full max-w-lg rounded-2xl border border-stone-200 bg-white shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-stone-200">
              <div>
                <h3 id="category-modal-title" className="text-base font-bold text-stone-900">
                  Kelola Kategori Proyek
                </h3>
                <p className="text-xs text-stone-500 mt-0.5">
                  Tambah, ubah nama, atau hapus kategori tanpa meninggalkan form.
                </p>
              </div>
              <button
                type="button"
                aria-label="Tutup modal kategori"
                onClick={() => {
                  setIsCatModalOpen(false);
                  setEditingCatId(null);
                }}
                className="rounded-lg border border-stone-200 p-1.5 text-stone-500 hover:bg-stone-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {catError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                  {catError}
                </div>
              )}
              {catNotice && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                  {catNotice}
                </div>
              )}

              {/* Create Category */}
              <div className="flex gap-2">
                <input
                  id="new-category-input"
                  type="text"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddCategory();
                    }
                  }}
                  placeholder="Nama kategori baru, mis. Villa & Resort"
                  disabled={catBusy}
                  className="flex-1 rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
                />
                <button
                  type="button"
                  disabled={catBusy || !newCatName.trim()}
                  onClick={handleAddCategory}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-dark disabled:opacity-50 cursor-pointer transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tambah
                </button>
              </div>

              {/* Category List */}
              <div className="max-h-72 overflow-y-auto divide-y divide-stone-100 rounded-xl border border-stone-200">
                {categories.map((cat) => {
                  const isEditing = editingCatId === cat.id;
                  const canDelete = cat.project_count === 0 && categories.length > 1;
                  return (
                    <div
                      key={cat.id}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-2 bg-white"
                    >
                      {isEditing ? (
                        <div className="flex-1 flex items-center gap-2">
                          <input
                            type="text"
                            value={editingCatName}
                            onChange={(e) => setEditingCatName(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                handleSaveRename(cat);
                              } else if (e.key === "Escape") {
                                setEditingCatId(null);
                              }
                            }}
                            aria-label="Edit nama kategori"
                            disabled={catBusy}
                            autoFocus
                            className="flex-1 rounded-md border border-brand bg-white px-2.5 py-1 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-brand/20"
                          />
                          <button
                            type="button"
                            disabled={catBusy}
                            onClick={() => handleSaveRename(cat)}
                            title="Simpan nama kategori"
                            className="inline-flex items-center gap-1 rounded-md bg-brand px-2.5 py-1 text-xs font-semibold text-white hover:bg-brand-dark cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Simpan
                          </button>
                          <button
                            type="button"
                            disabled={catBusy}
                            onClick={() => setEditingCatId(null)}
                            className="rounded-md border border-stone-200 px-2 py-1 text-xs text-stone-600 hover:bg-stone-100 cursor-pointer"
                          >
                            Batal
                          </button>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-sm font-medium text-stone-900 truncate">
                              {cat.name}
                            </span>
                            <span className="shrink-0 rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-stone-500">
                              {cat.project_count} proyek
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={catBusy}
                              onClick={() => startRenameCategory(cat)}
                              title={`Ubah nama kategori ${cat.name}`}
                              className="inline-flex items-center gap-1 rounded-md border border-stone-200 bg-stone-50 px-2 py-1 text-xs font-medium text-stone-600 hover:bg-stone-100 cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" />
                              Edit
                            </button>
                            <button
                              type="button"
                              disabled={!canDelete || catBusy}
                              title={
                                cat.project_count > 0
                                  ? `Tidak bisa dihapus karena masih digunakan oleh ${cat.project_count} proyek`
                                  : categories.length <= 1
                                    ? "Minimal harus ada 1 kategori tersisa"
                                    : `Hapus kategori ${cat.name}`
                              }
                              onClick={() => handleDeleteCategory(cat)}
                              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors ${
                                canDelete
                                  ? "border border-red-200 bg-red-50 text-red-600 hover:bg-red-100 cursor-pointer"
                                  : "border border-stone-200 bg-stone-100 text-stone-400 cursor-not-allowed"
                              }`}
                            >
                              <Trash2 className="w-3 h-3" />
                              Hapus
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="px-5 py-3 bg-stone-50 border-t border-stone-200 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setIsCatModalOpen(false);
                  setEditingCatId(null);
                }}
                className="rounded-lg bg-stone-800 px-4 py-1.5 text-xs font-semibold text-white hover:bg-stone-900 cursor-pointer"
              >
                Selesai
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
