export type Project = {
  id: string;
  title: string;
  category: string;
  location: string;
  year: string;
  cover_image: string;
  description: string;
  highlights: string;
  created_at: string;
  updated_at: string;
};

export type GalleryImage = {
  id: number;
  project_id: string;
  image_url: string;
  sort_order: number;
};

export type ProjectWithGallery = Project & {
  gallery: GalleryImage[];
};

export async function getProjects(db: D1Database): Promise<ProjectWithGallery[]> {
  const { results: projects } = await db
    .prepare('SELECT * FROM projects ORDER BY year DESC, created_at DESC')
    .all<Project>();
  if (!projects || projects.length === 0) return [];

  const { results: galleries } = await db
    .prepare('SELECT * FROM gallery_images ORDER BY sort_order ASC, id ASC')
    .all<GalleryImage>();

  return projects.map((p) => ({
    ...p,
    gallery: (galleries ?? []).filter((g) => g.project_id === p.id),
  }));
}

export async function getProject(db: D1Database, id: string): Promise<ProjectWithGallery | null> {
  const project = await db
    .prepare('SELECT * FROM projects WHERE id = ?')
    .bind(id)
    .first<Project>();
  if (!project) return null;

  const { results: gallery } = await db
    .prepare('SELECT * FROM gallery_images WHERE project_id = ? ORDER BY sort_order ASC, id ASC')
    .bind(id)
    .all<GalleryImage>();

  return { ...project, gallery: gallery ?? [] };
}

