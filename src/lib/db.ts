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
