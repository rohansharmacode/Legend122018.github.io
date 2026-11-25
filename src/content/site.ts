/*
 * The one content model for the site.
 * The plain view (src/pages/index.astro) and every OS app read from here.
 * Type each fact once, in this file, and nowhere else.
 */

/** Ids of the OS apps that demonstrate a project. Each is also an app id in src/os/registry.ts. */
export type DemoAppId = 'orderbook' | 'chess' | 'orbit';

export interface Identity {
  name: string;
  headline: string;
  shortBio: string;
  /** Long bio, one string per paragraph. */
  longBio: string[];
  email: string;
  siteUrl: string;
}

export interface SiteLink {
  id: 'website' | 'github' | 'linkedin' | 'email';
  label: string;
  /** Text to show for the link, for example a handle or an address. */
  text: string;
  href: string;
}

export interface HeadlineResult {
  id: string;
  /** Short place, for example "4th of 500". */
  place: string;
  /** Competition name. */
  event: string;
  /** One full sentence for screen readers and the plain view. */
  sentence: string;
}

export interface EducationEntry {
  id: string;
  school: string;
  /** Short course line. */
  course: string;
  /** Result lines, in display order. */
  details: string[];
  dates: string;
}

export interface Competition {
  id: string;
  /** Placing or status, as it should be shown. */
  result: string;
  name: string;
  date: string;
  /** What the owner did. */
  summary: string;
  inProgress?: boolean;
  /** Id of a related project in `projects`, when there is one. */
  projectId?: string;
}

export interface Project {
  id: string;
  name: string;
  summary: string;
  /** Tools and materials. May be empty when not yet known. */
  builtWith: string[];
  /** Result or status. */
  result: string;
  /** Public link. Leave out when there is none. */
  link?: string;
  featured: boolean;
  /** OS app that demonstrates this project as a browser demo. */
  app?: DemoAppId;
}

export interface ExperienceEntry {
  id: string;
  role: string;
  organisation: string;
  /** Leave out when the dates are not confirmed. */
  dates?: string;
  summary: string;
}

export interface Community {
  name: string;
  role?: string;
}

export interface Award {
  id: string;
  title: string;
  detail: string;
}

export interface SkillGroup {
  area: string;
  skills: string[];
}

export interface TickerItem {
  /** Short upper case label, for example "BATTLECODE". */
  label: string;
  /** Short value, for example "10/1310". */
  value: string;
  /** Full sentence that says the same thing, for assistive technology. */
  detail: string;
}

export interface SiteMeta {
  title: string;
  description: string;
  /** Path of the Open Graph image inside public/. */
  ogImage: string;
  lang: string;
}

export const identity: Identity = {
  name: 'Rohan Sharma',
  headline:
    'Engineering student at Imperial College London, building trading systems, AI agents and competition bots.',
  shortBio:
    "Rohan Sharma is a first-year engineering student at Imperial College London and a quant trader and researcher on Queen's Tower Exchange, Imperial's live-data trading simulation. He builds trading systems, AI agents and game-playing bots, and wants to become a quant.",
  longBio: [
    "Rohan studies Engineering at Imperial College London and is on track for a First. He trades and researches strategies on Queen's Tower Exchange, Imperial's live-data exchange simulation, and builds his own market-making and portfolio models.",
    'His results include 1st at the RoboMasters robotics hackathon and 4th of 500 teams in the Optiver-sponsored AI Chessathon. He also finished 10th of 1,310 teams in Cambridge Battlecode and 4th of about 200 at Accel AI Innovate. Before university he took A* in A-level Maths and Further Maths and did engineering internships at MBDA and BAE Systems.',
  ],
  email: 'rohan.sharma126@imperial.ac.uk',
  siteUrl: 'https://rorosharma.me/',
};

export const meta: SiteMeta = {
  title: 'Rohan Sharma: trading systems, AI agents and competition bots',
  description: identity.headline,
  ogImage: '/og.png',
  lang: 'en-GB',
};

