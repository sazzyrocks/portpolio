export interface ProjectItem {
  id: string
  title: string
  category: string
  summary: string
  architecture: string
  stack: string[]
  highlights: { label: string; value: string }[]
  githubUrl?: string
  liveUrl?: string
  image?: string
  featured?: boolean
}

export interface ExperienceItem {
  role: string
  company: string
  period: string
  location: string
  summary: string
  contributions: string[]
  stack: string[]
}

export interface SkillGroup {
  category: string
  items: string[]
}

export interface ResearchWork {
  title: string
  domain: string
  abstract: string
  keywords: string[]
}

export const PORTFOLIO_DATA = {
  identity: {
    name: "Sajal Porey",
    role: "Software Developer | AI/ML Engineer",
    heroLines: ["Curiosity builds.", "I bring ideas to life."],
    subtitle:
      "Exploring the intersection of software engineering, artificial intelligence and meaningful digital experiences.",
  },

  about: {
    headline: "Engineering systems with curiosity and precision",
    paragraphs: [
      "I am a Computer Science Engineering student specializing in Artificial Intelligence and Machine Learning, drawn to the space where solid software architecture meets intelligent, human-centered products.",
      "From building scalable full-stack platforms and automated intelligence tools to training deep transfer learning models for medical imaging, I focus on turning research ideas into dependable, thoughtful software.",
    ],
    focusAreas: [
      {
        title: "Machine Learning & Vision",
        detail: "Deep transfer learning, medical radiograph classification, and retrieval-driven recommendation pipelines.",
      },
      {
        title: "Full-Stack Architecture",
        detail: "Clean APIs, responsive React interfaces, and resilient relational & document data systems.",
      },
      {
        title: "Interactive 3D & Graphics",
        detail: "Real-time WebGL shaders, physics-driven visuals, and fluid browser-based experiences.",
      },
    ],
  },

  featuredProjects: [
    {
      id: "cinematch-ai",
      title: "CineMatch AI",
      category: "Machine Learning · Recommender Systems",
      summary:
        "A movie recommendation system using machine learning to surface nuanced, taste-aligned film discoveries across genres, themes, and metadata.",
      architecture:
        "Combines TF-IDF metadata embeddings, cosine similarity vector scoring, and collaborative preference weighting wrapped in a fast Python/FastAPI inference service and clean web client.",
      stack: ["Python", "Scikit-learn", "FastAPI", "React", "Vector Similarity"],
      highlights: [
        { label: "Retrieval", value: "Hybrid Similarity" },
        { label: "Backend", value: "FastAPI Service" },
        { label: "Domain", value: "Recommender ML" },
      ],
      githubUrl: "https://github.com/sajal_porey",
      featured: true,
    },
    {
      id: "tb-detection",
      title: "TB Detection",
      category: "Deep Learning · Medical Imaging",
      summary:
        "Deep transfer learning research for tuberculosis detection using chest X-ray radiographs, prioritizing sensitivity and interpretable visual cues.",
      architecture:
        "Fine-tuned pretrained convolutional backbones (DenseNet/ResNet families) in PyTorch with stratified cross-validation, class-balanced loss, data augmentation, and Grad-CAM lesion localization maps.",
      stack: ["PyTorch", "Deep Learning", "Computer Vision", "Transfer Learning", "Grad-CAM"],
      highlights: [
        { label: "Modality", value: "Chest X-Rays" },
        { label: "Method", value: "Transfer Learning" },
        { label: "Explainability", value: "Grad-CAM Maps" },
      ],
      githubUrl: "https://github.com/sajal_porey",
      featured: true,
    },
    {
      id: "rivalscope",
      title: "RivalScope",
      category: "Automation · Competitive Intelligence",
      summary:
        "An automated competitor intelligence and pricing monitoring platform designed to track market shifts, product changes, and pricing signals reliably.",
      architecture:
        "Scheduled extraction workers parse structured competitor catalogs, normalize pricing diffs in PostgreSQL, and trigger threshold alerts through an Express/Node.js API and analytical dashboard.",
      stack: ["Node.js", "Express", "React", "PostgreSQL", "Automation"],
      highlights: [
        { label: "Tracking", value: "Pricing Diffs" },
        { label: "Storage", value: "PostgreSQL" },
        { label: "Pipeline", value: "Automated Alerts" },
      ],
      githubUrl: "https://github.com/sajal_porey",
      featured: true,
    },
  ] as ProjectItem[],

  otherProjects: [
    {
      id: "solaris",
      title: "SOLARIS",
      category: "3D & WebGL",
      summary:
        "Interactive 3D celestial simulation with procedural planetary textures, Keplerian orbital paths, and custom GLSL atmospheric shaders.",
      architecture:
        "Built with Three.js and custom GLSL fragment shaders to render planetary rings, solar bloom, and smooth orbital camera controls at 60 FPS.",
      stack: ["Three.js", "WebGL", "GLSL", "TypeScript"],
      highlights: [
        { label: "Rendering", value: "Custom GLSL" },
        { label: "Motion", value: "Keplerian Orbits" },
      ],
      image: "/assets/solaris.jpg",
      liveUrl: "https://solar-system-5xjaei1jg-sajalporeys-projects.vercel.app/solaris/",
      githubUrl: "https://github.com/sajal_porey",
    },
    {
      id: "repo-doctor",
      title: "RepoDoctor",
      category: "Developer Tooling",
      summary:
        "Automated GitHub repository health auditing assistant generating CI/CD workflows, security checks, and documentation checklists.",
      architecture:
        "Integrates with GitHub APIs to perform static configuration diagnostics, highlight exposed secrets/workflows, and scaffold Dependabot & CI pipelines.",
      stack: ["TypeScript", "Node.js", "GitHub API", "CI/CD"],
      highlights: [
        { label: "Audits", value: "12+ Static Checks" },
        { label: "Workflows", value: "PR-Ready CI" },
      ],
      image: "/assets/repo_doctor.jpg",
      githubUrl: "https://github.com/sajal_porey",
    },
    {
      id: "voiceshield-ai",
      title: "VoiceShield-AI",
      category: "AI & Audio Security",
      summary:
        "Real-time synthetic speech and deepfake voice detection platform powered by spectral acoustic feature decomposition.",
      architecture:
        "Processes STFT and MFCC spectral representations through PyTorch classification models served over high-throughput FastAPI endpoints.",
      stack: ["Python", "FastAPI", "PyTorch", "Audio DSP"],
      highlights: [
        { label: "Features", value: "STFT & MFCC" },
        { label: "Inference", value: "FastAPI Microservice" },
      ],
      image: "/assets/voiceshield_ai.jpg",
      githubUrl: "https://github.com/sajal_porey",
    },
  ] as ProjectItem[],

  experience: [
    {
      role: "AI Engineering Associate",
      company: "Infocus Group Pty Ltd.",
      period: "Industry Experience",
      location: "Remote / Engineering",
      summary:
        "Contributing to applied artificial intelligence systems, production data workflows, and software engineering initiatives bridging model research with client-ready applications.",
      contributions: [
        "Designed and iterated on machine learning pipelines, model evaluation routines, and clean Python/API integrations.",
        "Collaborated across engineering workflows to translate experimental AI prototypes into reliable, maintainable software modules.",
        "Applied structured testing, Linux/Docker tooling, and cloud deployment practices to support production deliverables.",
      ],
      stack: ["Python", "PyTorch", "FastAPI", "Docker", "Linux", "AWS"],
    },
  ] as ExperienceItem[],

  skills: [
    {
      category: "Languages",
      items: ["C", "C++", "Python", "JavaScript"],
    },
    {
      category: "Development",
      items: ["React", "Node.js", "Express", "FastAPI"],
    },
    {
      category: "Databases",
      items: ["MongoDB", "PostgreSQL"],
    },
    {
      category: "AI/ML",
      items: ["PyTorch", "Scikit-learn", "Deep Learning", "Computer Vision"],
    },
    {
      category: "Tools",
      items: ["Git", "Docker", "Linux", "AWS"],
    },
  ] as SkillGroup[],

  research: {
    interests: [
      "Medical Image Analysis & Clinical Decision Support",
      "Transfer Learning & Feature Representation Efficiency",
      "Hybrid Content-Collaborative Recommender Systems",
      "Audio Anti-Spoofing & Spectral Anomaly Detection",
    ],
    selectedWork: [
      {
        title: "Deep Transfer Learning for Tuberculosis Screening on Chest Radiographs",
        domain: "Computer Vision · Healthcare AI",
        abstract:
          "Investigated pretrained convolutional feature extractors and domain-calibrated augmentation strategies to improve thoracic tuberculosis classification accuracy while visualizing clinical region attention through Grad-CAM saliency.",
        keywords: ["PyTorch", "Transfer Learning", "Chest X-Ray", "Grad-CAM"],
      },
      {
        title: "Hybrid Semantic & Behavioral Feature Fusion for Media Recommendations",
        domain: "Machine Learning · Information Retrieval",
        abstract:
          "Evaluated sparse-dense feature blending across content embeddings and user affinity signals to mitigate cold-start degradation and improve top-K recommendation diversity.",
        keywords: ["Scikit-learn", "Cosine Similarity", "Cold-Start", "Retrieval"],
      },
    ] as ResearchWork[],
  },

  contact: {
    github: "https://github.com/sajal_porey",
    linkedin: "https://www.linkedin.com/in/sajal-p-786263325/",
    email: "sajal.porey20@gmail.com",
  },
}
