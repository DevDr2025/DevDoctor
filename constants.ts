export const AI_SIGNATURE = '<!-- DD_AI_SIG_v1.0 -->';

// --- GAME CONSTANTS ---

export const GAME_CONVERSATION_TOPICS: string[] = [
  "Game Title",
  "One-Sentence Description",
  "Main Gameplay & What Makes it Fun",
  "What Makes Your Game Special (USP)",
  "Target Audience",
  "Story / Premise",
  "Main Character & Motivation",
  "Game Setting",
  "Art Style",
  "Sound & Music Vibe",
  "Primary Target Platform",
  "Team Structure (Solo/Team)",
  "Current Development Stage / Last Completed Task",
  "Funding Request Amount",
  "Project Website or Social Media",
  "Any other crucial details",
];

export const GAME_PITCH_DECK_SLIDES: { title: string; prompt: string; visual?: string }[] = [
  { title: "Title Slide", prompt: "Create a compelling title, the game's name, and a tagline.", visual: "game_logo" },
  { title: "The Problem", prompt: "Describe the gap in the market or the player desire this game fulfills." },
  { title: "The Solution: Your Game", prompt: "Introduce your game as the solution. High concept pitch.", visual: "concept_art_1" },
  { title: "Gameplay & Core Loop", prompt: "Explain the core mechanics and what makes the gameplay compelling.", visual: "ui_mockup" },
  { title: "Unique Selling Proposition", prompt: "Detail what makes your game unique and better than the competition." },
  { title: "Target Audience", prompt: "Describe the ideal player for your game and the market size." },
  { title: "Art & Style", prompt: "Showcase the visual direction and aesthetic of the game.", visual: "concept_art_2" },
  { title: "The Team", prompt: "Briefly introduce the key team members and their expertise (you can invent this for now)." },
  { title: "The Ask & Roadmap", prompt: "State what you are looking for (funding, publisher) and a high-level project timeline." },
  { title: "Contact Information", prompt: "Provide contact details for follow-up." },
];

export const GAME_VISUAL_ASSETS: { key: string; description: string }[] = [
    { key: 'game_logo', description: 'A professional and iconic logo for the game.' },
    { key: 'concept_art_1', description: 'A key piece of concept art establishing the mood and a central character or scene.' },
    { key: 'concept_art_2', description: 'A second piece of concept art showcasing a different environment or gameplay moment.' },
    { key: 'ui_mockup', description: 'A mockup of the main gameplay screen or user interface (UI).' },
];


// --- APP CONSTANTS ---

export const APP_CONVERSATION_TOPICS: string[] = [
  "App Name",
  "One-Sentence Description (Elevator Pitch)",
  "Core Functionality & Key Features",
  "Problem It Solves (User Pain Point)",
  "Target User Persona",
  "Monetization Strategy (e.g., freemium, subscription, one-time purchase)",
  "Technology Stack (if known, e.g., mobile native, web app)",
  "Design Philosophy & UX/UI Style",
  "What Makes Your App Unique (Competitive Advantage)",
  "Team Structure (Solo/Team)",
  "Current Development Stage / Last Completed Task",
  "Funding Request Amount",
  "Project Website or Social Media",
  "Any other crucial details",
];

export const APP_PITCH_DECK_SLIDES: { title: string; prompt: string; visual?: string }[] = [
  { title: "Title Slide", prompt: "Create a compelling title, the app's name, and a tagline.", visual: "app_logo" },
  { title: "The Problem", prompt: "Clearly define the user pain point or market gap this app addresses." },
  { title: "The Solution: Your App", prompt: "Introduce your app as the definitive solution.", visual: "app_screen_1" },
  { title: "Features & Core Functionality", prompt: "Detail the key features and how they solve the user's problem.", visual: "app_screen_2" },
  { title: "Unique Value Proposition", prompt: "Explain what makes your app different and better than existing solutions." },
  { title: "Target Market & User", prompt: "Describe the ideal user for your app and the potential market size." },
  { title: "Design & UX/UI", prompt: "Showcase the app's design philosophy and user experience approach.", visual: "ui_flow_diagram" },
  { title: "The Team", prompt: "Briefly introduce the key team members and their expertise." },
  { title: "The Ask & Roadmap", prompt: "State your funding ask and provide a high-level project timeline." },
  { title: "Contact Information", prompt: "Provide contact details for follow-up." },
];

export const APP_VISUAL_ASSETS: { key: string; description: string }[] = [
    { key: 'app_logo', description: 'A modern, professional logo for the software application.' },
    { key: 'app_screen_1', description: 'A clean mockup of the applications main screen or dashboard.' },
    { key: 'app_screen_2', description: 'A mockup of a second, important screen showcasing a key feature.' },
    { key: 'ui_flow_diagram', description: 'A simple, stylish diagram showing the primary user flow.' },
];