import React, { useState, useEffect, useCallback, useRef } from 'react';
import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';
import { WorkflowStep, ChatMessage, GDDSection, PitchDeckSlide, GeneratedImages, ProjectType, TDDFeature, MVPDefinition } from './types';
import { 
    GAME_PITCH_DECK_SLIDES, GAME_VISUAL_ASSETS, GAME_CONVERSATION_TOPICS,
    APP_PITCH_DECK_SLIDES, APP_VISUAL_ASSETS, APP_CONVERSATION_TOPICS
} from './constants';
import * as GeminiService from './services/geminiService';
import { SendIcon, BotIcon, UserIcon, LoaderIcon, DownloadIcon, LightbulbIcon, CheckIcon, FileCodeIcon, GlobeIcon, ChevronDownIcon, TargetIcon } from './components/icons';
import ShareButton from './components/ShareButton';

// Refactored Components
import { CostDisplay } from './components/CostDisplay';
import { DownloadProgressIndicator } from './components/DownloadProgressIndicator';
import { GenerationProgressIndicator } from './components/GenerationProgressIndicator';
import { ShareLandingPage } from './components/ShareLandingPage';
import { UnlockModal } from './components/UnlockModal';
import { ProjectTypeSelectionScreen } from './components/ProjectTypeSelectionScreen';
import { HomeScreen } from './components/HomeScreen';
import { TDDViewer } from './components/TDDViewer';
import { MVPViewer } from './components/MVPViewer';


// --- SESSION PERSISTENCE ---

const SESSION_STORAGE_KEY = 'devDoctorSession_v2';

const loadState = (): Partial<any> | null => {
    try {
        const savedState = localStorage.getItem(SESSION_STORAGE_KEY);
        return savedState ? JSON.parse(savedState) : null;
    } catch (e) {
        console.error("Failed to load state from localStorage", e);
        localStorage.removeItem(SESSION_STORAGE_KEY); // Clear corrupted state
        return null;
    }
};

const getInitialState = () => {
    const saved = loadState();
    // If the last session was marked as complete, clear it and start fresh.
    if (saved?.sessionComplete) {
        localStorage.removeItem(SESSION_STORAGE_KEY);
        return null;
    }
    return saved;
}

const initialState = getInitialState();


// --- PDF HELPER FUNCTIONS ---

const getGDDSectionStyle = (title: string): { tag: 'h2' | 'h3' | 'h4'; className: string } => {
    const trimmedTitle = title.trim();
    // Major heading: "1.0", "2.0", etc.
    if (/\d+\.0(\s|$)/.test(trimmedTitle)) {
        return { tag: 'h2', className: 'text-2xl font-bold text-brand-secondary mt-8 mb-4' };
    }
    // Tertiary heading: "1.1.1", "2.3.4", etc.
    if (/\d+\.\d+\.\d+(\s|$)/.test(trimmedTitle)) {
        return { tag: 'h4', className: 'text-lg font-semibold text-brand-text mt-4 mb-2' };
    }
    // Sub-heading: "1.1", "2.3", etc.
    if (/\d+\.\d+(\s|$)/.test(trimmedTitle)) {
        return { tag: 'h3', className: 'text-xl font-semibold text-brand-primary mt-6 mb-3' };
    }
    // Fallback for non-standard titles
    return { tag: 'h4', className: 'text-lg font-semibold text-brand-text mt-4 mb-2' };
};

const getColorFromClassName = (className: string): string => {
    if (className.includes('text-brand-secondary')) return '#a78bfa'; // Corresponds to Tailwind purple-400
    if (className.includes('text-brand-primary')) return '#2dd4bf';   // Corresponds to Tailwind teal-400
    if (className.includes('text-brand-text')) return '#EAEAEA';       // A light gray for text
    return '#EAEAEA'; // Default
};


// --- END HELPERS ---

