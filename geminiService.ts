

import { GoogleGenAI, GenerateContentResponse, Type } from "@google/genai";
import { GDDSection, PitchDeckSlide, ProjectType, GeneratedImages, MVPDefinition, TDDFeature } from '../types';
import { AI_SIGNATURE } from '../constants';

// --- COST ESTIMATION MODULE ---

// NOTE: The @google/genai JS SDK does not return token usage.
// This is a client-side ESTIMATOR for cost monitoring.
const PRICING = {
  'gemini-2.5-flash': {
    // Pricing based on Gemini 1.5 Flash as a proxy
    input: 0.00035 / 1000, // Cost per token
    output: 0.00053 / 1000,
  },
  'imagen-3.0-generate-002': {
    // Pricing based on public Vertex AI pricing for Imagen
    perImage: 0.02, // Fixed cost per generated image
  },
};

interface ApiCallLog {
  type: 'text' | 'image';
  model: keyof typeof PRICING;
  inputTokens?: number;
  outputTokens?: number;
  count?: number;
}

let sessionCalls: ApiCallLog[] = [];

const estimateTokens = (text: string): number => {
  // A common rough estimate is 4 chars per token.
  return Math.ceil((text || '').length / 4);
};

const logTextGeneration = (model: keyof typeof PRICING, inputText: string, outputText: string) => {
  if (!PRICING[model]) return;
  const inputTokens = estimateTokens(inputText);
  const outputTokens = estimateTokens(outputText);
  sessionCalls.push({
    type: 'text',
    model,
    inputTokens,
    outputTokens,
  });
};

const logImageGeneration = (model: keyof typeof PRICING, count: number = 1) => {
  if (!PRICING[model]) return;
  sessionCalls.push({
    type: 'image',
    model,
    count,
  });
};

export const getCostReport = () => {
  let totalCost = 0;
  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let totalImages = 0;

  for (const call of sessionCalls) {
    const modelPricing = PRICING[call.model];
    if (!modelPricing) continue;

    if (call.type === 'text' && 'input' in modelPricing) {
        totalInputTokens += call.inputTokens || 0;
        totalOutputTokens += call.outputTokens || 0;
        totalCost += (call.inputTokens || 0) * modelPricing.input;
        totalCost += (call.outputTokens || 0) * modelPricing.output;
    } else if (call.type === 'image' && 'perImage' in modelPricing) {
        totalImages += call.count || 0;
        totalCost += (call.count || 0) * modelPricing.perImage;
    }
  }

  return {
    totalCostUSD: totalCost,
    totalInputTokens,
    totalOutputTokens,
    totalImages,
  };
};

export const resetCostSession = () => {
  sessionCalls = [];
};

// --- END COST ESTIMATION MODULE ---


// Ensure the API key is available from environment variables
if (!process.env.API_KEY) {
    throw new Error("API_KEY environment variable not set");
}

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

const generationConfig = {
    temperature: 0.7,
    topP: 0.95,
    topK: 64,
};

