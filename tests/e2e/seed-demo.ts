/**
 * Seeds the throwaway e2e database with the three demonstration projects,
 * using small local copies of their images (tests/e2e/fixtures, served from
 * public/uploads/e2e-fixtures during the run). Never touches Cloudinary.
 */
import mongoose from "mongoose";
import sharp from "sharp";
import path from "node:path";
import { CategoryModel, ProjectModel, SettingsModel } from "../../src/lib/models";
import { DEMO_PROJECTS, demoImageKey } from "../../scripts/portfolio/demo-content";

const FIXTURES = path.join(process.cwd(), "tests", "e2e", "fixtures");

async function main() {
  const uri = process.env.MONGODB_URI ?? "";
  if (!/portfolio_e2e/.test(uri)) throw new Error("The e2e demo seed only runs against the e2e database.");
  await mongoose.connect(uri);

  const cats = new Map((await CategoryModel.find().lean()).map((c) => [c.name, c._id]));
  const ids: mongoose.Types.ObjectId[] = [];
  for (const [order, p] of DEMO_PROJECTS.entries()) {
    const images = await Promise.all(
      p.images.map(async (img) => {
        const file = "plan" in img.source ? img.source.plan : `${img.source.unsplash}.jpg`;
        const meta = await sharp(path.join(FIXTURES, file)).metadata();
        return {
          key: demoImageKey(p, img),
          url: `/uploads/e2e-fixtures/${file}`,
          width: meta.width ?? 0,
          height: meta.height ?? 0,
          alt: img.alt,
          layout: img.layout,
          label: img.label ?? "",
        };
      }),
    );
    const doc = await ProjectModel.create({
      title: p.title,
      slug: p.slug,
      category: cats.get(p.category) ?? null,
      location: p.location,
      year: p.year,
      area: p.area,
      role: p.role,
      credits: p.credits,
      description: p.description,
      images,
      coverKey: images[0].key,
      status: "published",
      order,
      isDemo: true,
      demoKey: p.demoKey,
    });
    ids.push(doc._id);
  }
  await SettingsModel.updateOne(
    { key: "main" },
    {
      $set: {
        heroProjects: DEMO_PROJECTS.map((p, i) => ({
          project: ids[i],
          imageKey: `${p.demoKey}-${p.showcase.image}`,
          focal: p.showcase.focal,
          mobileFocal: p.showcase.mobileFocal,
        })),
      },
    },
  );
  await mongoose.disconnect();
  console.log(`Seeded ${ids.length} demo projects.`);
}

main().catch(async (e) => {
  console.error(e);
  await mongoose.disconnect();
  process.exit(1);
});
