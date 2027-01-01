import type { Profile, Settings } from "./types";

/**
 * Initial content, rewritten from the designer's CV. It is written to the
 * database by `npm run seed` and is used as a fallback while the profile or
 * settings documents do not exist yet. Everything here is editable in /admin.
 */
export const defaultProfile: Profile = {
  name: "Muhammed Ajmal R.M",
  title: "Interior Designer & 3D Visualizer",
  location: "Dubai, UAE",
  intro:
    "I'm an interior designer and 3D visualizer based in Dubai, working across residential and commercial spaces. My work focuses on the relationship between light, materials and everyday living.",
  bio: "For six years I have designed and visualised homes, villas, apartments and commercial interiors across the UAE and India — first through my own studio in Kerala, and today as a 3D visualizer with contracting firms in Dubai.",
  background:
    "My work moves between design and delivery. I develop concepts, space plans and material palettes, turn architects' drawings into photorealistic renders, and prepare the joinery details and shop drawings that make a design buildable. Working closely with architects, contractors and clients has taught me to value spaces that are as practical as they are calm.",
  philosophy:
    "I believe good interiors are quiet. Natural light, honest materials and careful proportions do most of the work — everything else should support the way people actually live.",
  portrait: { url: "/seed/portrait.jpg", width: 768, height: 1064 },
  experience: [
    {
      role: "3D Visualizer",
      company: "Cameleon Contracting L.L.C",
      location: "Dubai, UAE",
      period: "2025 — Present",
      summary:
        "3D models and photorealistic renders for villas, apartments and commercial spaces, developed from architects' sketches and CAD drawings.",
    },
    {
      role: "3D Visualizer & Joinery Drafting",
      company: "Specs and Spaces Contracting L.L.C",
      location: "Dubai, UAE",
      period: "2024 — 2025",
      summary:
        "Renders and animations alongside shop drawings and joinery details for residential and commercial projects.",
    },
    {
      role: "Interior Designer",
      company: "TNH Orient Electromechanical LLC",
      location: "",
      period: "2023 — 2024",
      summary:
        "Design concepts, space planning, material selection and detailed joinery drawings, from the first client consultation to site survey.",
    },
    {
      role: "Founder & Principal",
      company: "Lives Decor",
      location: "Kerala, India",
      period: "2020 — 2022",
      summary:
        "Founded and led a residential and commercial interior design studio, managing every project from concept to final delivery.",
    },
    {
      role: "Interior Designer",
      company: "Comfold Smart Furniture",
      location: "Bangalore, India",
      period: "2018 — 2020",
      summary:
        "Visualised luxury villas, apartment complexes and commercial spaces with senior architects, coordinating joinery with contractors.",
    },
  ],
  education: [
    {
      degree: "Bachelor of Science in Interior Design",
      institution: "Mangalore University",
      period: "2014 — 2017",
    },
  ],
  software: [
    "AutoCAD",
    "3ds Max",
    "Corona Renderer",
    "V-Ray",
    "SketchUp",
    "Adobe Photoshop",
    "Lightroom",
    "Unreal Engine",
    "ArtCAM",
    "Filmora",
  ],
  skills: [
    "Space planning",
    "Concept development",
    "Material & colour selection",
    "Lighting design",
    "3D visualisation",
    "Joinery & shop drawings",
    "Interior photography",
    "Interior videography",
  ],
  languages: ["English", "Hindi", "Malayalam"],
  cv: { url: "/seed/muhammed-ajmal-cv.pdf" },
  email: "ajmaldesigner07@gmail.com",
  phone: "+971 56 510 5979",
  whatsapp: "+971 56 510 5979",
  behance: "https://www.behance.net/ajmalahmed5",
  linkedin: "https://www.linkedin.com/in/muhammed-ajmal-45a6b5240/",
  instagram: "",
};

export const defaultSettings: Settings = {
  siteTitle: "Muhammed Ajmal R.M — Interior Designer & 3D Visualizer",
  seoDescription:
    "Portfolio of Muhammed Ajmal R.M, an interior designer and 3D visualizer based in Dubai, working across residential and commercial spaces.",
  wordmark: "AJMAL R.M",
  logo: null,
  favicon: null,
  heroImage: null,
  heroIntro:
    "Residential and commercial interiors, shaped by light, material and the way people live. Designed and visualised in Dubai.",
  heroHeading: "Interior\nDesign &\nVisualization.",
  heroLayout: "stepped",
  heroExploreLabel: "Explore projects",
  heroDrawing: true,
  footerNote: "Available for interior design and visualisation commissions.",
  copyright: "Muhammed Ajmal R.M",
  featuredProjectIds: [],
  heroProjects: [],
  heroAutoplay: false,
  heroInterval: 6,
};