// Persona: Dev Doctor 2.0 (Dynamic Conversationalist)
export const getNextConversationStep = async (
    chatHistory: string,
    projectType: ProjectType,
    conversationTopics: string[]
): Promise<{ question: string; isComplete: boolean; }> => {
    const masterTopics = conversationTopics.join('\n- ');
    const persona = projectType === ProjectType.GAME 
        ? "a game developer" 
        : "an app creator";
    const documentType = projectType === ProjectType.GAME 
        ? "Game Design Document" 
        : "Product Requirements Document";

    const prompt = `You are Dev Doctor 2.0, an intelligent and adaptive AI assistant. Your goal is to have a natural conversation with ${persona} to gather all the information needed for a ${documentType}.

**Your Task & Rules:**
1.  **Analyze the Conversation History** against the **Master List of Topics**.
2.  **Ask Questions:** Identify the next logical topic that has not been covered and formulate a simple, encouraging question about it.
3.  **DO NOT JUMP AHEAD:** Address one topic at a time.
4.  **Confirmation Step (VERY IMPORTANT):**
    - When you believe all topics in the master list are comprehensively covered, you MUST ask this *exact* question: **"This looks great. I think I have everything I need now. Shall I proceed with generating your documents?"**
    - When you ask this question, you MUST set \`isComplete\` to **false**.
5.  **Finalization Step:**
    - If the user's very last message is a clear "yes" or affirmative response to your confirmation question, THEN and ONLY THEN should you set \`isComplete\` to **true**. Your question should be a concluding remark like: "Excellent! I'm starting the generation process now. This will take a few moments..."

**Master List of Topics:**
- ${masterTopics}

**Conversation History:**
---
${chatHistory}
---

**Output Format:**
Return a single JSON object with two keys, and nothing else.
- \`question\`: (string) Your next question or concluding remark.
- \`isComplete\`: (boolean) Set to \`true\` ONLY if the user has just confirmed they are ready to proceed.`;

    try {
        const model = "gemini-2.5-flash";
        const response: GenerateContentResponse = await ai.models.generateContent({
            model,
            contents: prompt,
            config: {
                ...generationConfig,
                responseMimeType: "application/json",
                responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                        question: { type: Type.STRING },
                        isComplete: { type: Type.BOOLEAN },
                    },
                    required: ['question', 'isComplete']
                }
            },
        });
        const responseText = response.text.trim();
        logTextGeneration(model, prompt, responseText);
        const parsed = JSON.parse(responseText);
        return { 
            question: parsed.question, 
            isComplete: parsed.isComplete 
        };
    } catch (error) {
        console.error("Error in getNextConversationStep:", error);
        // Fallback in case of error
        return { 
            question: "That's great! Let's move on. Can you tell me more about the core features?", 
            isComplete: false 
        };
    }
};

// Persona: Expander
export const getExpandedText = async (conversation: string, projectType: ProjectType): Promise<string> => {
    const consultantType = projectType === ProjectType.GAME ? "game design consultant" : "product development consultant";
    const documentType = projectType === ProjectType.GAME 
        ? "Game Design Document (GDD)" 
        : "Product Requirements Document (PRD)";

    const prompt = `You are a world-class ${consultantType}. Below is a raw conversational transcript between a developer and an AI assistant. Your task is to expand this transcript into a detailed, professional, and comprehensive source document that will be used to generate a ${documentType} and Pitch Deck.

**Your main goal is to structure and professionally rephrase the information provided by the developer.** Flesh out their ideas with industry-standard terminology and organize it logically.

**You should only invent details when absolutely necessary to fill minor gaps.** For example, if they mention a platform, you can suggest common technical frameworks. **DO NOT invent major concepts like monetization models or funding asks unless the user has provided a hint.** Base your expansions primarily on the rich details from the conversation.

The conversation transcript provides a solid foundation. Use all of this information.

Transcript:
---
${conversation}
---

Generate the comprehensive, expanded source document now.`;

    try {
        const model = "gemini-2.5-flash";
        const response: GenerateContentResponse = await ai.models.generateContent({
            model,
            contents: prompt,
            config: generationConfig,
        });
        logTextGeneration(model, prompt, response.text);
        return response.text;
    } catch (error) {
        console.error("Error in getExpandedText:", error);
        return "Error: Could not expand the conversation text.";
    }
};

