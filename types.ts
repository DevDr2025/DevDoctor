export enum ProjectType {
  GAME = 'GAME',
  APP = 'APP',
}

export enum WorkflowStep {
  HOME,
  PROJECT_TYPE_SELECTION,
  CONVERSATION,
  GENERATING, // Consolidated state
  COMPLETE,
}

export interface ChatMessage {
  sender: 'user' | 'ai' | 'system' | 'helper';
  text: string;
}

export interface GDDSection {
  title: string;
  content: string;
}

export interface PitchDeckSlide {
  title: string;
  content: string;
  visualPrompt?: string;
  image?: string;
}

export interface GeneratedImages {
  [key: string]: string; // key is a descriptor (e.g., 'logo'), value is base64 string
}

export interface TDDFeature {
  feature: string;
  userStories: string;
  technicalSpecs: string;
}

export interface MVPDefinition {
  summary: string;
  inScope: string[];
  outOfScope: string[];
}
