
import React from 'react';
import { ProjectType } from '../types';

interface ProjectTypeSelectionScreenProps {
    onSelect: (type: ProjectType) => void;
}

export const ProjectTypeSelectionScreen: React.FC<ProjectTypeSelectionScreenProps> = ({ onSelect }) => (
    <div className="flex flex-col items-center justify-center min-h-screen w-full bg-brand-bg text-center p-4">
        <div className="max-w-xl w-full p-8 bg-brand-surface/50 rounded-xl border border-brand-border/50 shadow-2xl backdrop-blur-sm">
            <h2 className="text-3xl font-bold text-brand-primary mb-4">Select Your Project Type</h2>
            <p className="text-brand-text-muted mb-8">This will tailor the entire process to your specific needs.</p>
            <div className="flex flex-col md:flex-row gap-4 justify-center">
                <button 
                    onClick={() => onSelect(ProjectType.GAME)}
                    className="flex-1 bg-brand-secondary hover:bg-purple-700 text-white font-bold py-6 px-8 rounded-lg text-xl transition-all duration-300 ease-in-out transform hover:scale-105 shadow-lg"
                >
                    Game Project
                </button>
                <button 
                    onClick={() => onSelect(ProjectType.APP)}
                    className="flex-1 bg-brand-primary hover:bg-teal-500 text-white font-bold py-6 px-8 rounded-lg text-xl transition-all duration-300 ease-in-out transform hover:scale-105 shadow-lg"
                >
                    Software App
                </button>
            </div>
        </div>
    </div>
);