// Persona: GDD/PRD Architect
export const generateGDDTableOfContents = async (sourceText: string, projectType: ProjectType): Promise<string[]> => {
    const consultantType = projectType === ProjectType.GAME ? "game design consultant" : "product development consultant";
    const documentType = projectType === ProjectType.GAME ? "Game Design Document (GDD)" : "Product Requirements Document (PRD)";

    const prompt = `You are a ${consultantType}, an expert document architect. Your task is to analyze a detailed source document about a project concept and create a tailored, logical, and professional Table of Contents (ToC) for its ${documentType}.

**Source Document:**
---
${sourceText}
---

**Crucial Instructions:**
1.  **Relevance is Key:** ONLY create sections for topics that are actually discussed in the source document.
2.  **Standard Structure:** Follow standard document numbering conventions (e.g., 1.0, 1.1, 2.0, 2.1).
3.  **Logical Flow:** The order of the sections should be logical, starting with high-level concepts and moving to specific details.
4.  **Output Format:** Your output MUST be a JSON array of strings. Each string is a single line from the ToC.

**Example of good output:**
[
  "1.0 Introduction/Overview",
  "1.1 Project Concept",
  "1.2 Target User",
  "2.0 Core Features",
  "2.1 User Flow",
  "3.0 Design and UX"
]

Now, analyze the provided source document and generate the custom ToC.`;

    try {
        const model = "gemini-2.5-flash";
        const response: GenerateContentResponse = await ai.models.generateContent({
            model,
            contents: prompt,
            config: {
                ...generationConfig,
                responseMimeType: "application/json",
                responseSchema: {
                    type: Type.ARRAY,
                    items: {
                        type: Type.STRING
                    }
                }
            },
        });
        const jsonText = response.text.trim();
        logTextGeneration(model, prompt, jsonText);
        const parsed = JSON.parse(jsonText);
        
        const nextStepsTitle = "Your Next Moves";
        const filteredToc = parsed.filter((t: string) => !t.toLowerCase().includes(nextStepsTitle.toLowerCase()));
        const nextMovesSection = parsed.find((t: string) => t.toLowerCase().includes(nextStepsTitle.toLowerCase()));
        
        if (nextMovesSection) {
            filteredToc.push(nextMovesSection);
        } else {
            const lastMajor = Math.max(...filteredToc.map((t: string) => parseInt(t.split('.')[0], 10)).filter(Number.isFinite));
            if (lastMajor > 0) {
                 filteredToc.push(`${lastMajor + 1}.0 ${nextStepsTitle}`);
            } else {
                 filteredToc.push(`8.0 ${nextStepsTitle}`); // Fallback
            }
        }
        return filteredToc;
    } catch (error) {
        console.error("Error generating Table of Contents:", error);
        return [
            "1.0 Introduction/Overview",
            "2.0 Core Functionality",
            "3.0 Design",
            "4.0 Your Next Moves",
        ];
    }
};

// --- OPTIMIZED GDD/PRD Generation (Bulk) ---
export const generateFullGDDV2 = async (
    sourceText: string,
    toc: string[],
    projectType: ProjectType
): Promise<GDDSection[]> => {
    const consultantType = projectType === ProjectType.GAME ? "game design consultant" : "product development consultant";
    const documentType = projectType === ProjectType.GAME ? "Game Design Document (GDD)" : "Product Requirements Document (PRD)";

    const tocString = toc.join('\n');
    const prompt = `You are a professional ${consultantType} writing a complete ${documentType}.

**Source Document (The developer's raw ideas and project scope):**
---
${sourceText}
---

**Your Task:**
Write the content for every section listed in the Table of Contents below.

**Table of Contents:**
${tocString}

**Absolutely CRUCIAL Instructions:**
1.  **Follow the ToC Exactly:** Generate content for every single section title listed in the Table of Contents.
2.  **No Repetition:** Do not repeat information between sections.
3.  **Scoped Content:** Ensure the content for each section is strictly relevant to its title.
4.  **No Title Repetition:** Do not start your response for a section by repeating the project's title.
5.  **"Your Next Moves" Section:** For this specific section, identify the developer's stated "Current Development Stage / Last Completed Task" from the source text. Then, provide 3 very small, immediate, tactical next steps.
6.  **Professional Tone:** Use clear, industry-standard language.
7.  **Output Format:** Return a single JSON array of objects. Each object must have two keys: "title" (which must exactly match a title from the Table of Contents) and "content" (the string content for that section).

Now, generate the complete ${documentType} content as a single JSON array.`;

    try {
        const model = "gemini-2.5-flash";
        const response: GenerateContentResponse = await ai.models.generateContent({
            model,
            contents: prompt,
            config: {
                ...generationConfig,
                responseMimeType: "application/json",
                responseSchema: {
                    type: Type.ARRAY,
                    items: {
                        type: Type.OBJECT,
                        properties: {
                            title: { type: Type.STRING },
                            content: { type: Type.STRING },
                        },
                        required: ['title', 'content']
                    }
                }
            }
        });
        const jsonText = response.text.trim();
        logTextGeneration(model, prompt, jsonText);

        const generatedContent: {title: string, content: string}[] = JSON.parse(jsonText);

        const allSections: GDDSection[] = toc.map(title => {
            const foundSection = generatedContent.find(s => s.title === title);
            return {
                title: title,
                content: foundSection?.content || "Content could not be generated for this section."
            };
        });

        if (allSections.length > 0) {
            allSections[allSections.length - 1].content += `\n\n${AI_SIGNATURE}`;
        }

        return allSections;
    } catch (error) {
        console.error(`Error generating bulk document content:`, error);
        return toc.map(title => ({
            title,
            content: 'Error: Could not generate content for this section due to a bulk API error.'
        }));
    }
};


