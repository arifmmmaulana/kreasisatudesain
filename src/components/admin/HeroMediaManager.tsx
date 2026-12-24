import React, { useState, useRef } from "react";
import { Upload, RotateCcw, Copy, Loader2, Film, Image as ImageIcon, CheckCircle2 } from "lucide-react";
import type { SiteMediaSettings } from "@/lib/db";

interface Props {
  initialMedia: SiteMediaSettings;
  defaults: SiteMediaSettings;
}

type MediaSlotKey = keyof SiteMediaSettings;

export default function HeroMediaManager({ initialMedia, defaults }: Props) {
  const [media, setMedia] = useState<SiteMediaSettings>(initialMedia);
  const [uploadingSlot, setUploadingSlot] = useState<MediaSlotKey | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const homeVideoRef = useRef<HTMLInputElement>(null);
  const homePosterRef = useRef<HTMLInputElement>(null);
  const aboutVideoRef = useRef<HTMLInputElement>(null);
  const aboutPosterRef = useRef<HTMLInputElement>(null);

  async function uploadFile(file: File, kind: "video" | "image"): Promise<string> {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("kind", kind);
    const res = await fetch("/api/upload", {
      method: "POST",
      body: formData,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.url) {
      throw new Error(data.error || `Gagal mengupload ${file.name}`);
    }
    return data.url as string;
  }

  const handleUpload = async (
    slot: MediaSlotKey,
    kind: "video" | "image",
    e: React.ChangeEvent<HTMLInputElement>,
    inputRef: React.RefObject<HTMLInputElement | null>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setSuccess(null);
    setUploadingSlot(slot);
    try {
      const url = await uploadFile(file, kind);
      setMedia((prev) => ({ ...prev, [slot]: url }));
      setSuccess(
        `${kind === "video" ? "Video" : "Poster"} berhasil diupload ke R2. Klik "Simpan Perubahan" untuk menerapkannya ke website.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengupload file");
    } finally {
      setUploadingSlot(null);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(media),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Gagal menyimpan pengaturan media");
      }
      setMedia({
        home_hero_video: data.home_hero_video,
        home_hero_poster: data.home_hero_poster,
        about_hero_video: data.about_hero_video,
        about_hero_poster: data.about_hero_poster,
      });
      setSuccess("Pengaturan video & poster Hero Home dan About Us berhasil disimpan.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan pengaturan");
    } finally {
      setSaving(false);
    }
  };

  const resetSection = (section: "home" | "about") => {
    setError(null);
    setSuccess(null);
    if (section === "home") {
      setMedia((prev) => ({
        ...prev,
        home_hero_video: defaults.home_hero_video,
        home_hero_poster: defaults.home_hero_poster,
      }));
    } else {
      setMedia((prev) => ({
        ...prev,
        about_hero_video: defaults.about_hero_video,
        about_hero_poster: defaults.about_hero_poster,
      }));
    }
  };

  const copyHomeToAbout = () => {
    setError(null);
    setSuccess("Media Home disalin ke About Us. Klik \"Simpan Perubahan\" untuk menyimpan.");
    setMedia((prev) => ({
      ...prev,
      about_hero_video: prev.home_hero_video,
      about_hero_poster: prev.home_hero_poster,
    }));
  };

  const copyAboutToHome = () => {
    setError(null);
    setSuccess("Media About Us disalin ke Home. Klik \"Simpan Perubahan\" untuk menyimpan.");
    setMedia((prev) => ({
      ...prev,
      home_hero_video: prev.about_hero_video,
      home_hero_poster: prev.about_hero_poster,
    }));
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}
      {success && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Home Hero Card */}
        <section className="rounded-xl border border-stone-200 bg-white p-6 space-y-5">
          <div className="flex items-start justify-between gap-3 border-b border-stone-100 pb-4">
            <div>
              <h2 className="text-lg font-bold text-stone-900">Hero Cover — Home</h2>
              <p className="text-xs text-stone-500 mt-0.5">
                Video latar belakang full-screen & poster di halaman utama (/)
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={copyAboutToHome}
                title="Salin dari About Us"
                className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-xs font-medium text-stone-600 hover:bg-stone-100 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                Dari About
              </button>
              <button
                type="button"
                onClick={() => resetSection("home")}
                title="Reset Home ke default"
                className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-xs font-medium text-stone-600 hover:bg-stone-100 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Default
              </button>
            </div>
          </div>

          {/* Live Video Preview */}
          <div className="overflow-hidden rounded-xl border border-stone-200 bg-stone-900 aspect-video relative">
            <video
              key={`${media.home_hero_video}-${media.home_hero_poster}`}
              controls
              muted
              loop
              playsInline
              preload="metadata"
              poster={media.home_hero_poster}
              className="h-full w-full object-cover"
            >
              <source
                src={media.home_hero_video}
                type={media.home_hero_video.toLowerCase().endsWith(".webm") ? "video/webm" : "video/mp4"}
              />
            </video>
          </div>

          {/* Home Video Upload & URL */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="home_hero_video"
                className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-stone-600"
              >
                <Film className="w-3.5 h-3.5 text-brand" />
                Video Cover Home (MP4 / WebM, maks. 50 MB)
              </label>
              <div>
                <input
                  ref={homeVideoRef}
                  id="home-video-upload"
                  type="file"
                  accept="video/mp4,video/webm"
                  onChange={(e) => handleUpload("home_hero_video", "video", e, homeVideoRef)}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingSlot !== null}
                  onClick={() => homeVideoRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-dark disabled:opacity-60 cursor-pointer transition-colors"
                >
                  {uploadingSlot === "home_hero_video" ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  {uploadingSlot === "home_hero_video" ? "Mengupload..." : "Upload Video"}
                </button>
              </div>
            </div>
            <input
              id="home_hero_video"
              type="text"
              required
              value={media.home_hero_video}
              onChange={(e) => setMedia((prev) => ({ ...prev, home_hero_video: e.target.value }))}
              placeholder="/videos/hero-video.mp4 atau /images/r2/videos/..."
              className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
          </div>

          {/* Home Poster Upload & URL */}
          <div className="space-y-2 pt-2 border-t border-stone-100">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="home_hero_poster"
                className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-stone-600"
              >
                <ImageIcon className="w-3.5 h-3.5 text-brand" />
                Gambar Poster Home (WebP / JPG / PNG)
              </label>
              <div>
                <input
                  ref={homePosterRef}
                  id="home-poster-upload"
                  type="file"
                  accept="image/webp,image/jpeg,image/png,image/avif,image/gif"
                  onChange={(e) => handleUpload("home_hero_poster", "image", e, homePosterRef)}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingSlot !== null}
                  onClick={() => homePosterRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-stone-50 px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-100 disabled:opacity-60 cursor-pointer transition-colors"
                >
                  {uploadingSlot === "home_hero_poster" ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  {uploadingSlot === "home_hero_poster" ? "Mengupload..." : "Upload Poster"}
                </button>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <input
                id="home_hero_poster"
                type="text"
                required
                value={media.home_hero_poster}
                onChange={(e) => setMedia((prev) => ({ ...prev, home_hero_poster: e.target.value }))}
                placeholder="/images/hero/section-1-web-rev@2x.webp"
                className="flex-1 rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
              />
              <img
                src={media.home_hero_poster}
                alt="Preview poster Home"
                className="h-10 w-16 rounded-md object-cover border border-stone-200 bg-stone-100 shrink-0"
              />
            </div>
          </div>
        </section>

        {/* About Us Hero Card */}
        <section className="rounded-xl border border-stone-200 bg-white p-6 space-y-5">
          <div className="flex items-start justify-between gap-3 border-b border-stone-100 pb-4">
            <div>
              <h2 className="text-lg font-bold text-stone-900">Hero Video — About Us</h2>
              <p className="text-xs text-stone-500 mt-0.5">
                Video showcase & poster di hero section halaman About Us (/about)
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={copyHomeToAbout}
                title="Salin dari Home"
                className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-xs font-medium text-stone-600 hover:bg-stone-100 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                Dari Home
              </button>
              <button
                type="button"
                onClick={() => resetSection("about")}
                title="Reset About Us ke default"
                className="inline-flex items-center gap-1 rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-xs font-medium text-stone-600 hover:bg-stone-100 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Default
              </button>
            </div>
          </div>

          {/* Live Video Preview */}
          <div className="overflow-hidden rounded-xl border border-stone-200 bg-stone-900 aspect-video relative">
            <video
              key={`${media.about_hero_video}-${media.about_hero_poster}`}
              controls
              muted
              loop
              playsInline
              preload="metadata"
              poster={media.about_hero_poster}
              className="h-full w-full object-cover"
            >
              <source
                src={media.about_hero_video}
                type={media.about_hero_video.toLowerCase().endsWith(".webm") ? "video/webm" : "video/mp4"}
              />
            </video>
          </div>

          {/* About Video Upload & URL */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="about_hero_video"
                className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-stone-600"
              >
                <Film className="w-3.5 h-3.5 text-brand" />
                Video Hero About Us (MP4 / WebM, maks. 50 MB)
              </label>
              <div>
                <input
                  ref={aboutVideoRef}
                  id="about-video-upload"
                  type="file"
                  accept="video/mp4,video/webm"
                  onChange={(e) => handleUpload("about_hero_video", "video", e, aboutVideoRef)}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingSlot !== null}
                  onClick={() => aboutVideoRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-dark disabled:opacity-60 cursor-pointer transition-colors"
                >
                  {uploadingSlot === "about_hero_video" ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  {uploadingSlot === "about_hero_video" ? "Mengupload..." : "Upload Video"}
                </button>
              </div>
            </div>
            <input
              id="about_hero_video"
              type="text"
              required
              value={media.about_hero_video}
              onChange={(e) => setMedia((prev) => ({ ...prev, about_hero_video: e.target.value }))}
              placeholder="/videos/hero-video.mp4 atau /images/r2/videos/..."
              className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
          </div>

          {/* About Poster Upload & URL */}
          <div className="space-y-2 pt-2 border-t border-stone-100">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="about_hero_poster"
                className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-stone-600"
              >
                <ImageIcon className="w-3.5 h-3.5 text-brand" />
                Gambar Poster About Us (WebP / JPG / PNG)
              </label>
              <div>
                <input
                  ref={aboutPosterRef}
                  id="about-poster-upload"
                  type="file"
                  accept="image/webp,image/jpeg,image/png,image/avif,image/gif"
                  onChange={(e) => handleUpload("about_hero_poster", "image", e, aboutPosterRef)}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingSlot !== null}
                  onClick={() => aboutPosterRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-stone-50 px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-100 disabled:opacity-60 cursor-pointer transition-colors"
                >
                  {uploadingSlot === "about_hero_poster" ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  {uploadingSlot === "about_hero_poster" ? "Mengupload..." : "Upload Poster"}
                </button>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <input
                id="about_hero_poster"
                type="text"
                required
                value={media.about_hero_poster}
                onChange={(e) => setMedia((prev) => ({ ...prev, about_hero_poster: e.target.value }))}
                placeholder="/images/hero/section-1-web-rev@2x.webp"
                className="flex-1 rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/20"
              />
              <img
                src={media.about_hero_poster}
                alt="Preview poster About Us"
                className="h-10 w-16 rounded-md object-cover border border-stone-200 bg-stone-100 shrink-0"
              />
            </div>
          </div>
        </section>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200 bg-white px-6 py-4">
        <p className="text-xs text-stone-500">
          Tips: Gunakan video MP4 (H.264) terkompresi di bawah 5–10 MB agar loading hero tetap cepat di mobile.
        </p>
        <div className="flex items-center gap-3">
          <a
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-lg border border-stone-300 bg-white px-4 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-100 transition-colors"
          >
            Preview Home
          </a>
          <a
            href="/about"
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-lg border border-stone-300 bg-white px-4 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-100 transition-colors"
          >
            Preview About Us
          </a>
          <button
            type="submit"
            disabled={saving || uploadingSlot !== null}
            className="inline-flex items-center gap-2 rounded-lg bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-60 cursor-pointer transition-colors"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            {saving ? "Menyimpan..." : "Simpan Perubahan"}
          </button>
        </div>
      </div>
    </form>
  );
}
