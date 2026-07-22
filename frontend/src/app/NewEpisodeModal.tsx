"use client";

import { useState, FormEvent, FC } from 'react';

interface NewEpisodeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (title: string, script: string) => Promise<void>;
}

export const NewEpisodeModal: FC<NewEpisodeModalProps> = ({ isOpen, onClose, onSubmit }) => {
  const [title, setTitle] = useState('');
  const [script, setScript] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title || !script) return;

    setIsSubmitting(true);
    await onSubmit(title, script);
    setIsSubmitting(false);
    setTitle('');
    setScript('');
  };

  if (!isOpen) return null;

  return (
    <div 
      className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div 
        className="bg-sky-900 border border-sky-700 rounded-xl shadow-2xl w-full max-w-2xl p-6 relative"
        onClick={(e) => e.stopPropagation()}
      >
        <button onClick={onClose} className="absolute top-4 right-4 text-sky-400 hover:text-white text-3xl leading-none">&times;</button>
        <h2 className="text-2xl font-bold text-yellow-400 mb-6">Create New Episode</h2>
        
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="title" className="block text-sm font-medium text-sky-300 mb-1">
              Episode Title
            </label>
            <input
              type="text"
              id="title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., The Uvira-Bukavu Convoy"
              className="w-full bg-sky-950 border border-sky-700 rounded-md px-3 py-2 text-sky-100 focus:ring-yellow-400 focus:border-yellow-400"
              required
            />
          </div>

          <div>
            <label htmlFor="script" className="block text-sm font-medium text-sky-300 mb-1">
              Raw French Script
            </label>
            <textarea
              id="script"
              value={script}
              onChange={(e) => setScript(e.target.value)}
              rows={10}
              placeholder="Paste the full historical testimony or script here..."
              className="w-full bg-sky-950 border border-sky-700 rounded-md px-3 py-2 text-sky-100 focus:ring-yellow-400 focus:border-yellow-400"
              required
            />
          </div>

          <div className="flex justify-end pt-4">
            <button
              type="submit"
              disabled={isSubmitting || !title || !script}
              className="px-6 py-2 bg-yellow-400 text-sky-950 font-bold rounded-md hover:bg-yellow-300 transition-colors focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-sky-900 focus:ring-yellow-400 disabled:bg-sky-800 disabled:text-sky-500 disabled:cursor-not-allowed"
            >
              {isSubmitting ? 'Processing...' : 'Generate & Process'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};