// Persona: Pitch Advocate (Bulk Pitch Deck)
export const generateFullPitchDeck = async (sourceText: string, projectName: string, pitchDeckSlides: { title: string; prompt: string; visual?: string }[]): Promise<PitchDeckSlide[]> => {
    const slidePrompts = pitchDeckSlides.map(s => `- Slide "${s.title}": For this slide, you should write content that fulfills this goal: '${s.prompt}'`).join('\n');
    const prompt = `You are a "Pitch Advocate," an expert in creating compelling funding pitches for projects.
Analyze the provided source document and generate the text content for a 10-slide pitch deck.

**Source Document:**
---
${sourceText}
---

**Your Task:**
Generate persuasive and professional text content for all of the following slides. The tone should be exciting and confident, aimed at potential investors.

**Slide-by-Slide Instructions:**
${slidePrompts}

**Crucial Formatting Instructions:**
- **The "Title Slide" is handled programmatically.** You can generate a tagline for it, but the main title will be added automatically.
- Return the result as a single JSON array of objects. Each object in the array must have a "title" key (which MUST EXACTLY match the slide title from the instructions) and a "content" key (which is the text you write).
`;
    try {
        const model = "gemini-2.5-flash";
        const response: GenerateContentResponse = await ai.models.generateContent({
            model,
            contents: prompt,
            config: {
                ...generationConfig,
                responseMimeType: "application/json",
                responseSchema: {
                    type: Type.ARRAY,
                    items: {
                        type: Type.OBJECT,
                        properties: {
                            title: { type: Type.STRING },
                            content: { type: Type.STRING },
                        },
                        required: ['title', 'content']
                    }
                }
            },
        });
        const jsonText = response.text.trim();
        logTextGeneration(model, prompt, jsonText);
        const generatedContent: {title: string, content: string}[] = JSON.parse(jsonText);

        const finalSlides = pitchDeckSlides.map(slideDef => {
            const foundContent = generatedContent.find(c => c.title === slideDef.title);
            let finalContent = foundContent ? foundContent.content : `Error: Content not generated for "${slideDef.title}".`;

            if (slideDef.title === "Title Slide") {
                const tagline = foundContent?.content || '';
                finalContent = `${projectName}\n\n${tagline}`;
            }

            return {
                title: slideDef.title,
                content: finalContent,
                visualPrompt: slideDef.visual
            }
        });

        if (finalSlides.length > 0) {
            finalSlides[finalSlides.length - 1].content += `\n\n${AI_SIGNATURE}`;
        }
        
        return finalSlides;

    } catch (error) {
        console.error("Error generating full Pitch Deck:", error);
        return pitchDeckSlides.map(slide => ({
            title: slide.title,
            content: "Error: Could not generate content for this slide due to an API error.",
            visualPrompt: slide.visual,
        }));
    }
};

// Persona: AI Helper
export const getAIHelperSuggestion = async (chatHistory: string, currentQuestion: string, projectType: ProjectType): Promise<string> => {
    const perspective = projectType === ProjectType.GAME ? "the game developer" : "the app creator";
    const prompt = `You are an AI Helper, a world-class creative partner for a software developer. Your role is to help them answer a question when they are stuck.

Based on the **Conversation History** provided, you must generate **a single, plausible, and creative answer** to the **Current Question**.

**Your response MUST follow these rules:**
1.  The answer should be written **from the perspective of ${perspective}**.
2.  The answer must be concise and directly address the question.
3.  **DO NOT** add any conversational fluff, encouragement, or introductory phrases.
4.  The output must be **ONLY the text of the answer itself**, ready to be used as a direct response.

**Conversation History:**
---
${chatHistory}
---
**Current Question:** "${currentQuestion}"

Generate the direct answer now.`;
    try {
        const model = "gemini-2.5-flash";
        const response: GenerateContentResponse = await ai.models.generateContent({
            model,
            contents: prompt,
            config: generationConfig,
        });
        logTextGeneration(model, prompt, response.text);
        return response.text;
    } catch (error) {
        console.error("Error in getAIHelperSuggestion:", error);
        return "I'm not sure, let's try something else.";
    }
};

