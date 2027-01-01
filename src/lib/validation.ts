import { z } from "zod";
import { HERO_LAYOUTS, IMAGE_LAYOUTS, VIDEO_CATEGORIES } from "./types";

const text = (max: number) => z.string().trim().max(max);

/** Media may only come from Cloudinary, the seed folder or dev uploads. */
export const mediaUrl = z
  .string()
  .trim()
  .max(1000)
  .refine(
    (u) =>
      /^https:\/\/res\.cloudinary\.com\/[\w-]+\//.test(u) ||
      /^\/(seed|uploads)\/[\w./-]+$/.test(u),
    "Unsupported media URL",
  );

export const assetSchema = z.object({
  url: mediaUrl,
  publicId: text(300).optional(),
  width: z.number().int().min(0).max(20000),
  height: z.number().int().min(0).max(20000),
});

export const projectImageSchema = assetSchema.extend({
  key: z.string().min(1).max(64),
  alt: text(200),
  layout: z.enum(IMAGE_LAYOUTS),
  label: text(60),
});

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, "Required")
  .max(120)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase letters, numbers and hyphens");

export const projectSchema = z.object({
  title: text(140).min(1, "Give the project a name"),
  slug: slugSchema,
  categoryId: z.string().regex(/^[a-f\d]{24}$/i).or(z.literal("")),
  location: text(140),
  year: text(20),
  area: text(60),
  role: text(200),
  credits: text(500),
  description: text(3000),
  images: z.array(projectImageSchema).max(200),
  coverKey: z.string().max(64),
  status: z.enum(["draft", "published"]),
});
export type ProjectInput = z.infer<typeof projectSchema>;

const optionalUrl = z.string().trim().max(500).url("Enter a full URL").or(z.literal(""));

export const profileSchema = z.object({
  name: text(120).min(1, "Required"),
  title: text(160),
  location: text(120),
  intro: text(1000),
  bio: text(3000),
  background: text(3000),
  philosophy: text(2000),
  portrait: assetSchema.nullable(),
  experience: z
    .array(
      z.object({
        role: text(140).min(1, "Required"),
        company: text(160),
        location: text(120),
        period: text(80),
        summary: text(800),
      }),
    )
    .max(40),
  education: z
    .array(z.object({ degree: text(160).min(1, "Required"), institution: text(160), period: text(80) }))
    .max(20),
  software: z.array(text(80)).max(60),
  skills: z.array(text(80)).max(60),
  languages: z.array(text(60)).max(20),
  cv: z.object({ url: mediaUrl, publicId: text(300).optional() }).nullable(),
  email: z.string().trim().email("Enter a valid email").or(z.literal("")),
  phone: text(40),
  whatsapp: text(40),
  behance: optionalUrl,
  linkedin: optionalUrl,
  instagram: optionalUrl,
});
export type ProfileInput = z.infer<typeof profileSchema>;

export const settingsSchema = z.object({
  siteTitle: text(120).min(1, "Required"),
  seoDescription: text(300),
  wordmark: text(60).min(1, "Required"),
  logo: assetSchema.nullable(),
  favicon: assetSchema.nullable(),
  heroImage: assetSchema.nullable(),
  heroIntro: text(800),
  footerNote: text(300),
  copyright: text(160),
});
export type SettingsInput = z.infer<typeof settingsSchema>;

const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Invalid project");
const focalSchema = z.object({ x: z.number().min(0).max(100), y: z.number().min(0).max(100) });

export const heroItemSchema = z.object({
  projectId: objectId,
  imageKey: z.string().max(64),
  image: assetSchema.nullable(),
  focal: focalSchema,
  mobileImageKey: z.string().max(64),
  mobileImage: assetSchema.nullable(),
  mobileFocal: focalSchema,
});

export const showcaseSchema = z.object({
  items: z
    .array(heroItemSchema)
    .max(12, "Choose up to 12 showcase projects")
    .refine((items) => new Set(items.map((i) => i.projectId)).size === items.length, "Each project can appear once"),
});
export type ShowcaseInput = z.infer<typeof showcaseSchema>;

/** The typographic opening. Name, profession and location are the profile's. */
export const heroTextSchema = z.object({
  heading: z
    .string()
    .trim()
    .min(1, "Required")
    .max(120)
    .refine((v) => v.split("\n").filter((l) => l.trim()).length <= 4, "Use at most four lines"),
  layout: z.enum(HERO_LAYOUTS),
  exploreLabel: text(40).min(1, "Required"),
  drawing: z.boolean(),
  name: text(120).min(1, "Required"),
  title: text(160),
  location: text(120),
});
export type HeroTextInput = z.infer<typeof heroTextSchema>;

/* ── Films ────────────────────────────────────────────── */

/** An upload reported by the browser. For Cloudinary only the public ID is used; the rest is read back on the server. */
export const videoUploadSchema = z.object({
  provider: z.enum(["cloudinary", "local"]),
  publicId: z.string().trim().max(300),
  url: z.string().trim().max(1000).optional(),
  width: z.number().min(0).max(20000).optional(),
  height: z.number().min(0).max(20000).optional(),
  duration: z.number().min(0).max(36000).optional(),
  bytes: z.number().min(0).optional(),
  format: z.string().max(12).optional(),
});

export const captionsSchema = z.object({
  url: mediaUrl,
  publicId: text(300).optional(),
  label: text(40),
  lang: z
    .string()
    .trim()
    .max(12)
    .regex(/^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,8})?$/, "Use a language code such as en or ar")
    .or(z.literal("")),
});

export const videoSchema = z.object({
  title: text(140).min(1, "Give the film a title"),
  description: text(600),
  location: text(140),
  year: text(20),
  category: z.enum(VIDEO_CATEGORIES),
  projectId: objectId.or(z.literal("")),
  /** A new upload to attach (or to replace the current video with); null keeps the current one. */
  upload: videoUploadSchema.nullable(),
  poster: assetSchema.nullable(),
  posterTime: z.number().min(0).max(36000).nullable(),
  posterFocal: focalSchema,
  captions: captionsSchema.nullable(),
  status: z.enum(["draft", "published"]),
  showOnHomepage: z.boolean(),
  /** 1-based position in the film list; null keeps the current place (new films go last). */
  position: z.number().int().min(1).max(1000).nullable(),
});
export type VideoInput = z.infer<typeof videoSchema>;

export const categorySchema = z.object({
  name: text(60).min(1, "Required"),
});

export const passwordSchema = z
  .object({
    current: z.string().min(1, "Required"),
    next: z.string().min(10, "Use at least 10 characters").max(200),
    confirm: z.string(),
  })
  .refine((v) => v.next === v.confirm, { message: "Passwords do not match", path: ["confirm"] });

export function slugify(input: string) {
  return input
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
}
