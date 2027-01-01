import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
import { IMAGE_LAYOUTS, VIDEO_CATEGORIES } from "./types";

const AssetSchema = new Schema(
  {
    url: { type: String, required: true },
    publicId: { type: String, default: "" },
    width: { type: Number, default: 0 },
    height: { type: Number, default: 0 },
  },
  { _id: false },
);

/* ── Category ─────────────────────────────────────────── */

const CategorySchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    order: { type: Number, default: 0 },
  },
  { timestamps: true },
);

/* ── Project ──────────────────────────────────────────── */

const ProjectImageSchema = new Schema(
  {
    key: { type: String, required: true },
    url: { type: String, required: true },
    publicId: { type: String, default: "" },
    width: { type: Number, default: 0 },
    height: { type: Number, default: 0 },
    alt: { type: String, default: "" },
    layout: { type: String, enum: IMAGE_LAYOUTS, default: "full" },
    label: { type: String, default: "" },
  },
  { _id: false },
);

const ProjectSchema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    category: { type: Schema.Types.ObjectId, ref: "Category", default: null },
    location: { type: String, default: "" },
    year: { type: String, default: "" },
    area: { type: String, default: "" },
    role: { type: String, default: "" },
    credits: { type: String, default: "" },
    description: { type: String, default: "" },
    images: { type: [ProjectImageSchema], default: [] },
    coverKey: { type: String, default: "" },
    status: { type: String, enum: ["draft", "published"], default: "draft", index: true },
    order: { type: Number, default: 0, index: true },
    // Demonstration content created by `npm run seed:portfolio`. Hidden from the
    // public site in production unless SHOW_DEMO_PROJECTS=true.
    isDemo: { type: Boolean, default: false },
    // Stable identifier of a demonstration project, so re-seeding updates it.
    demoKey: { type: String, default: undefined },
  },
  { timestamps: true },
);
ProjectSchema.index({ status: 1, order: 1 });
ProjectSchema.index({ demoKey: 1 }, { unique: true, sparse: true });
ProjectSchema.index({ status: 1, category: 1, order: 1 });

/* ── Profile (single document) ────────────────────────── */

const ProfileSchema = new Schema(
  {
    key: { type: String, default: "main", unique: true },
    name: { type: String, default: "" },
    title: { type: String, default: "" },
    location: { type: String, default: "" },
    intro: { type: String, default: "" },
    bio: { type: String, default: "" },
    background: { type: String, default: "" },
    philosophy: { type: String, default: "" },
    portrait: { type: AssetSchema, default: null },
    experience: {
      type: [
        new Schema(
          {
            role: String,
            company: String,
            location: String,
            period: String,
            summary: String,
          },
          { _id: false },
        ),
      ],
      default: [],
    },
    education: {
      type: [new Schema({ degree: String, institution: String, period: String }, { _id: false })],
      default: [],
    },
    software: { type: [String], default: [] },
    skills: { type: [String], default: [] },
    languages: { type: [String], default: [] },
    cv: {
      type: new Schema({ url: String, publicId: String }, { _id: false }),
      default: null,
    },
    email: { type: String, default: "" },
    phone: { type: String, default: "" },
    whatsapp: { type: String, default: "" },
    behance: { type: String, default: "" },
    linkedin: { type: String, default: "" },
    instagram: { type: String, default: "" },
  },
  { timestamps: true },
);

/* ── Settings (single document) ───────────────────────── */

const FocalSchema = new Schema(
  {
    x: { type: Number, default: 50, min: 0, max: 100 },
    y: { type: Number, default: 50, min: 0, max: 100 },
  },
  { _id: false },
);

/** A project shown in the homepage hero, with its image choices. */
const HeroItemSchema = new Schema(
  {
    project: { type: Schema.Types.ObjectId, ref: "Project", required: true },
    imageKey: { type: String, default: "" },
    image: { type: AssetSchema, default: null },
    focal: { type: FocalSchema, default: () => ({ x: 50, y: 50 }) },
    mobileImageKey: { type: String, default: "" },
    mobileImage: { type: AssetSchema, default: null },
    mobileFocal: { type: FocalSchema, default: () => ({ x: 50, y: 50 }) },
  },
  { _id: false },
);