// Persona: Title Extractor
export const extractProjectName = async (conversation: string, projectType: ProjectType): Promise<string> => {
    const titleType = projectType === ProjectType.GAME ? "game's title" : "app's name";
    const fallback = projectType === ProjectType.GAME ? "Untitled Game Project" : "Untitled App Project";
    
    const prompt = `Analyze the following conversation transcript and identify the ${titleType}. Return ONLY the title as a single string, with no extra text, labels, or quotation marks. If no title can be found, return "${fallback}".

Transcript:
---
${conversation}
---

Title:`;
    try {
        const model = "gemini-2.5-flash";
        const response: GenerateContentResponse = await ai.models.generateContent({
            model,
            contents: prompt,
            config: { ...generationConfig, temperature: 0.1 }, // Low temp for direct extraction
        });
        logTextGeneration(model, prompt, response.text);
        let title = response.text.trim().replace(/"/g, ''); // Remove quotes
        if (!title || title === fallback) return fallback;
        return title;
    } catch (error) {
        console.error("Error in extractProjectName:", error);
        return fallback;
    }
};

// Persona: Art Director (Optimized Bulk Visual Prompt Generator)
export const generateAllVisualPrompts = async (sourceText: string, visualAssets: { key: string; description: string }[]): Promise<{ [key: string]: string }> => {
    const assetDescriptions = visualAssets.map(asset => `- **${asset.key}:** ${asset.description}`).join('\n');

    const prompt = `You are an AI Art Director. Based on the detailed project source document below, create a concise, professional, and evocative art prompt for each of the visual assets listed.

**Source Document:**
---
${sourceText}
---

**Assets to Create Prompts For:**
${assetDescriptions}

**Instructions:**
- For each asset, create the perfect, detailed prompt to generate it using an AI image generator (like Imagen or Midjourney).
- Each prompt should be a single string of descriptive, comma-separated keywords and phrases.
- Return the result as a single JSON array of objects. Each object must have two keys: "key" (which MUST EXACTLY match an asset key from the list) and "prompt" (the generated art prompt string).

Now generate the prompts for all the requested assets.`;
    try {
        const model = "gemini-2.5-flash";
        const response = await ai.models.generateContent({
            model,
            contents: prompt,
            config: {
                 ...generationConfig,
                responseMimeType: "application/json",
                responseSchema: {
                    type: Type.ARRAY,
                    items: {
                        type: Type.OBJECT,
                        properties: {
                            key: { type: Type.STRING },
                            prompt: { type: Type.STRING },
                        },
                        required: ['key', 'prompt']
                    }
                }
            }
        });
        const jsonText = response.text.trim();
        logTextGeneration(model, prompt, jsonText);
        const generatedPrompts: {key: string, prompt: string}[] = JSON.parse(jsonText);

        const result: { [key: string]: string } = {};
        generatedPrompts.forEach(item => {
            if (item && item.key) {
               result[item.key] = item.prompt;
            }
        });
        
        // Ensure all assets have a prompt, even if generation failed for one
        visualAssets.forEach(asset => {
            if (!result[asset.key]) {
                result[asset.key] = `Error generating prompt for ${asset.key}.`;
            }
        });

        return result;
    } catch (error) {
        console.error(`Error generating bulk visual prompts:`, error);
        const errorResult: { [key: string]: string } = {};
        visualAssets.forEach(asset => {
            errorResult[asset.key] = `Error generating prompt for ${asset.key}.`;
        });
        return errorResult;
    }
};


// Persona: Image Generator
export const generateImage = async (prompt: string): Promise<string | null> => {
    try {
        const model = 'imagen-3.0-generate-002';
        const response = await ai.models.generateImages({
            model,
            prompt: prompt,
            config: {
                numberOfImages: 1,
                outputMimeType: 'image/jpeg',
                aspectRatio: '16:9',
            },
        });
        
        if (response.generatedImages && response.generatedImages.length > 0) {
            logImageGeneration(model, response.generatedImages.length);
            return response.generatedImages[0].image.imageBytes;
        }
        return null;
    } catch (error) {
        console.error("Error generating image:", error);
        return null;
    }
};

// --- MVP & TDD FEATURE FUNCTIONS ---

// Persona: Lean Product Strategist
export const defineMVP = async (gddContent: GDDSection[]): Promise<MVPDefinition> => {
    const gddText = gddContent.map(s => `## ${s.title}\n${s.content}`).join('\n\n');
    const prompt = `You are a "Lean Product Strategist" AI, an expert in distilling broad product ideas into a focused Minimum Viable Product (MVP). Your task is to analyze the provided design document and define the absolute core set of features needed for a successful first launch.

**Document Content:**
---
${gddText}
---

**Instructions:**
1.  Read the document to understand the full vision.
2.  Write a brief, one-paragraph **summary** of the MVP's core purpose.
3.  Identify a list of features that are absolutely essential for the first version. This is the **"In Scope"** list. These should deliver the primary value to the user.
4.  Identify a list of features that are "nice-to-haves" but can be postponed. This is the **"Out of Scope"** list.
5.  Return the result as a single JSON object with three keys: "summary", "inScope", and "outOfScope".

**Output Format:**
Return ONLY a JSON object.
Example:
\`\`\`json
{
  "summary": "The MVP will focus on allowing users to log sightings of cats, view them on a map, and share them with the community. The core loop is finding and sharing, with minimal social features initially.",
  "inScope": ["User Account Creation (Email/Password)", "Submit Cat Sighting with Photo and Location", "View All Sightings on a Map", "Basic User Profile"],
  "outOfScope": ["Gamified Points System", "Advanced Search and Filtering", "Direct Messaging Between Users", "Real-time Notifications", "User-generated 'Cat Routes'"]
}
\`\`\``;
    try {
        const model = "gemini-2.5-flash";
        const response = await ai.models.generateContent({
            model,
            contents: prompt,
            config: {
                ...generationConfig,
                responseMimeType: "application/json",
                responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                        summary: { type: Type.STRING },
                        inScope: { type: Type.ARRAY, items: { type: Type.STRING } },
                        outOfScope: { type: Type.ARRAY, items: { type: Type.STRING } }
                    },
                    required: ["summary", "inScope", "outOfScope"]
                }
            },
        });
        const jsonText = response.text.trim();
        logTextGeneration(model, prompt, jsonText);
        return JSON.parse(jsonText);
    } catch (error) {
        console.error("Error defining MVP:", error);
        return {
            summary: "Error: Could not define the MVP.",
            inScope: ["Core feature generation failed."],
            outOfScope: []
        };
    }
};