export const links: SiteLink[] = [
  {
    id: 'email',
    label: 'Email',
    text: identity.email,
    href: `mailto:${identity.email}`,
  },
  {
    id: 'github',
    label: 'GitHub',
    text: 'rohansharmacode',
    href: 'https://github.com/rohansharmacode',
  },
  {
    id: 'linkedin',
    label: 'LinkedIn',
    text: 'rohan-sharma-75091328b',
    href: 'https://www.linkedin.com/in/rohan-sharma-75091328b/',
  },
  {
    id: 'website',
    label: 'Website',
    text: 'rorosharma.me',
    href: identity.siteUrl,
  },
];

export const headlineResults: HeadlineResult[] = [
  {
    id: 'robomasters',
    place: '1st',
    event: 'RoboMasters robotics hackathon',
    sentence: '1st at the RoboMasters robotics hackathon.',
  },
  {
    id: 'chessathon',
    place: '4th of 500',
    event: 'AI Chessathon',
    sentence: '4th of 500 teams in the AI Chessathon.',
  },
  {
    id: 'battlecode',
    place: '10th of 1,310',
    event: 'Cambridge Battlecode',
    sentence: '10th of 1,310 teams in Cambridge Battlecode.',
  },
  {
    id: 'accel',
    place: '4th of about 200',
    event: 'Accel AI Innovate',
    sentence: '4th of about 200 at Accel AI Innovate.',
  },
];

export const education: EducationEntry[] = [
  {
    id: 'imperial',
    school: 'Imperial College London',
    course: 'Engineering, Year 1',
    details: ['Expected First Class Honours'],
    dates: 'Sep 2026 to present',
  },
  {
    id: 'qe-boys',
    school: "Queen Elizabeth's Boys' School, Barnet",
    course: 'A-levels and GCSEs',
    details: [
      'A-levels: Maths A* (95%+), Further Maths A* (95%+), Physics A, Design and Technology A, EPQ A*',
      'GCSEs: 10 A*',
    ],
    dates: 'Sep 2024 to Jun 2026',
  },
];

/** Newest first. */
export const competitions: Competition[] = [
  {
    id: 'phais-milkwars',
    result: 'In progress',
    name: 'PHAIS milkwars bot competition',
    date: 'Nov 2026',
    summary: 'Building a C++/WASM bot with collaborators.',
    inProgress: true,
  },
  {
    id: 'battlecode',
    result: '10th of 1,310 teams; UK finalist (4th of 190 UK teams in the qualifiers)',
    name: 'Cambridge Battlecode 2026a, final at the Cambridge Union',
    date: 'Oct to Nov 2026',
    summary:
      'Captained a two-person team. Shipped 50 versions of a C++ bot in nine days, each tested on a harness that plays about 15,000 games every 10 minutes.',
    projectId: 'battlecode-bot',
  },
  {
    id: 'openai-devday',
    result: 'Built Shift+ (no placing)',
    name: 'OpenAI DevDay Exchange Community Hackathon',
    date: 'Nov 2026',
    summary:
      'Built a rota app where hard rules in code decide who can cover a shift and the language model only ranks the options. 23 tests.',
    projectId: 'shift-plus',
  },
  {
    id: 'xrlabs',
    result: '5th',
    name: 'XRlabs Real-Time Vision Challenge, London Institute for Healthcare Engineering',
    date: '24 Oct 2026',
    summary:
      'Built a surgical tool-tip detector in one day: three ConvNeXt-Tiny networks at 113 fps. A verifier network lifted precision from 53% to 98%.',
    projectId: 'tool-tip-detector',
  },
  {
    id: 'accel',
    result: '4th of about 200',
    name: 'Accel AI Innovate, London',
    date: '15 Oct 2026',
    summary: 'With his team, built Orbit, an internship-hunting app, in two days.',
    projectId: 'orbit',
  },
  {
    id: 'robomasters',
    result: '1st',
    name: 'RoboMasters robotics hackathon, LEC Robotics, London',
    date: 'Oct 2026',
    summary:
      'Team of five assembled and programmed a UGOT robot for six missions and an autonomous final, in one evening.',
  },
  {
    id: 'chessathon',
    result: '4th of 500 teams (semi-finalist)',
    name: 'AI Chessathon, Optiver-sponsored, Encode London',
    date: 'Sep 2026',
    summary:
      'Built a Numba alpha-beta engine with a NumPy evaluation network trained on 4.55M positions. Reached the semi-finals of the 40-team knockout.',
    projectId: 'chess-engine',
  },
];