export async function createProject(
  db: D1Database,
  data: Omit<Project, 'created_at' | 'updated_at'>,
  galleryUrls?: string[]
): Promise<ProjectWithGallery | null> {
  await db
    .prepare(
      `INSERT INTO projects (id, title, category, location, year, cover_image, description, highlights)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      data.id,
      data.title,
      data.category,
      data.location,
      data.year,
      data.cover_image,
      data.description,
      data.highlights
    )
    .run();

  const normalizedGallery = (galleryUrls ?? [])
    .map((u) => u.trim())
    .filter(Boolean);
  const finalGallery = normalizedGallery.length > 0 ? normalizedGallery : [data.cover_image];
  await replaceGalleryImages(db, data.id, finalGallery);

  return getProject(db, data.id);
}

const UPDATABLE_COLUMNS = new Set([
  'title',
  'category',
  'location',
  'year',
  'cover_image',
  'description',
  'highlights',
]);

export async function updateProject(
  db: D1Database,
  id: string,
  data: Partial<Omit<Project, 'id' | 'created_at' | 'updated_at'>>,
  galleryUrls?: string[]
): Promise<ProjectWithGallery | null> {
  const existing = await getProject(db, id);
  if (!existing) return null;

  const fields: string[] = [];
  const values: unknown[] = [];
  for (const [key, value] of Object.entries(data)) {
    if (value === undefined || !UPDATABLE_COLUMNS.has(key)) continue;
    fields.push(`${key} = ?`);
    values.push(value);
  }

  if (fields.length > 0) {
    fields.push(`updated_at = datetime('now')`);
    values.push(id);
    await db
      .prepare(`UPDATE projects SET ${fields.join(', ')} WHERE id = ?`)
      .bind(...values)
      .run();
  }

  if (galleryUrls !== undefined) {
    const normalizedGallery = galleryUrls.map((u) => u.trim()).filter(Boolean);
    const fallbackCover = data.cover_image ?? existing.cover_image;
    await replaceGalleryImages(
      db,
      id,
      normalizedGallery.length > 0 ? normalizedGallery : [fallbackCover]
    );
  }

  return getProject(db, id);
}

export async function deleteProject(db: D1Database, id: string): Promise<boolean> {
  const existing = await getProject(db, id);
  if (!existing) return false;
  await db.prepare('DELETE FROM gallery_images WHERE project_id = ?').bind(id).run();
  await db.prepare('DELETE FROM projects WHERE id = ?').bind(id).run();
  return true;
}

export async function replaceGalleryImages(
  db: D1Database,
  projectId: string,
  imageUrls: string[]
) {
  await db.prepare('DELETE FROM gallery_images WHERE project_id = ?').bind(projectId).run();
  for (let i = 0; i < imageUrls.length; i++) {
    const url = imageUrls[i].trim();
    if (!url) continue;
    await db
      .prepare('INSERT INTO gallery_images (project_id, image_url, sort_order) VALUES (?, ?, ?)')
      .bind(projectId, url, i)
      .run();
  }
}

export async function addGalleryImage(
  db: D1Database,
  projectId: string,
  imageUrl: string,
  sortOrder: number
) {
  await db
    .prepare('INSERT INTO gallery_images (project_id, image_url, sort_order) VALUES (?, ?, ?)')
    .bind(projectId, imageUrl, sortOrder)
    .run();
}

export async function deleteGalleryImage(db: D1Database, id: number) {
  await db.prepare('DELETE FROM gallery_images WHERE id = ?').bind(id).run();
}

export async function seedProjects(
  db: D1Database,
  items: Array<{
    id: string;
    title: string;
    category: string;
    location: string;
    year: string;
    coverImage: string;
    gallery: string[];
    description: string;
    highlights: string[];
  }>
): Promise<number> {
  let inserted = 0;
  for (const item of items) {
    const exists = await db
      .prepare('SELECT id FROM projects WHERE id = ?')
      .bind(item.id)
      .first<{ id: string }>();
    if (exists) continue;

    await createProject(
      db,
      {
        id: item.id,
        title: item.title,
        category: item.category,
        location: item.location,
        year: item.year,
        cover_image: item.coverImage,
        description: item.description,
        highlights: JSON.stringify(item.highlights),
      },
      item.gallery
    );
    inserted++;
  }
  return inserted;
}

export interface SiteMediaSettings {
  home_hero_video: string;
  home_hero_poster: string;
  about_hero_video: string;
  about_hero_poster: string;
}

export const DEFAULT_SITE_MEDIA: SiteMediaSettings = {
  home_hero_video: '/videos/hero-video.mp4',
  home_hero_poster: '/images/hero/section-1-web-rev@2x.webp',
  about_hero_video: '/videos/hero-video.mp4',
  about_hero_poster: '/images/hero/section-1-web-rev@2x.webp',
};

const SITE_MEDIA_KEYS: Array<keyof SiteMediaSettings> = [
  'home_hero_video',
  'home_hero_poster',
  'about_hero_video',
  'about_hero_poster',
];

export async function getSiteMediaSettings(db?: D1Database): Promise<SiteMediaSettings> {
  if (!db) return { ...DEFAULT_SITE_MEDIA };

  try {
    const { results } = await db
      .prepare(
        `SELECT key, value FROM site_settings WHERE key IN ('home_hero_video', 'home_hero_poster', 'about_hero_video', 'about_hero_poster')`
      )
      .all<{ key: string; value: string }>();

    const settings: SiteMediaSettings = { ...DEFAULT_SITE_MEDIA };
    for (const row of results ?? []) {
      if (
        SITE_MEDIA_KEYS.includes(row.key as keyof SiteMediaSettings) &&
        typeof row.value === 'string' &&
        row.value.trim()
      ) {
        settings[row.key as keyof SiteMediaSettings] = row.value.trim();
      }
    }
    return settings;
  } catch (err) {
    console.error('Failed to read site_settings from D1, using defaults:', err);
    return { ...DEFAULT_SITE_MEDIA };
  }
}

export async function updateSiteMediaSettings(
  db: D1Database,
  updates: Partial<SiteMediaSettings>
): Promise<SiteMediaSettings> {
  for (const key of SITE_MEDIA_KEYS) {
    if (!(key in updates) || updates[key] === undefined) continue;
    const value = updates[key]!.trim();
    if (!value || value === DEFAULT_SITE_MEDIA[key]) {
      await db.prepare('DELETE FROM site_settings WHERE key = ?').bind(key).run();
    } else {
      await db
        .prepare(
          `INSERT INTO site_settings (key, value, updated_at)
           VALUES (?, ?, datetime('now'))
           ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`
        )
        .bind(key, value)
        .run();
    }
  }
  return getSiteMediaSettings(db);
}

// ==========================================
// Media Usage Reference Scanner (R2 <-> D1)
// ==========================================

export interface MediaUsageRef {
  source: 'project_cover' | 'project_gallery' | 'site_setting';
  label: string;
  href: string;
}

const SETTING_USAGE_LABELS: Record<keyof SiteMediaSettings, string> = {
  home_hero_video: 'Hero Home (Video)',
  home_hero_poster: 'Hero Home (Poster)',
  about_hero_video: 'Hero About Us (Video)',
  about_hero_poster: 'Hero About Us (Poster)',
};

function extractR2KeyFromUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!/^\/?images\/r2\/.+/.test(trimmed)) return null;
  const stripped = trimmed.replace(/^\/?images\/r2\//, '');
  try {
    return decodeURIComponent(stripped);
  } catch {
    return stripped;
  }
}

export async function getReferencedMediaMap(db: D1Database): Promise<Map<string, MediaUsageRef[]>> {
  const usageMap = new Map<string, MediaUsageRef[]>();

  const addRef = (url: string | null | undefined, ref: MediaUsageRef) => {
    const key = extractR2KeyFromUrl(url);
    if (!key) return;
    const list = usageMap.get(key) ?? [];
    if (!list.some((item) => item.source === ref.source && item.label === ref.label)) {
      list.push(ref);
      usageMap.set(key, list);
    }
  };

  // 1. Scan projects.cover_image
  const { results: projectRows } = await db
    .prepare('SELECT id, title, cover_image FROM projects')
    .all<{ id: string; title: string; cover_image: string }>();

  const projectTitles = new Map<string, string>();
  for (const row of projectRows ?? []) {
    projectTitles.set(row.id, row.title);
    addRef(row.cover_image, {
      source: 'project_cover',
      label: `Cover Proyek: ${row.title}`,
      href: `/admin/projects/${encodeURIComponent(row.id)}/edit`,
    });
  }

  // 2. Scan gallery_images.image_url
  const { results: galleryRows } = await db
    .prepare('SELECT project_id, image_url FROM gallery_images')
    .all<{ project_id: string; image_url: string }>();

  for (const row of galleryRows ?? []) {
    const title = projectTitles.get(row.project_id) ?? row.project_id;
    addRef(row.image_url, {
      source: 'project_gallery',
      label: `Galeri Proyek: ${title}`,
      href: `/admin/projects/${encodeURIComponent(row.project_id)}/edit`,
    });
  }

  // 3. Scan site_settings.value
  try {
    const { results: settingRows } = await db
      .prepare('SELECT key, value FROM site_settings')
      .all<{ key: string; value: string }>();

    for (const row of settingRows ?? []) {
      const label =
        SETTING_USAGE_LABELS[row.key as keyof SiteMediaSettings] ?? `Pengaturan: ${row.key}`;
      addRef(row.value, {
        source: 'site_setting',
        label,
        href: '/admin/media',
      });
    }
  } catch {
    // site_settings table may not exist yet in older databases
  }

  return usageMap;
}

// ==========================================
// Category Management (CRUD)
// ==========================================

export interface CategoryItem {
  id: number;
  name: string;
  sort_order: number;
  project_count: number;
}

export const DEFAULT_CATEGORIES: CategoryItem[] = [
  { id: 1, name: 'Rumah Tinggal', sort_order: 0, project_count: 0 },
  { id: 2, name: 'Komersial', sort_order: 1, project_count: 0 },
  { id: 3, name: 'Interior', sort_order: 2, project_count: 0 },
  { id: 4, name: 'Renovasi', sort_order: 3, project_count: 0 },
];

export async function getCategories(db?: D1Database): Promise<CategoryItem[]> {
  if (!db) return DEFAULT_CATEGORIES.map((c) => ({ ...c }));

  try {
    const { results } = await db
      .prepare(
        `SELECT c.id, c.name, c.sort_order, COUNT(p.id) AS project_count
         FROM categories c
         LEFT JOIN projects p ON p.category = c.name
         GROUP BY c.id, c.name, c.sort_order
         ORDER BY c.sort_order ASC, c.name ASC`
      )
      .all<CategoryItem>();

    if (!results || results.length === 0) {
      return DEFAULT_CATEGORIES.map((c) => ({ ...c }));
    }

    return results.map((r) => ({
      id: Number(r.id),
      name: r.name,
      sort_order: Number(r.sort_order ?? 0),
      project_count: Number(r.project_count ?? 0),
    }));
  } catch (err) {
    console.error('Failed to read categories from D1, using defaults:', err);
    return DEFAULT_CATEGORIES.map((c) => ({ ...c }));
  }
}

export async function createCategory(
  db: D1Database,
  rawName: string
): Promise<{ category?: CategoryItem; error?: string; status?: number }> {
  const name = rawName.trim().replace(/\s+/g, ' ');
  if (!name) {
    return { error: 'Nama kategori wajib diisi', status: 400 };
  }
  if (name.length > 60) {
    return { error: 'Nama kategori maksimal 60 karakter', status: 400 };
  }

  const existing = await db
    .prepare('SELECT id FROM categories WHERE LOWER(name) = LOWER(?)')
    .bind(name)
    .first<{ id: number }>();
  if (existing) {
    return { error: `Kategori "${name}" sudah ada`, status: 409 };
  }

  const maxRow = await db
    .prepare('SELECT COALESCE(MAX(sort_order), -1) AS max_order FROM categories')
    .first<{ max_order: number }>();
  const nextOrder = Number(maxRow?.max_order ?? -1) + 1;

  await db
    .prepare('INSERT INTO categories (name, sort_order) VALUES (?, ?)')
    .bind(name, nextOrder)
    .run();

  const created = await db
    .prepare('SELECT id, name, sort_order FROM categories WHERE LOWER(name) = LOWER(?)')
    .bind(name)
    .first<{ id: number; name: string; sort_order: number }>();

  if (!created) {
    return { error: 'Gagal membuat kategori', status: 500 };
  }

  return {
    category: {
      id: Number(created.id),
      name: created.name,
      sort_order: Number(created.sort_order ?? 0),
      project_count: 0,
    },
  };
}

export async function renameCategory(
  db: D1Database,
  id: number,
  rawName: string
): Promise<{ category?: CategoryItem; oldName?: string; updatedProjects?: number; error?: string; status?: number }> {
  const name = rawName.trim().replace(/\s+/g, ' ');
  if (!name) {
    return { error: 'Nama kategori tidak boleh kosong', status: 400 };
  }
  if (name.length > 60) {
    return { error: 'Nama kategori maksimal 60 karakter', status: 400 };
  }

  const existing = await db
    .prepare('SELECT id, name, sort_order FROM categories WHERE id = ?')
    .bind(id)
    .first<{ id: number; name: string; sort_order: number }>();
  if (!existing) {
    return { error: 'Kategori tidak ditemukan', status: 404 };
  }

  const conflict = await db
    .prepare('SELECT id FROM categories WHERE LOWER(name) = LOWER(?) AND id != ?')
    .bind(name, id)
    .first<{ id: number }>();
  if (conflict) {
    return { error: `Kategori "${name}" sudah digunakan`, status: 409 };
  }

  const oldName = existing.name;
  await db.prepare('UPDATE categories SET name = ? WHERE id = ?').bind(name, id).run();

  let updatedProjects = 0;
  if (oldName !== name) {
    const res = await db
      .prepare("UPDATE projects SET category = ?, updated_at = datetime('now') WHERE category = ?")
      .bind(name, oldName)
      .run();
    updatedProjects = Number((res.meta as { changes?: number })?.changes ?? 0);
  }

  const countRow = await db
    .prepare('SELECT COUNT(*) AS cnt FROM projects WHERE category = ?')
    .bind(name)
    .first<{ cnt: number }>();

  return {
    oldName,
    updatedProjects,
    category: {
      id: Number(existing.id),
      name,
      sort_order: Number(existing.sort_order ?? 0),
      project_count: Number(countRow?.cnt ?? 0),
    },
  };
}

export async function deleteCategory(
  db: D1Database,
  id: number
): Promise<{ deleted?: boolean; deletedName?: string; error?: string; status?: number }> {
  const existing = await db
    .prepare('SELECT id, name FROM categories WHERE id = ?')
    .bind(id)
    .first<{ id: number; name: string }>();
  if (!existing) {
    return { error: 'Kategori tidak ditemukan', status: 404 };
  }

  const countRow = await db
    .prepare('SELECT COUNT(*) AS cnt FROM projects WHERE category = ?')
    .bind(existing.name)
    .first<{ cnt: number }>();
  const projectCount = Number(countRow?.cnt ?? 0);

  if (projectCount > 0) {
    return {
      error: `Kategori "${existing.name}" masih digunakan oleh ${projectCount} proyek. Ubah kategori proyek terkait terlebih dahulu.`,
      status: 409,
    };
  }

  const totalRow = await db
    .prepare('SELECT COUNT(*) AS cnt FROM categories')
    .first<{ cnt: number }>();
  if (Number(totalRow?.cnt ?? 0) <= 1) {
    return {
      error: 'Minimal harus ada 1 kategori tersisa.',
      status: 400,
    };
  }

  await db.prepare('DELETE FROM categories WHERE id = ?').bind(id).run();
  return { deleted: true, deletedName: existing.name };
}