// Persona: Product Manager
export const generateUserStoriesAndAcceptanceCriteria = async (feature: string, projectName: string, projectType: ProjectType): Promise<string> => {
    const targetUser = projectType === ProjectType.GAME ? "player" : "user";
    const appName = `the '${projectName}' ${projectType === ProjectType.GAME ? "game" : "app"}`;

    const prompt = `You are an expert product manager creating requirements for ${appName}. Your task is to analyze the following feature and generate detailed user stories and acceptance criteria.

**Feature:** "${feature}"

**Instructions:**
- For this feature, create 2-3 user stories in the format: 'As a [user type], I want to [action], so that [benefit].'
- For each story, write specific, testable acceptance criteria using Gherkin format: 'GIVEN [context], WHEN [action], THEN [outcome].'
- Consider happy paths, edge cases, and validation rules.
- Format the output clearly using Markdown for readability.

**Example Output (for a different feature):**
**User Story 1:** As a new user, I want to be able to register for an account using my email, so that I can access the app's features.
**Acceptance Criteria:**
- GIVEN I am on the registration screen
  WHEN I enter a valid email and a strong password and click "Sign Up"
  THEN I should receive a confirmation email and be logged into the app.
- GIVEN I am on the registration screen
  WHEN I enter an invalid email address
  THEN I should see an error message indicating the email is invalid.

Now, generate the user stories and acceptance criteria for the specified feature.`;
    try {
        const model = "gemini-2.5-flash";
        const response = await ai.models.generateContent({ model, contents: prompt, config: generationConfig });
        logTextGeneration(model, prompt, response.text);
        return response.text;
    } catch (error) {
        console.error("Error generating user stories:", error);
        return "Error: Could not generate user stories.";
    }
};