/** Featured projects first, then the rest. */
export const projects: Project[] = [
  {
    id: 'orbit',
    name: 'Orbit',
    summary:
      'Internship-hunting iPhone app: finds spring weeks and internships, tracks applications, and runs six Claude agents that draft and fact-check them.',
    builtWith: ['SwiftUI', 'Supabase', 'Claude API', 'Next.js'],
    result:
      '4th of about 200 at Accel AI Innovate. The roles feed pulls 338 employer sources and found 110 UK spring weeks from 65 firms. In development for the App Store.',
    link: 'https://orbit-three-gilt.vercel.app',
    featured: true,
    app: 'orbit',
  },
  {
    id: 'market-making-simulator',
    name: 'Market-making simulator',
    summary:
      'Simulated exchange with latency, queue priority across 4 market makers, toxic flow, news jumps and fees.',
    builtWith: ['Python', 'NumPy', 'pytest'],
    result:
      'Avellaneda-Stoikov skew: out-of-sample Sharpe 2.2 over 1,000 unseen days. Max drawdown 4.4% vs 37.8%.',
    link: 'https://github.com/rohansharmacode/market-making-simulator',
    featured: true,
    app: 'orderbook',
  },
  {
    id: 'chess-engine',
    name: 'Chess engine',
    summary:
      'Alpha-beta search with a self-trained evaluation network. Every change is gated on statistical match tests.',
    builtWith: ['Python', 'Numba', 'NumPy'],
    result: '4th of 500 teams in the AI Chessathon.',
    link: 'https://github.com/rohansharmacode/aichessathon-starter/tree/contempt-and-aspiration-window',
    featured: true,
    app: 'chess',
  },
  {
    id: 'battlecode-bot',
    name: 'Battlecode bot',
    summary: 'Game-playing bot for Cambridge Battlecode, with a test harness.',
    builtWith: ['C++'],
    result: '10th of 1,310 teams; UK finalist.',
    featured: false,
  },
  {
    id: 'tool-tip-detector',
    name: 'Surgical tool-tip detector',
    summary: 'Real-time detector that finds and names the tip of each surgical tool in video.',
    builtWith: ['ConvNeXt-Tiny', '6 cloud GPUs'],
    result: '5th at XRlabs. 113 fps. Precision 53% to 98%.',
    featured: false,
  },
  {
    id: 'shift-plus',
    name: 'Shift+',
    summary:
      'Rota app where hard rules in code decide who can cover a shift and the language model only ranks options.',
    builtWith: ['Language model API', '23 tests'],
    result: 'Built at the OpenAI DevDay Exchange Community Hackathon.',
    featured: false,
  },
  {
    id: 'model-portfolio',
    name: 'Multi-asset model portfolio',
    summary: 'Inverse-volatility portfolio of US equities, Treasuries and gold.',
    builtWith: ['Python', 'pandas'],
    result: '20-year backtest vs 60/40: Sharpe 0.97 vs 0.86, max drawdown 15% vs 27%.',
    featured: false,
  },
  {
    id: 'melrose-research',
    name: 'Melrose Industries equity research',
    summary: 'Fully sourced 10-year DCF and a 2-page buy note.',
    builtWith: ['Excel', 'Python'],
    result:
      'Fair value 609p vs a 450p share price (+35%) in Oct 2026. A student exercise, not investment advice.',
    link: 'https://github.com/rohansharmacode/melrose-valuation',
    featured: false,
  },
  {
    id: 'badminton-scoreboard',
    name: 'Badminton scoreboard and tracker',
    summary: 'LED scoreboard control over Bluetooth LE, plus a shuttlecock detector.',
    builtWith: ['Python', 'Wireshark', 'YOLO', 'Raspberry Pi'],
    result:
      'CREST Gold Award. Dropped links cut from about 30% to under 2%. Detector 97% accurate.',
    link: 'https://github.com/rohansharmacode/badminton-led-scoreboard',
    featured: false,
  },
  {
    id: 'lap-sim-dashboard',
    name: 'Formula Student lap-sim dashboard',
    summary: 'Lap simulation comparing baseline and modified electric and combustion cars.',
    builtWith: ['Web', 'GitHub Pages'],
    result: 'Live.',
    link: 'https://rohansharmacode.github.io/fs-lapsim-dashboard/',
    featured: false,
  },
  {
    id: 'fusion-recreation',
    name: 'Fusion 360 recreation',
    summary: "Personal project recreating Fusion 360's core CAD tools with Claude.",
    builtWith: ['Claude Code'],
    result: 'In progress.',
    featured: false,
  },
  {
    id: 'gecko-shoe',
    name: 'Gecko smart shoe',
    summary:
      'Imperial first-year project: a shoe whose tiled upper changes colour with smart materials. "One pair of shoes. Many looks."',
    builtWith: ['Foam and card prototype'],
    result: 'Presented with a physical prototype.',
    featured: false,
  },
  {
    id: 'energy-shoe',
    name: 'Energy-harvesting shoe',
    summary:
      'Piezoelectric sole, with machine learning on gait data to place the elements. Supervised by Prof Peter Childs.',
    builtWith: ['Planned: Python', 'ML'],
    result: 'In progress.',
    featured: false,
  },
  {
    id: 'femto-lift',
    name: 'Femto Lift',
    summary: 'Radial-trellis scissor lift designed with Overbury.',
    builtWith: ['FEA'],
    result: 'Validated to a 250 kg static load.',
    featured: false,
  },
  {
    id: 'cryobrace',
    name: 'CryoBrace',
    summary: 'His EPQ project.',
    builtWith: [],
    result: 'EPQ graded A*.',
    featured: false,
  },
];

