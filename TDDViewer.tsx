import React, { useState } from 'react';
import { TDDFeature } from '../types';
import { ChevronDownIcon } from './icons';

// Simple helper to parse the semi-markdown content from the AI
const FormattedContent: React.FC<{ content: string }> = ({ content }) => {
    const lines = content.split('\n');
    const elements: React.ReactNode[] = [];
    let inCodeBlock = false;
    let codeBlockContent = '';

    lines.forEach((line, i) => {
        const trimmedLine = line.trim();

        if (trimmedLine.startsWith('```')) {
            inCodeBlock = !inCodeBlock;
            if (!inCodeBlock) {
                elements.push(
                    <pre key={`code-${i}`} className="bg-brand-bg p-3 rounded-md overflow-x-auto my-2 text-sm font-mono text-cyan-300 border border-brand-border">
                        <code>{codeBlockContent.trim()}</code>
                    </pre>
                );
                codeBlockContent = '';
            }
            return;
        }

        if (inCodeBlock) {
            codeBlockContent += line + '\n';
            return;
        }

        if (trimmedLine.startsWith('### ')) {
            elements.push(<h4 key={i} className="text-lg font-semibold text-brand-secondary mt-4 mb-2">{trimmedLine.substring(4)}</h4>);
        } else if (trimmedLine.startsWith('**') && trimmedLine.endsWith('**')) {
            elements.push(<p key={i} className="font-bold text-brand-text mt-3">{trimmedLine.replace(/\*\*/g, '')}</p>);
        } else if (trimmedLine.startsWith('- ')) {
            const listItem = trimmedLine.substring(2);
            const gherkinMatch = listItem.match(/^(GIVEN|WHEN|THEN|AND|BUT)\s/i);
            if (gherkinMatch) {
                const keyword = gherkinMatch[1];
                const rest = listItem.substring(keyword.length + 1);
                elements.push(
                    <p key={i} className="ml-4 text-brand-text-muted">
                        <span className="font-semibold text-brand-primary">{keyword}</span> {rest}
                    </p>
                );
            } else {
                 elements.push(<p key={i} className="text-brand-text-muted ml-4">{`• ${listItem}`}</p>);
            }
        } else {
            if (trimmedLine !== '') {
                elements.push(<p key={i} className="text-brand-text-muted">{trimmedLine}</p>);
            }
        }
    });

    if (inCodeBlock && codeBlockContent) {
        elements.push(
            <pre key="code-final" className="bg-brand-bg p-3 rounded-md overflow-x-auto my-2 text-sm font-mono text-cyan-300 border border-brand-border">
                <code>{codeBlockContent.trim()}</code>
            </pre>
        );
    }

    return <div className="space-y-2">{elements}</div>;
};

export const TDDViewer: React.FC<{ features: TDDFeature[] }> = ({ features }) => {
    const [openIndex, setOpenIndex] = useState<number | null>(0);

    const toggleAccordion = (index: number) => {
        setOpenIndex(openIndex === index ? null : index);
    };

    return (
        <div className="w-full space-y-2">
            <h3 className="text-xl font-bold text-brand-text mb-3">Test-Driven Design Document (MVP)</h3>
            {features.map((item, index) => (
                <div key={index} className="rounded-lg bg-brand-surface border border-brand-border overflow-hidden">
                    <button
                        onClick={() => toggleAccordion(index)}
                        className="w-full flex justify-between items-center p-4 text-left font-semibold text-brand-text hover:bg-brand-border/50 focus:outline-none focus:ring-2 focus:ring-brand-primary"
                        aria-expanded={openIndex === index}
                        aria-controls={`tdd-content-${index}`}
                    >
                        <span>{item.feature}</span>
                        <ChevronDownIcon className={`w-5 h-5 transition-transform duration-300 text-brand-text-muted ${openIndex === index ? 'rotate-180' : ''}`} />
                    </button>
                    {openIndex === index && (
                        <div
                            id={`tdd-content-${index}`}
                            className="p-4 md:p-6 border-t border-brand-border bg-brand-surface/30"
                        >
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <div>
                                    <h4 className="text-lg font-bold text-brand-primary mb-3 pb-2 border-b border-brand-border">User Stories &amp; Criteria</h4>
                                    <FormattedContent content={item.userStories} />
                                </div>
                                <div>
                                    <h4 className="text-lg font-bold text-brand-primary mb-3 pb-2 border-b border-brand-border">Technical Specifications</h4>
                                    <FormattedContent content={item.technicalSpecs} />
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            ))}
        </div>
    );
};