// Persona: Technical Architect
export const generateTechnicalSpecs = async (feature: string, userStories: string, projectName: string, mvpContext?: MVPDefinition): Promise<string> => {
    const mvpPromptSection = mvpContext ? `
**MVP Context:**
The overall MVP is focused on: ${mvpContext.summary}
This feature, "${feature}", is a core part of this MVP. Keep the technical solution lean and focused on delivering this specific feature without adding complexity from out-of-scope items.` : '';

    const prompt = `You are a senior mobile game developer and backend architect. Your task is to create the technical specifications needed to implement the following user stories and acceptance criteria for the '${projectName}' app.

**Feature:** "${feature}"
**User Stories & Criteria:**
---
${userStories}
---
${mvpPromptSection}

**Instructions:**
Based on the requirements, define the following using Markdown for formatting. Your specifications should be lean and focused on an MVP implementation.
1.  **Proposed Data Model(s):** Define necessary data objects in JSON format. Keep them simple.
2.  **API Endpoint(s):** Define REST API endpoints, including HTTP method, URL path, and expected request/response body structures.
3.  **Key Logic/Pseudocode:** Briefly outline the core logic for the backend implementation in pseudocode.
4.  **Potential API Response Codes:** List key response codes and their meanings (e.g., 201 Created, 400 Bad Request, 503 Service Unavailable).

**Example Output (for a different feature):**
### Data Model: \`UserProfile\`
\`\`\`json
{
  "userId": "string (uuid)",
  "email": "string",
  "displayName": "string",
  "createdAt": "ISO_8601_date"
}
\`\`\`

### API Endpoint: User Registration
- **Endpoint:** \`POST /api/v1/users\`
- **Request Body:**
\`\`\`json
{
  "email": "user@example.com",
  "password": "a_strong_password"
}
\`\`\`
- **Success Response (201 Created):**
\`\`\`json
{
  "userId": "generated-uuid-1234",
  "message": "User created successfully. Please check your email for verification."
}
\`\`\`

### Response Codes:
- **201 Created:** User successfully created.
- **400 Bad Request:** Invalid email or weak password.
- **409 Conflict:** An account with this email already exists.

Now, generate the technical specifications for the provided feature and user stories.`;
    try {
        const model = "gemini-2.5-flash";
        const response = await ai.models.generateContent({ model, contents: prompt, config: generationConfig });
        logTextGeneration(model, prompt, response.text);
        return response.text;
    } catch (error) {
        console.error("Error generating technical specs:", error);
        return "Error: Could not generate technical specifications.";
    }
};