/** Display order: lead role first. */
export const experience: ExperienceEntry[] = [
  {
    id: 'queens-tower-exchange',
    role: 'Quantitative Trader/Researcher',
    organisation: "Queen's Tower Exchange, AlgoSoc, Imperial College London",
    dates: 'Oct 2026 to present',
    summary:
      "Research and trade strategies on real Level 2 order books in Imperial's live-data exchange simulation, against 241 members in 35 teams. Building a coded strategy and a report for the team's quant developers and leads.",
  },
  {
    id: 'hrt-visit',
    role: 'Invite-only office visit',
    organisation: 'Hudson River Trading',
    dates: 'Nov 2026',
    summary: 'Visited the office and met HRT staff.',
  },
  {
    id: 'ascendia',
    role: 'Online tutor',
    organisation: 'Ascendia',
    dates: 'Nov 2026 to present',
    summary: 'Cambridge IGCSE Physics (Extended), one to one.',
  },
  {
    id: 'big-fish-tutors',
    role: 'Group tutor',
    organisation: 'Big Fish Tutors',
    summary: 'GCSE Maths and English to groups of 5 to 6. 50+ hours taught.',
  },
  {
    id: 'private-tutor',
    role: 'Private tutor',
    organisation: 'One-to-one tuition',
    summary: 'GCSE Maths and Physics, A-level Maths and Further Maths.',
  },
  {
    id: 'bae-systems',
    role: 'Engineering Intern',
    organisation: 'BAE Systems, Barrow-in-Furness',
    dates: 'Aug 2025',
    summary:
      'Selected for about 1 in 200 places. FEA, CFD and mould-flow analysis on Dreadnought-class submarine structures.',
  },
  {
    id: 'mbda',
    role: 'Engineering Intern',
    organisation: 'MBDA, Stevenage',
    dates: 'Jun 2025',
    summary:
      "Selected for about 1 in 300 places. Python outlier detection on about 400 sensor readings from a 3-hour environmental test. Findings matched the test team's.",
  },
];

export const communities: Community[] = [
  { name: 'Claude Builders Club', role: 'committee' },
  { name: 'YC Startup School' },
  { name: 'Imperial Entrepreneurs' },
  { name: 'EEESoc' },
  { name: 'DoCSoc' },
];