const App: React.FC = () => {
    // Check for share link in the URL hash to handle client-side routing
    const isShareLink = window.location.hash.startsWith('#share_url=');
    if (isShareLink) {
        return <ShareLandingPage />;
    }
    
    const [workflowState, setWorkflowState] = useState<WorkflowStep>(initialState?.workflowState || WorkflowStep.HOME);
    const [isSessionUnlocked, setIsSessionUnlocked] = useState<boolean>(initialState?.isSessionUnlocked || false);
    const [isUnlockModalOpen, setIsUnlockModalOpen] = useState<boolean>(false);
    
    const [projectType, setProjectType] = useState<ProjectType | null>(initialState?.projectType || null);
    
    const [chatHistory, setChatHistory] = useState<ChatMessage[]>(initialState?.chatHistory || []);
    const [userInput, setUserInput] = useState<string>('');
    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [isAiThinking, setIsAiThinking] = useState<boolean>(false);
    const [isHelperLoading, setIsHelperLoading] = useState<boolean>(false);
    
    // Core Generation State
    const [isGenerating, setIsGenerating] = useState<boolean>(false);
    const [generationProgress, setGenerationProgress] = useState<{ percent: number; message: string }>({ percent: 0, message: ''});
    
    // Advanced Generation State
    const [isGeneratingAdvanced, setIsGeneratingAdvanced] = useState<boolean>(false);
    const [advancedGenerationProgress, setAdvancedGenerationProgress] = useState<{ percent: number; message: string }>({ percent: 0, message: ''});
    
    const [projectName, setProjectName] = useState<string>(initialState?.projectName || 'Untitled Project');

    // Final Document Content
    const [expandedText, setExpandedText] = useState<string>(initialState?.expandedText || '');
    const [gddContent, setGddContent] = useState<GDDSection[]>(initialState?.gddContent || []);
    const [pitchDeckContent, setPitchDeckContent] = useState<PitchDeckSlide[]>(initialState?.pitchDeckContent || []);
    const [generatedImages, setGeneratedImages] = useState<GeneratedImages>(initialState?.generatedImages || {});
    const [mvpDefinition, setMvpDefinition] = useState<MVPDefinition | null>(initialState?.mvpDefinition || null);
    const [tddContent, setTddContent] = useState<TDDFeature[] | null>(initialState?.tddContent || null);
    const [landingPageHtml, setLandingPageHtml] = useState<string | null>(initialState?.landingPageHtml || null);
    const [openSection, setOpenSection] = useState<'gdd' | 'pitch' | 'mvp' | 'tdd' | null>('gdd');
    
    // Download and session completion state
    const [isDownloading, setIsDownloading] = useState<boolean>(false);
    const [downloadProgress, setDownloadProgress] = useState<number>(0);
    const [downloadMessage, setDownloadMessage] = useState<string>('');
    const [sessionComplete, setSessionComplete] = useState<boolean>(initialState?.sessionComplete || false);
    
    // Cost Estimation State
    const [costReport, setCostReport] = useState<{ totalCostUSD: number } | null>(null);

    // UI Refs
    const chatEndRef = useRef<HTMLDivElement>(null);
    const userInputRef = useRef<HTMLInputElement>(null);

    // --- DYNAMIC CONSTANTS BASED ON PROJECT TYPE ---
    const activeConversationTopics = projectType === ProjectType.APP ? APP_CONVERSATION_TOPICS : GAME_CONVERSATION_TOPICS;
    const activePitchDeckSlides = projectType === ProjectType.APP ? APP_PITCH_DECK_SLIDES : GAME_PITCH_DECK_SLIDES;
    const activeVisualAssets = projectType === ProjectType.APP ? APP_VISUAL_ASSETS : GAME_VISUAL_ASSETS;

    // --- SESSION MANAGEMENT ---
    useEffect(() => {
        const stateToSave = {
            workflowState, isSessionUnlocked, projectType, chatHistory,
            projectName, expandedText, gddContent, pitchDeckContent,
            generatedImages, mvpDefinition, tddContent, landingPageHtml,
            sessionComplete,
        };
        localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(stateToSave));
    }, [
        workflowState, isSessionUnlocked, projectType, chatHistory,
        projectName, expandedText, gddContent, pitchDeckContent,
        generatedImages, mvpDefinition, tddContent, landingPageHtml,
        sessionComplete
    ]);
    
    // --- COST REPORTING ---
    useEffect(() => {
        // This effect updates the cost when final assets are generated
        // Real-time updates happen in the message handlers
        setCostReport(GeminiService.getCostReport());
    }, [gddContent, pitchDeckContent, generatedImages, mvpDefinition, tddContent, landingPageHtml]);


    // --- CORE & ADVANCED GENERATION WORKFLOW ---

    const runCoreGenerationProcess = async () => {
        setIsGenerating(true);
        const conversationText = chatHistory.map(m => `${m.sender}: ${m.text}`).join('\n');

        try {
            // 1. Expansion
            setGenerationProgress({ percent: 10, message: 'Expanding your ideas into a professional brief...'});
            const expanded = await GeminiService.getExpandedText(conversationText, projectType!);
            setExpandedText(expanded);
            
            // 2. GDD/PRD
            setGenerationProgress({ percent: 25, message: 'Generating Table of Contents...'});
            const toc = await GeminiService.generateGDDTableOfContents(expanded, projectType!);
            setGenerationProgress({ percent: 35, message: 'Generating GDD/PRD sections...'});
            const gdd = await GeminiService.generateFullGDDV2(expanded, toc, projectType!);
            setGddContent(gdd);

            // 3. Project Name
            setGenerationProgress({ percent: 50, message: 'Extracting project name...'});
            const extractedName = await GeminiService.extractProjectName(conversationText, projectType!);
            setProjectName(extractedName);
            
            // 4. Pitch Deck
            setGenerationProgress({ percent: 60, message: 'Creating your funding pitch deck...'});
            const slides = await GeminiService.generateFullPitchDeck(expanded, extractedName, activePitchDeckSlides);
            setPitchDeckContent(slides);

            // 5. Visuals
            setGenerationProgress({ percent: 75, message: 'Generating prompts for concept visuals...'});
            const prompts = await GeminiService.generateAllVisualPrompts(expanded, activeVisualAssets);
            const images: GeneratedImages = {};
            for (let i = 0; i < activeVisualAssets.length; i++) {
                const asset = activeVisualAssets[i];
                const progress = 80 + Math.round(((i + 1) / activeVisualAssets.length) * 20);
                setGenerationProgress({ percent: progress, message: `Generating image ${i + 1}/${activeVisualAssets.length}: ${asset.description}` });
                const prompt = prompts[asset.key] || `A concept for: ${asset.description}`;
                const imageData = await GeminiService.generateImage(prompt);
                if (imageData) images[asset.key] = imageData;
                setGeneratedImages(prev => ({ ...prev, [asset.key]: imageData! }));
            }

            setGenerationProgress({ percent: 100, message: 'Core assets generated successfully!'});
        } catch (error) {
            console.error("Core generation process failed:", error);
            setGenerationProgress({ percent: 100, message: 'An error occurred during core generation.'});
        } finally {
            setTimeout(() => {
                setIsGenerating(false);
                setWorkflowState(WorkflowStep.COMPLETE);
            }, 1500);
        }
    };

    const handleGenerateAdvancedAssets = async () => {
        if (!projectType || !gddContent.length || !expandedText) return;

        setIsGeneratingAdvanced(true);
        
        try {
            // 1. MVP Definition
            setAdvancedGenerationProgress({ percent: 10, message: 'Defining Minimum Viable Product...'});
            const mvp = await GeminiService.defineMVP(gddContent);
            setMvpDefinition(mvp);
            
            // 2. TDD
            setAdvancedGenerationProgress({ percent: 40, message: 'Generating Test-Driven Design documents...'});
            const tddPromises = mvp.inScope.map(async (feature) => {
                const userStories = await GeminiService.generateUserStoriesAndAcceptanceCriteria(feature, projectName, projectType);
                const technicalSpecs = await GeminiService.generateTechnicalSpecs(feature, userStories, projectName, mvp);
                return { feature, userStories, technicalSpecs };
            });
            const resolvedTdd = await Promise.all(tddPromises);
            setTddContent(resolvedTdd);

            // 3. Landing Page
            setAdvancedGenerationProgress({ percent: 80, message: 'Generating a focused landing page...'});
            const html = await GeminiService.generateLandingPageHtml(projectName, projectType, pitchDeckContent, generatedImages, mvp);
            setLandingPageHtml(html);

            setAdvancedGenerationProgress({ percent: 100, message: 'Advanced assets generated!'});

        } catch (error) {
            console.error("Advanced asset generation failed:", error);
            setAdvancedGenerationProgress({ percent: 100, message: 'An error occurred during advanced generation.'});
        } finally {
            setTimeout(() => {
                setIsGeneratingAdvanced(false);
                setSessionComplete(true);
            }, 1500);
        }
    };
    
    // --- WORKFLOW TRIGGER ---
    useEffect(() => {
        // This effect reliably triggers the core generation process when the workflow state changes to GENERATING.
        // It's guarded to only run once when the documents haven't been created yet.
        if (workflowState === WorkflowStep.GENERATING && gddContent.length === 0) {
            runCoreGenerationProcess();
        }
    }, [workflowState]); // Dependency array ensures this runs only when workflowState changes.



    // --- CHAT LOGIC ---
    useEffect(() => {
        setTimeout(() => {
            chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
        }, 100);
    }, [chatHistory]);

    const handleSendMessage = async (message: string) => {
        if (!message.trim() || isLoading) return;
        
        const newHistory: ChatMessage[] = [...chatHistory, { sender: 'user', text: message }];
        setChatHistory(newHistory);
        setUserInput('');
        setIsLoading(true);
        setIsAiThinking(true);
        
        const conversationText = newHistory.map(m => `${m.sender}: ${m.text}`).join('\n');
        const response = await GeminiService.getNextConversationStep(conversationText, projectType!, activeConversationTopics);
        
        setCostReport(GeminiService.getCostReport());

        setIsAiThinking(false);
        setChatHistory(prev => [...prev, { sender: 'ai', text: response.question }]);
        
        if (response.isComplete) {
            setWorkflowState(WorkflowStep.GENERATING);
        }
        setIsLoading(false);
        userInputRef.current?.focus();
    };

    const handleGetHelp = async () => {
        if (isLoading || isHelperLoading) return;
        setIsHelperLoading(true);
        
        const lastQuestion = [...chatHistory].reverse().find(m => m.sender === 'ai');
        if (lastQuestion) {
            const conversationText = chatHistory.map(m => `${m.sender}: ${m.text}`).join('\n');
            const suggestion = await GeminiService.getAIHelperSuggestion(conversationText, lastQuestion.text, projectType!);
            
            setCostReport(GeminiService.getCostReport());
            
            setChatHistory(prev => [...prev, { sender: 'helper', text: `Suggestion: ${suggestion}` }]);
            await handleSendMessage(suggestion);
        }
        setIsHelperLoading(false);
    };

    // --- DOWNLOAD HANDLERS ---
    
    const handleDownloadMvp = () => {
        if (!mvpDefinition) return;
        setIsDownloading(true);
        setDownloadMessage("Generating MVP PDF...");
        setDownloadProgress(10);
        
        const pdf = new jsPDF({ orientation: 'p', unit: 'px', format: 'a4', hotfixes: ['px_scaling'] });
        const pdfWidth = pdf.internal.pageSize.getWidth();
        const pdfHeight = pdf.internal.pageSize.getHeight();
        const margin = 40;
        const contentWidth = pdfWidth - margin * 2;

        const setPageBackground = () => {
            pdf.setFillColor('#121212');
            pdf.rect(0, 0, pdfWidth, pdfHeight, 'F');
        };

        setPageBackground();
        let yPos = margin;

        const checkPageBreak = (neededHeight: number) => {
            if (yPos + neededHeight > pdfHeight - margin) {
                pdf.addPage();
                setPageBackground();
                yPos = margin;
            }
        };

        pdf.setFontSize(24).setTextColor('#00A99D').text("Minimum Viable Product (MVP) Definition", pdfWidth / 2, yPos, { align: 'center' });
        yPos += 20;
        pdf.setFontSize(16).setTextColor('#9E9E9E').text(projectName, pdfWidth / 2, yPos, { align: 'center' });
        yPos += 40;

        pdf.setFontSize(12).setTextColor('#00A99D').setFont(undefined, 'bold').text("MVP Summary", margin, yPos);
        yPos += 15;
        pdf.setFontSize(10).setTextColor('#EAEAEA').setFont(undefined, 'normal');
        const summaryLines = pdf.splitTextToSize(mvpDefinition.summary, contentWidth);
        summaryLines.forEach((line: string) => { checkPageBreak(12); pdf.text(line, margin, yPos); yPos += 12; });
        yPos += 25;
        
        setDownloadProgress(50);
        
        checkPageBreak(30);
        pdf.setFontSize(14).setTextColor('#2dd4bf').setFont(undefined, 'bold').text("In Scope for MVP", margin, yPos);
        yPos += 20;
        pdf.setFontSize(10).setTextColor('#EAEAEA').setFont(undefined, 'normal');
        mvpDefinition.inScope.forEach(item => {
            checkPageBreak(12);
            pdf.text(`• ${item}`, margin + 10, yPos);
            yPos += 12;
        });
        yPos += 25;

        checkPageBreak(30);
        pdf.setFontSize(14).setTextColor('#fca5a5').setFont(undefined, 'bold').text("Out of Scope for MVP", margin, yPos);
        yPos += 20;
        pdf.setFontSize(10).setTextColor('#EAEAEA').setFont(undefined, 'normal');
        mvpDefinition.outOfScope.forEach(item => {
            checkPageBreak(12);
            pdf.text(`• ${item}`, margin + 10, yPos);
            yPos += 12;
        });

        setDownloadProgress(100);
        pdf.save(`${projectName.replace(/\s+/g, '_')}_MVP.pdf`);
        setIsDownloading(false);
    };

    const handleDownloadTDD = () => {
        if (!tddContent) return;

        setIsDownloading(true);
        setDownloadMessage("Generating TDD PDF...");
        setDownloadProgress(10);
        
        const pdf = new jsPDF({ orientation: 'p', unit: 'px', format: 'a4', hotfixes: ['px_scaling'] });
        const pdfWidth = pdf.internal.pageSize.getWidth();
        const pdfHeight = pdf.internal.pageSize.getHeight();
        const margin = 40;
        const contentWidth = pdfWidth - margin * 2;

        const setPageBackground = () => {
            pdf.setFillColor('#121212');
            pdf.rect(0, 0, pdfWidth, pdfHeight, 'F');
        };

        setPageBackground();
        let yPos = margin;

        const checkPageBreak = (neededHeight: number) => {
            if (yPos + neededHeight > pdfHeight - margin) {
                pdf.addPage();
                setPageBackground();
                yPos = margin;
            }
        };

        pdf.setFontSize(24).setTextColor('#00A99D').text("Test-Driven Design Document", pdfWidth / 2, yPos, { align: 'center' });
        yPos += 20;
        pdf.setFontSize(16).setTextColor('#9E9E9E').text(`${projectName} (MVP-Focused)`, pdfWidth / 2, yPos, { align: 'center' });
        yPos += 40;

        tddContent.forEach((feature, index) => {
            setDownloadProgress(10 + Math.round(((index + 1) / tddContent.length) * 80));
            setDownloadMessage(`Processing feature: ${feature.feature}`);
            
            checkPageBreak(40);
            pdf.setFontSize(18).setFont(undefined, 'bold').setTextColor('#6A4C93').text(`Feature: ${feature.feature}`, margin, yPos);
            yPos += 25;

            checkPageBreak(20);
            pdf.setFontSize(14).setTextColor('#00A99D').text("User Stories & Acceptance Criteria", margin, yPos);
            yPos += 20;

            const userStoryLines = feature.userStories.split('\n');
            userStoryLines.forEach(line => {
                checkPageBreak(12);
                pdf.setFontSize(10).setFont(undefined, 'normal').setTextColor('#EAEAEA');
                if (line.startsWith('**') && line.endsWith('**')) {
                    pdf.setFont(undefined, 'bold').text(line.replace(/\*\*/g, ''), margin, yPos);
                } else if (line.trim().startsWith('- ')) {
                    const gherkinMatch = line.match(/- (GIVEN|WHEN|THEN|AND|BUT)\s/i);
                    if (gherkinMatch) {
                        const keyword = gherkinMatch[1];
                        const rest = line.substring(line.indexOf(keyword) + keyword.length + 1);
                        pdf.setFont(undefined, 'bold').setTextColor('#00A99D').text(keyword, margin + 10, yPos);
                        pdf.setFont(undefined, 'normal').setTextColor('#EAEAEA').text(rest, margin + 10 + pdf.getStringUnitWidth(keyword) * 10 + 5, yPos);
                    } else {
                        pdf.text(line, margin + 10, yPos);
                    }
                } else {
                    pdf.text(line, margin, yPos);
                }
                yPos += 12;
            });
            yPos += 15;

            checkPageBreak(20);
            pdf.setFontSize(14).setTextColor('#00A99D').text("Technical Specifications", margin, yPos);
            yPos += 20;
            const techSpecLines = feature.technicalSpecs.split('\n');
            let inCodeBlock = false;
            techSpecLines.forEach(line => {
                checkPageBreak(12);
                if (line.startsWith('```')) { inCodeBlock = !inCodeBlock; yPos += 5; return; }
                if (inCodeBlock) {
                    pdf.setFont('courier', 'normal').setTextColor('#8be9fd').setFontSize(9).text(line, margin, yPos);
                } else {
                    pdf.setFont('helvetica', 'normal').setFontSize(10).setTextColor('#EAEAEA');
                    if (line.startsWith('### ')) pdf.setFont(undefined, 'bold').text(line.substring(4), margin, yPos);
                    else pdf.text(line, margin, yPos);
                }
                yPos += 12;
            });
            yPos += 30;
        });
        setDownloadProgress(100);
        setDownloadMessage("Finalizing PDF...");
        pdf.save(`${projectName.replace(/\s+/g, '_')}_TDD.pdf`);
        setIsDownloading(false);
    };
    
    const handleDownloadLandingPage = () => {
        if (!landingPageHtml) return;
        const blob = new Blob([landingPageHtml], { type: 'text/html' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'index.html';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    };

    const handleDownloadGDD = async () => {
        if (gddContent.length === 0) return;
        setIsDownloading(true);
        setDownloadProgress(0);
        setDownloadMessage('Preparing GDD for export...');
        
        const pdf = new jsPDF({ orientation: 'p', unit: 'px', format: 'a4', hotfixes: ['px_scaling']});
        const pdfWidth = pdf.internal.pageSize.getWidth();
        const pdfHeight = pdf.internal.pageSize.getHeight();
        const margin = 40;
        const contentWidth = pdfWidth - margin * 2;

        const setPageBackground = () => {
            pdf.setFillColor('#121212');
            pdf.rect(0, 0, pdfWidth, pdfHeight, 'F');
        };

        setPageBackground(); // Set background for the first page
        let yPos = margin;
        
        // --- Title Page Content ---
        pdf.setFontSize(28).setTextColor('#00A99D').text(projectName, pdfWidth / 2, yPos + 20, { align: 'center' });
        const docType = projectType === 'GAME' ? 'Game Design Document' : 'Product Requirements Document';
        pdf.setFontSize(16).setTextColor('#9E9E9E').text(docType, pdfWidth / 2, yPos + 45, { align: 'center' });
        yPos += 100;
        
        // --- Main Content Loop ---
        const totalSections = gddContent.length;
        for (let i = 0; i < totalSections; i++) {
            const section = gddContent[i];
            setDownloadProgress(20 + Math.round((i / totalSections) * 70));
            setDownloadMessage(`Processing section ${i+1}/${totalSections}: ${section.title}`);
            await new Promise(resolve => setTimeout(resolve, 50));

            const { tag, className } = getGDDSectionStyle(section.title);
            const style = {
                fontSize: tag === 'h2' ? 18 : (tag === 'h3' ? 14 : 12),
                color: getColorFromClassName(className),
            };
            const titleHeight = style.fontSize + 5;

            const checkAndAddPage = (neededHeight: number) => {
                 if (yPos + neededHeight > pdfHeight - margin) {
                    pdf.addPage();
                    setPageBackground();
                    yPos = margin;
                }
            }

            checkAndAddPage(titleHeight);
            pdf.setFontSize(style.fontSize).setTextColor(style.color).setFont(undefined, 'bold');
            pdf.text(section.title, margin, yPos);
            yPos += titleHeight;

            pdf.setFontSize(10).setTextColor('#EAEAEA').setFont(undefined, 'normal');
            const content = section.content.replace(/<!--.*?-->/g, '').trim();
            const textLines = pdf.splitTextToSize(content, contentWidth);
            
            textLines.forEach((line: string) => {
                checkAndAddPage(10); // Check space for the next line
                pdf.text(line, margin, yPos);
                yPos += 10;
            });
            yPos += 20; // Space after section
        }

        setDownloadProgress(100);
        setDownloadMessage('Finalizing PDF...');
        pdf.save(`${projectName.replace(/\s+/g, '_')}_${docType.replace(/\s+/g, '_')}.pdf`);
        setIsDownloading(false);
    };

    const handleDownloadPitchDeck = async () => {
        setIsDownloading(true);
        setDownloadProgress(0);
        setDownloadMessage('Preparing Pitch Deck...');

        const hiddenContainer = document.createElement('div');
        hiddenContainer.style.position = 'absolute';
        hiddenContainer.style.left = '-9999px';
        hiddenContainer.style.width = '1280px';
        document.body.appendChild(hiddenContainer);

        const pdf = new jsPDF({ orientation: 'l', unit: 'px', format: 'a4', hotfixes: ['px_scaling'] });
        
        for (let i = 0; i < pitchDeckContent.length; i++) {
            const slideContent = pitchDeckContent[i];
            const slideContainer = document.createElement('div');
            hiddenContainer.appendChild(slideContainer);
            
            const progress = Math.round(((i + 1) / pitchDeckContent.length) * 100);
            setDownloadProgress(progress);
            setDownloadMessage(`Capturing slide ${i + 1}/${pitchDeckContent.length}...`);
            
            // This is a simplified re-render. A more robust solution might use ReactDOM.createPortal.
            const slideWithVisual = slideContent.visualPrompt && generatedImages[slideContent.visualPrompt];
            slideContainer.innerHTML = `
                <div class="bg-brand-bg border border-brand-border rounded-lg shadow-lg overflow-hidden flex flex-col h-[720px] relative p-4" style="width: 1280px; height: 720px; font-family: 'Inter', sans-serif; color: #EAEAEA; background-color: #1e1e1e;">
                    <div class="px-6 py-4 flex-shrink-0">
                        <h4 style="font-size: 1.25rem; font-weight: bold; color: #00A99D;">
                            SLIDE ${i + 1}: ${slideContent.title}
                        </h4>
                    </div>
                    ${slideWithVisual ? `
                    <div style="flex-grow: 1; display: flex; flex-direction: column; min-height: 0;">
                        <div style="flex-basis: 45%; padding: 2rem; display: flex; flex-direction: column; justify-content: center; text-align: left; overflow-y: auto;">
                            <p style="font-size: 1.5rem; color: #9E9E9E; white-space: pre-wrap;">
                                ${slideContent.content.replace(/<!--.*?-->/g, '').trim()}
                            </p>
                        </div>
                        <div style="flex-basis: 55%; padding: 1rem; display: flex; align-items: center; justify-content: center; min-height: 0;">
                            <img src="data:image/jpeg;base64,${generatedImages[slideContent.visualPrompt!]}" style="max-width: 100%; max-height: 100%; object-fit: contain; border-radius: 0.375rem;"/>
                        </div>
                    </div>
                    ` : `
                    <div style="flex-grow: 1; padding: 1.5rem; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center;">
                         <p style="font-size: 1.875rem; color: #9E9E9E; white-space: pre-wrap;">
                            ${slideContent.content.replace(/<!--.*?-->/g, '').trim()}
                        </p>
                    </div>
                    `}
                </div>
            `;

            const canvas = await html2canvas(slideContainer.children[0] as HTMLElement, {
                scale: 2,
                backgroundColor: '#1e1e1e',
                useCORS: true,
            });

            const imgData = canvas.toDataURL('image/jpeg', 0.95);
            const pdfWidth = pdf.internal.pageSize.getWidth();
            const pdfHeight = pdf.internal.pageSize.getHeight();
            if (i > 0) pdf.addPage();
            pdf.addImage(imgData, 'JPEG', 0, 0, pdfWidth, pdfHeight);
        }
        
        document.body.removeChild(hiddenContainer);
        pdf.save(`${projectName.replace(/\s+/g, '_')}_Pitch_Deck.pdf`);
        setIsDownloading(false);
    };

    // --- OTHER HANDLERS ---
    const handleUnlockWithCode = (code: string) => {
        if (code.toUpperCase() === 'FREEBIE123') {
            setIsSessionUnlocked(true);
            setIsUnlockModalOpen(false);
            GeminiService.resetCostSession();
            return { success: true };
        }
        return { success: false, error: "Invalid access code. Please try again." };
    };

    const handleSimulatedPayment = () => {
        setIsSessionUnlocked(true);
        setIsUnlockModalOpen(false);
        GeminiService.resetCostSession();
    };

    const handleSelectProjectType = (type: ProjectType) => {
        setProjectType(type);
        setWorkflowState(WorkflowStep.CONVERSATION);
        setChatHistory([{ sender: 'ai', text: `Great! Let's talk about your new ${type.toLowerCase()} project. To start, what's the name of your project?` }]);
    };
    
    const handleResetSession = () => {
        localStorage.removeItem(SESSION_STORAGE_KEY);
        window.location.reload();
    };


    // --- RENDER LOGIC ---

    if (!isSessionUnlocked) {
        return (
            <>
                <HomeScreen onUnlock={() => setIsUnlockModalOpen(true)} />
                {isUnlockModalOpen && (
                    <UnlockModal
                        onClose={() => setIsUnlockModalOpen(false)}
                        onUnlockWithCode={handleUnlockWithCode}
                        onUnlockWithPayment={handleSimulatedPayment}
                    />
                )}
            </>
        );
    }
    
    if (!projectType) {
        return <ProjectTypeSelectionScreen onSelect={handleSelectProjectType} />;
    }

    if (workflowState < WorkflowStep.COMPLETE) {
        return (
             <div className="flex flex-col h-screen max-h-screen bg-brand-bg font-sans">
                <GenerationProgressIndicator 
                    isActive={workflowState === WorkflowStep.GENERATING} 
                    progress={generationProgress.percent} 
                    message={generationProgress.message} 
                    title="Generating Core Documents"
                />

                 <header className="p-4 bg-brand-surface border-b border-brand-border flex justify-between items-center z-10 flex-shrink-0">
                    <h1 className="text-xl font-bold text-brand-primary truncate">{projectName}</h1>
                    {costReport && <CostDisplay report={costReport} />}
                </header>

                <main className="flex-1 overflow-y-auto p-4 space-y-4" aria-live="polite">
                    {chatHistory.map((msg, index) => (
                        <div key={index} className={`flex items-start gap-3 ${msg.sender === 'user' ? 'justify-end' : ''}`}>
                            {msg.sender === 'ai' && <BotIcon className="w-8 h-8 text-brand-primary flex-shrink-0 mt-1" />}
                            {msg.sender === 'helper' && <LightbulbIcon className="w-8 h-8 text-yellow-400 flex-shrink-0 mt-1" />}
                            <div className={`max-w-xl p-3 rounded-lg whitespace-pre-wrap break-words ${
                                msg.sender === 'user' ? 'bg-brand-secondary text-white' : 
                                msg.sender === 'helper' ? 'bg-yellow-900/50 border border-yellow-400/50 text-yellow-200' :
                                'bg-brand-surface'
                            }`}>
                                {msg.text}
                            </div>
                            {msg.sender === 'user' && <UserIcon className="w-8 h-8 text-brand-secondary flex-shrink-0 mt-1" />}
                        </div>
                    ))}
                    {isAiThinking && (
                         <div className="flex items-start gap-3">
                            <BotIcon className="w-8 h-8 text-brand-primary flex-shrink-0 mt-1" />
                            <div className="max-w-xl p-3 rounded-lg bg-brand-surface flex items-center gap-2">
                                <LoaderIcon className="w-5 h-5 animate-spin" />
                                <span className="text-brand-text-muted">Thinking...</span>
                            </div>
                        </div>
                    )}
                    <div ref={chatEndRef} />
                </main>
                
                {workflowState === WorkflowStep.CONVERSATION && (
                    <footer className="p-4 bg-brand-surface border-t border-brand-border z-10 flex-shrink-0">
                        <div className="max-w-4xl mx-auto">
                            <form onSubmit={(e) => { e.preventDefault(); handleSendMessage(userInput); }} className="flex items-center gap-3">
                                <input
                                    ref={userInputRef}
                                    type="text"
                                    value={userInput}
                                    onChange={(e) => setUserInput(e.target.value)}
                                    placeholder="Type your answer here..."
                                    disabled={isLoading}
                                    className="flex-1 bg-brand-bg border border-brand-border rounded-lg px-4 py-3 focus:outline-none focus:ring-2 focus:ring-brand-primary disabled:opacity-50"
                                    aria-label="Your response"
                                />
                                <button
                                    type="submit"
                                    disabled={isLoading || !userInput.trim()}
                                    className="p-3 bg-brand-primary hover:bg-teal-500 rounded-full text-white disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex-shrink-0"
                                    aria-label="Send message"
                                >
                                    <SendIcon className="w-6 h-6" />
                                </button>
                                <button
                                    type="button"
                                    onClick={handleGetHelp}
                                    disabled={isLoading || isHelperLoading}
                                    className="p-3 bg-yellow-500/20 hover:bg-yellow-500/40 rounded-full text-yellow-400 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex-shrink-0"
                                    aria-label="Get AI suggestion"
                                >
                                    {isHelperLoading ? <LoaderIcon className="w-6 h-6 animate-spin" /> : <LightbulbIcon className="w-6 h-6" />}
                                </button>
                            </form>
                        </div>
                    </footer>
                )}
            </div>
        );
    }
    
    // --- COMPLETE STATE VIEW ---
    return (
        <div className="w-full min-h-screen bg-brand-bg font-sans text-brand-text">
            {isDownloading && <DownloadProgressIndicator progress={downloadProgress} message={downloadMessage} />}
            <GenerationProgressIndicator 
                isActive={isGeneratingAdvanced} 
                progress={advancedGenerationProgress.percent} 
                message={advancedGenerationProgress.message} 
                title="Generating Advanced Assets"
            />
            
            <header className="p-4 bg-brand-surface border-b border-brand-border sticky top-0 z-20 backdrop-blur-sm bg-opacity-80">
                <div className="max-w-7xl mx-auto flex flex-col sm:flex-row justify-between items-center gap-4">
                     <div className="text-center sm:text-left">
                        <h1 className="text-2xl font-bold text-brand-primary">{projectName}</h1>
                        <p className="text-sm text-brand-text-muted">Your project assets are ready!</p>
                    </div>
                    {costReport && <CostDisplay report={costReport} />}
                </div>
            </header>
            
            <main className="max-w-7xl mx-auto p-2 sm:p-4 lg:p-6">
                <div className="bg-brand-surface/80 rounded-lg p-4 sm:p-6 mb-6 sticky top-[80px] z-10 backdrop-blur-md">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="md:col-span-2 text-center mb-2">
                             <h2 className="text-xl font-semibold text-brand-text">All Assets Generated</h2>
                            <p className="text-sm text-brand-text-muted">Export your generated documents below or start a new session.</p>
                        </div>
                        <button
                            onClick={handleResetSession}
                            className="md:col-span-2 bg-brand-secondary hover:bg-purple-700 text-white font-bold py-3 px-6 rounded-lg transition-colors"
                        >
                            Start New Session
                        </button>
                    </div>
                </div>

                {/* --- Main Content Accordions --- */}
                <div className="space-y-4">
                    {/* GDD/PRD Accordion */}
                    <div className="bg-brand-surface rounded-lg border border-brand-border overflow-hidden">
                        <button
                            onClick={() => setOpenSection(openSection === 'gdd' ? null : 'gdd')}
                            className="w-full flex justify-between items-center p-4 text-left hover:bg-brand-border/20 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
                            aria-expanded={openSection === 'gdd'}
                            aria-controls="gdd-content"
                        >
                            <h3 className="text-xl font-bold text-brand-secondary">
                                {projectType === 'GAME' ? 'Game Design Document' : 'Product Requirements Document'}
                            </h3>
                            <div className="flex items-center gap-4">
                               <button
                                    onClick={(e) => { e.stopPropagation(); handleDownloadGDD(); }}
                                    disabled={isDownloading || gddContent.length === 0}
                                    className="flex items-center justify-center gap-2 font-bold py-2 px-4 rounded-lg transition-colors bg-brand-primary hover:bg-teal-500 disabled:opacity-50"
                                >
                                    <DownloadIcon className="w-5 h-5"/> PDF
                                </button>
                                <ChevronDownIcon className={`w-6 h-6 text-brand-text-muted transition-transform duration-300 ${openSection === 'gdd' ? 'rotate-180' : ''}`} />
                            </div>
                        </button>
                        {openSection === 'gdd' && (
                            <div id="gdd-content" className="p-4 sm:p-8 border-t border-brand-border">
                                <div className="space-y-2">
                                    {gddContent.map((section, index) => {
                                        const { tag: Tag, className } = getGDDSectionStyle(section.title);
                                        const finalClassName = index === 0 ? className.replace(/mt-\d+/, 'mt-0') : className;
                                        return (
                                            <div key={index}>
                                                <Tag className={finalClassName}>{section.title}</Tag>
                                                <p className="mt-2 text-brand-text-muted whitespace-pre-wrap">{section.content.replace(/<!--.*?-->/g, '').trim()}</p>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Pitch Deck Accordion */}
                    <div className="bg-brand-surface rounded-lg border border-brand-border overflow-hidden">
                        <button
                            onClick={() => setOpenSection(openSection === 'pitch' ? null : 'pitch')}
                            className="w-full flex justify-between items-center p-4 text-left hover:bg-brand-border/20 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
                             aria-expanded={openSection === 'pitch'}
                             aria-controls="pitch-deck-content"
                        >
                            <h3 className="text-xl font-bold text-brand-secondary">Pitch Deck</h3>
                             <div className="flex items-center gap-4">
                               <button
                                    onClick={(e) => { e.stopPropagation(); handleDownloadPitchDeck(); }}
                                    disabled={isDownloading || pitchDeckContent.length === 0}
                                    className="flex items-center justify-center gap-2 font-bold py-2 px-4 rounded-lg transition-colors bg-brand-primary hover:bg-teal-500 disabled:opacity-50"
                                >
                                    <DownloadIcon className="w-5 h-5"/> PDF
                                </button>
                                <ChevronDownIcon className={`w-6 h-6 text-brand-text-muted transition-transform duration-300 ${openSection === 'pitch' ? 'rotate-180' : ''}`} />
                            </div>
                        </button>
                        {openSection === 'pitch' && (
                            <div id="pitch-deck-content" className="p-4 sm:p-8 space-y-8 border-t border-brand-border">
                                {pitchDeckContent.map((slide, index) => {
                                    const slideWithVisual = slide.visualPrompt && generatedImages[slide.visualPrompt];
                                    return (
                                        <div
                                            key={index}
                                            className="bg-brand-bg border border-brand-border rounded-lg shadow-lg overflow-hidden flex flex-col min-h-[60vh] md:min-h-[70vh] relative"
                                            id={`slide-${index}`}
                                        >
                                            <div className="px-6 py-4 flex-shrink-0 bg-brand-surface/50">
                                                <h4 className="text-xl font-bold text-brand-primary">
                                                    SLIDE {index + 1}: {slide.title}
                                                </h4>
                                            </div>
                                            
                                            {slideWithVisual ? (
                                                <div className="flex-grow flex flex-col min-h-0">
                                                    <div className="basis-[45%] p-6 md:p-8 flex flex-col justify-center text-left overflow-y-auto">
                                                        <p className="text-xl lg:text-2xl text-brand-text-muted whitespace-pre-wrap break-words">
                                                            {slide.content.replace(/<!--.*?-->/g, '').trim()}
                                                        </p>
                                                    </div>
                                                    <div className="basis-[55%] p-4 flex items-center justify-center min-h-0">
                                                        <img 
                                                            src={`data:image/jpeg;base64,${generatedImages[slide.visualPrompt]}`} 
                                                            alt={slide.title} 
                                                            className="w-auto h-auto max-w-full max-h-full object-contain rounded-md shadow-md"
                                                        />
                                                    </div>
                                                </div>
                                            ) : (
                                                <div className="flex-grow p-6 flex flex-col items-center justify-center text-center">
                                                     <p className="text-2xl lg:text-3xl text-brand-text-muted whitespace-pre-wrap break-words">
                                                        {slide.content.replace(/<!--.*?-->/g, '').trim()}
                                                    </p>
                                                </div>
                                            )}

                                             <div className="absolute bottom-2 right-4 text-xs text-brand-text-muted opacity-60 pointer-events-none">
                                                {projectName}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                    
                    {/* --- Advanced Generations Section --- */}
                    <div className="bg-brand-surface rounded-lg border border-brand-border p-4 my-4">
                        <div className="text-center p-4">
                            <div className="flex justify-center items-center gap-2 mb-2">
                                <FileCodeIcon className="w-7 h-7 text-brand-secondary" />
                                <GlobeIcon className="w-7 h-7 text-brand-secondary" />
                                <TargetIcon className="w-7 h-7 text-brand-secondary" />
                            </div>
                            <h2 className="text-xl font-bold text-brand-primary mb-2">Unlock Advanced Developer Assets</h2>
                            <p className="text-brand-text-muted mb-4 max-w-2xl mx-auto">
                                Automatically define your MVP, generate Test-Driven Design (TDD) specs for every feature, and create a shareable landing page.
                            </p>
                            {sessionComplete ? (
                                <div className="bg-green-900/50 border border-green-500/50 rounded-lg p-3 text-center">
                                    <p className="font-bold text-green-400 flex items-center justify-center gap-2">
                                        <CheckIcon className="w-5 h-5"/> Advanced Assets Generated!
                                    </p>
                                </div>
                            ) : (
                                <button 
                                    onClick={handleGenerateAdvancedAssets}
                                    disabled={isGeneratingAdvanced}
                                    className="bg-brand-secondary hover:bg-purple-700 text-white font-bold py-3 px-6 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-wait"
                                >
                                    {isGeneratingAdvanced ? 'Generating...' : 'Generate Advanced Assets'}
                                </button>
                            )}
                        </div>
                        {mvpDefinition && (
                            <div className="bg-brand-surface rounded-lg border border-brand-border overflow-hidden mt-4">
                                <button
                                    onClick={() => setOpenSection(openSection === 'mvp' ? null : 'mvp')}
                                    className="w-full flex justify-between items-center p-4 text-left hover:bg-brand-border/20 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
                                >
                                    <h3 className="text-xl font-bold text-brand-secondary">MVP Definition</h3>
                                    <div className="flex items-center gap-4">
                                       <button
                                            onClick={(e) => { e.stopPropagation(); handleDownloadMvp(); }}
                                            disabled={isDownloading}
                                            className="flex items-center justify-center gap-2 font-bold py-2 px-4 rounded-lg transition-colors bg-brand-primary hover:bg-teal-500 disabled:opacity-50"
                                        >
                                            <DownloadIcon className="w-5 h-5"/> PDF
                                        </button>
                                        <ChevronDownIcon className={`w-6 h-6 text-brand-text-muted transition-transform duration-300 ${openSection === 'mvp' ? 'rotate-180' : ''}`} />
                                    </div>
                                </button>
                                {openSection === 'mvp' && (
                                    <div className="p-4 sm:p-8 border-t border-brand-border">
                                        <MVPViewer mvp={mvpDefinition} />
                                    </div>
                                )}
                            </div>
                        )}
                        {tddContent && (
                             <div className="bg-brand-surface rounded-lg border border-brand-border overflow-hidden mt-4">
                                <button
                                    onClick={() => setOpenSection(openSection === 'tdd' ? null : 'tdd')}
                                    className="w-full flex justify-between items-center p-4 text-left hover:bg-brand-border/20 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
                                >
                                    <h3 className="text-xl font-bold text-brand-secondary">TDD Documents</h3>
                                    <div className="flex items-center gap-4">
                                       <button
                                            onClick={(e) => { e.stopPropagation(); handleDownloadTDD(); }}
                                            disabled={isDownloading}
                                            className="flex items-center justify-center gap-2 font-bold py-2 px-4 rounded-lg transition-colors bg-brand-primary hover:bg-teal-500 disabled:opacity-50"
                                        >
                                            <DownloadIcon className="w-5 h-5"/> PDF
                                        </button>
                                        <ChevronDownIcon className={`w-6 h-6 text-brand-text-muted transition-transform duration-300 ${openSection === 'tdd' ? 'rotate-180' : ''}`} />
                                    </div>
                                </button>
                                {openSection === 'tdd' && (
                                    <div className="p-4 sm:p-8 border-t border-brand-border">
                                        <TDDViewer features={tddContent} />
                                    </div>
                                )}
                            </div>
                        )}
                        {landingPageHtml && (
                             <div className="bg-brand-surface rounded-lg border border-brand-border overflow-hidden mt-4">
                                 <div className="w-full flex justify-between items-center p-4 text-left">
                                     <h3 className="text-xl font-bold text-brand-secondary">Landing Page</h3>
                                     <div className="flex items-center gap-4">
                                        <button
                                             onClick={handleDownloadLandingPage}
                                             disabled={isDownloading}
                                             className="flex items-center justify-center gap-2 font-bold py-2 px-4 rounded-lg transition-colors bg-brand-primary hover:bg-teal-500 disabled:opacity-50"
                                         >
                                             <DownloadIcon className="w-5 h-5"/> HTML
                                         </button>
                                         <ShareButton 
                                            projectName={projectName}
                                            projectType={projectType!}
                                            gddContent={gddContent}
                                            pitchDeckContent={pitchDeckContent}
                                            generatedImages={generatedImages}
                                            mvpDefinition={mvpDefinition}
                                            tddContent={tddContent}
                                         />
                                     </div>
                                 </div>
                                 <div className="border-t border-brand-border bg-brand-surface/30 p-2">
                                     <iframe srcDoc={landingPageHtml} title={`${projectName} Landing Page Preview`} className="w-full h-[600px] rounded-md border border-brand-border" sandbox="allow-scripts allow-same-origin"/>
                                 </div>
                             </div>
                        )}
                    </div>
                </div>
            </main>
        </div>
    );
};

export default App;