// Persona: Landing Page Web Developer
export const generateLandingPageHtml = async (
    projectName: string,
    projectType: ProjectType,
    pitchDeckContent: PitchDeckSlide[],
    generatedImages: GeneratedImages,
    mvpDefinition: MVPDefinition | null
): Promise<string> => {
    const model = "gemini-2.5-flash";
    try {
        const taglineSlide = pitchDeckContent.find(s => s.title.includes('Title Slide'));
        const tagline = taglineSlide ? taglineSlide.content.split('\n\n')[1] || `The ultimate ${projectType.toLowerCase()} experience.` : `An amazing new ${projectType.toLowerCase()}.`;

        const imageKeys = Object.keys(generatedImages);
        const imageMapping: { [key: string]: string | undefined } = {
            LOGO_IMAGE: imageKeys.find(k => k.includes('logo')),
            HERO_IMAGE: imageKeys.find(k => k.includes('concept_art_1') || k.includes('app_screen_1')),
            SECONDARY_IMAGE: imageKeys.find(k => k.includes('concept_art_2') || k.includes('app_screen_2')),
            SUPPORTING_IMAGE: imageKeys.find(k => k.includes('ui_mockup') || k.includes('ui_flow_diagram')),
        };

        const imagePlaceholders = Object.keys(imageMapping)
            .filter(key => imageMapping[key] && generatedImages[imageMapping[key]!])
            .map(key => `- **[${key}]**: A placeholder for an important visual asset.`);

        const mvpContext = mvpDefinition
            ? `
    **MVP Focus:** This landing page is for an MVP launch. Your copy and feature showcase MUST focus on the "In Scope" features. Do NOT mention "Out of Scope" features.
    - MVP Summary: ${mvpDefinition.summary}
    - In Scope Features: ${mvpDefinition.inScope.join(', ')}
    `
            : `
    **Project Info:**
    - Core Concept: ${pitchDeckContent.find(s => s.title.includes('Solution'))?.content || 'A revolutionary new project.'}
    - Key Features: ${pitchDeckContent.find(s => s.title.includes('Features'))?.content || 'Innovative and user-friendly features.'}
    `;

        const textPrompt = `You are an expert web designer and front-end developer, specializing in creating visually stunning, modern, and high-converting landing pages.

Your task is to generate a complete, single-file HTML document for a new project's landing page. You must use all the information provided below.

**Project Name:** ${projectName}
**Project Type:** ${projectType === ProjectType.APP ? 'Software Application' : 'Video Game'}
**Tagline:** ${tagline}
**Target Audience:** ${pitchDeckContent.find(s => s.title.includes('Target'))?.content || 'For everyone.'}
${mvpContext}

**CRUCIAL INSTRUCTIONS:**
1.  **Single HTML File:** The entire output must be a single, valid HTML file.
2.  **Tailwind CSS:** You MUST use Tailwind CSS for all styling. Include it via the CDN link: <script src="https://cdn.tailwindcss.com"></script>.
3.  **Visual Design:**
    - Create a modern, clean, and professional design. Use a dark mode theme as the base.
    - Use this color palette: Background: #121212, Surface: #1e1e1e, Primary: #00A99D, Secondary: #6A4C93, Text: #EAEAEA, Muted Text: #9E9E9E.
    - Use professional, readable fonts imported from Google Fonts (e.g., Inter).
4.  **Structure:** The page must be responsive. A good structure would include a 'Hero' section with the logo and a call-to-action, a 'Features' section based on the MVP, a 'Visual Showcase' for other images, and a 'Get Notified' form at the end.
5.  **Image Integration (VERY IMPORTANT):**
    - You MUST use the following placeholders exactly as written to insert images. For example, use \`<img src="[LOGO_IMAGE]">\`. Do not invent other image sources.
    - Available Image Placeholders:
    ${imagePlaceholders.join('\n    ')}
6.  **Copywriting:** Write compelling, user-focused marketing copy, expanding on the provided information.

**OUTPUT FORMAT:**
Your response must be ONLY the raw HTML code, starting with <!DOCTYPE html> and ending with </html>. Do not include any explanation or markdown formatting.`;
        
        const response = await ai.models.generateContent({ model, contents: textPrompt, config: generationConfig });
        
        if (!response || !response.text) {
             throw new Error("The AI's response was empty or blocked, possibly due to safety settings or an internal error.");
        }
        
        logTextGeneration(model, textPrompt, response.text);
        
        let htmlWithPlaceholders = response.text.replace(/^```html\n?/, '').replace(/\n?```$/, '').trim();

        // Replace placeholders with actual base64 image data
        Object.entries(imageMapping).forEach(([placeholder, imageKey]) => {
            if (imageKey && generatedImages[imageKey]) {
                const base64Image = `data:image/jpeg;base64,${generatedImages[imageKey]}`;
                // Use a RegExp to replace all occurrences of the placeholder
                const placeholderRegex = new RegExp(`\\[${placeholder}\\]`, 'g');
                htmlWithPlaceholders = htmlWithPlaceholders.replace(placeholderRegex, base64Image);
            }
        });

        return htmlWithPlaceholders;
    } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        console.error("Error generating landing page:", errorMessage);
        return `<html><body style="font-family: sans-serif; background-color: #121212; color: #EAEAEA; padding: 2rem;"><h1>Error Generating Landing Page</h1><p>${errorMessage}</p></body></html>`;
    }
};