export const awards: Award[] = [
  {
    id: 'enginuity',
    title: 'Enginuity',
    detail:
      'Founded and led a 20-member engineering club to 25th of 90 in Greenpower racing, on the 3rd-lowest budget.',
  },
  {
    id: 'galactic-challenge',
    title: 'Galactic Challenge',
    detail: 'Captained a team to 2nd of 120 nationally, pitching the design to a judging panel.',
  },
  {
    id: 'maths',
    title: 'Maths',
    detail:
      'Top 1% internationally in the International Youth Maths Challenge. Top 5% nationally in UKMT Kangaroo and Ritangle.',
  },
  {
    id: 'computing',
    title: 'Computing',
    detail: 'Top Bebras score in the UK.',
  },
  {
    id: 'selection',
    title: 'Selection',
    detail: 'Picked for Oxford COMPOS and Cambridge STEM SMART (about 1 in 350).',
  },
  {
    id: 'crest-gold',
    title: 'CREST Gold Award',
    detail: 'For the badminton scoreboard and tracker.',
  },
];

export const skills: SkillGroup[] = [
  {
    area: 'Programming',
    skills: [
      'Python (NumPy, pandas, Numba)',
      'C++',
      'Swift and SwiftUI',
      'TypeScript and Next.js',
      'SQL',
      'Git',
      'pytest',
    ],
  },
  {
    area: 'AI and machine learning',
    skills: [
      'Claude and OpenAI APIs',
      'Multi-agent pipelines',
      'Networks trained from scratch in NumPy',
      'ConvNeXt',
      'YOLO',
      'OpenCV',
    ],
  },
  {
    area: 'Quant and statistics',
    skills: ['Probability', 'Hypothesis testing (SPRT)', 'Market microstructure', 'Backtesting'],
  },
  {
    area: 'Finance',
    skills: [
      'Excel (DCF, comparables, scenarios)',
      'Portfolio construction',
      'Risk metrics (Sharpe, drawdown)',
    ],
  },
  {
    area: 'Engineering',
    skills: ['FEA', 'CFD', 'CAD'],
  },
];

export const interests: string[] = [
  'National-level Eton Fives',
  'School 1st XI cricket',
  'Chess and chess puzzles',
  'Markets',
  'Gaming',
];

/** Short label and value pairs for the status ticker. Every value is a real result from above. */
export const tickerItems: TickerItem[] = [
  { label: 'ROBOMASTERS', value: '1ST', detail: '1st at the RoboMasters robotics hackathon.' },
  { label: 'CHESSATHON', value: '4/500', detail: '4th of 500 teams in the AI Chessathon.' },
  {
    label: 'BATTLECODE',
    value: '10/1310',
    detail: '10th of 1,310 teams in Cambridge Battlecode.',
  },
  { label: 'ACCEL', value: '4/~200', detail: '4th of about 200 at Accel AI Innovate.' },
  { label: 'XRLABS', value: '5TH', detail: '5th at the XRlabs Real-Time Vision Challenge.' },
  {
    label: 'MM SIM SHARPE',
    value: '2.2',
    detail: 'Market-making simulator: out-of-sample Sharpe 2.2 over 1,000 unseen days.',
  },
  {
    label: 'MM SIM MAX DD',
    value: '4.4%',
    detail: 'Market-making simulator: max drawdown 4.4% vs 37.8%.',
  },
  {
    label: 'DETECTOR',
    value: '113 FPS',
    detail: 'Surgical tool-tip detector: three ConvNeXt-Tiny networks at 113 fps.',
  },
  {
    label: 'PRECISION',
    value: '53% TO 98%',
    detail: 'Surgical tool-tip detector: a verifier network lifted precision from 53% to 98%.',
  },
  {
    label: 'QT EXCHANGE',
    value: '35 TEAMS',
    detail: "Queen's Tower Exchange: 241 members in 35 teams.",
  },
];

/** Everything in one object, for callers that want a single import. */
export const site = {
  meta,
  identity,
  links,
  headlineResults,
  education,
  competitions,
  projects,
  experience,
  communities,
  awards,
  skills,
  interests,
  tickerItems,
} as const;

export type Site = typeof site;

export function getProject(id: string): Project | undefined {
  return projects.find((project) => project.id === id);
}

export function featuredProjects(): Project[] {
  return projects.filter((project) => project.featured);
}

export function otherProjects(): Project[] {
  return projects.filter((project) => !project.featured);
}