const SettingsSchema = new Schema(
  {
    key: { type: String, default: "main", unique: true },
    siteTitle: { type: String, default: "" },
    seoDescription: { type: String, default: "" },
    wordmark: { type: String, default: "" },
    logo: { type: AssetSchema, default: null },
    favicon: { type: AssetSchema, default: null },
    heroImage: { type: AssetSchema, default: null },
    heroIntro: { type: String, default: "" },
    // The typographic opening. Documents without these use the defaults.
    heroHeading: { type: String, default: undefined },
    heroLayout: { type: String, enum: ["stepped", "flush"], default: undefined },
    heroExploreLabel: { type: String, default: undefined },
    heroDrawing: { type: Boolean, default: undefined },
    footerNote: { type: String, default: "" },
    copyright: { type: String, default: "" },
    featuredProjectIds: { type: [Schema.Types.ObjectId], ref: "Project", default: [] },
    // The homepage project showcase (named for the former hero carousel);
    // documents without them read as empty/off.
    heroProjects: { type: [HeroItemSchema], default: [] },
    heroAutoplay: { type: Boolean, default: false },
    heroInterval: { type: Number, default: 6, min: 3, max: 20 },
  },
  { timestamps: true },
);

/* ── Video (films) ────────────────────────────────────── */

/** The facts of an uploaded video, as reported by Cloudinary (never the file itself). */
const VideoSourceSchema = new Schema(
  {
    provider: { type: String, enum: ["cloudinary", "local"], required: true },
    publicId: { type: String, default: "" },
    assetId: { type: String, default: "" },
    version: { type: Number, default: 0 },
    url: { type: String, required: true },
    width: { type: Number, default: 0 },
    height: { type: Number, default: 0 },
    duration: { type: Number, default: 0 },
    bytes: { type: Number, default: 0 },
    format: { type: String, default: "" },
    hls: { type: Boolean, default: false },
    processing: { type: String, enum: ["processing", "ready", "failed"], default: "processing" },
    error: { type: String, default: "" },
    checkedAt: { type: Date, default: null },
  },
  { _id: false },
);

const VideoSchema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    location: { type: String, default: "" },
    year: { type: String, default: "" },
    category: { type: String, enum: VIDEO_CATEGORIES, default: "interior-walkthrough" },
    project: { type: Schema.Types.ObjectId, ref: "Project", default: null },
    source: { type: VideoSourceSchema, default: null },
    pending: { type: VideoSourceSchema, default: null },
    poster: { type: AssetSchema, default: null },
    posterTime: { type: Number, default: null },
    posterFocal: { type: FocalSchema, default: () => ({ x: 50, y: 50 }) },
    captions: {
      type: new Schema(
        { url: String, publicId: String, label: { type: String, default: "" }, lang: { type: String, default: "" } },
        { _id: false },
      ),
      default: null,
    },
    status: { type: String, enum: ["draft", "published"], default: "draft" },
    showOnHomepage: { type: Boolean, default: true },
    order: { type: Number, default: 0 },
  },
  { timestamps: true },
);
// The homepage query: published, on the homepage, ready, in order.
VideoSchema.index({ status: 1, showOnHomepage: 1, "source.processing": 1, order: 1 });
VideoSchema.index({ order: 1 });
VideoSchema.index({ "source.publicId": 1 });
VideoSchema.index({ "pending.publicId": 1 });

/* ── Admin user ───────────────────────────────────────── */

const UserSchema = new Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
  },
  { timestamps: true },
);

function model<T extends Schema>(name: string, schema: T) {
  // In development, re-register on hot reload so schema changes apply
  // without restarting the server.
  if (process.env.NODE_ENV !== "production" && mongoose.models[name]) mongoose.deleteModel(name);
  return (mongoose.models[name] as Model<InferSchemaType<T>>) ?? mongoose.model(name, schema);
}

export const CategoryModel = model("Category", CategorySchema);
export const ProjectModel = model("Project", ProjectSchema);
export const ProfileModel = model("Profile", ProfileSchema);
export const SettingsModel = model("Settings", SettingsSchema);
export const UserModel = model("User", UserSchema);
export const VideoModel = model("Video", VideoSchema);
