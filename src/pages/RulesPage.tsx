import { ArrowLeft, FileText } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';

export function RulesPage() {
  const { settings } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="space-y-5 pb-6">
      <button
        type="button"
        onClick={() => navigate(-1)}
        className="min-h-[40px] px-3.5 rounded-xl bg-[#111318] border border-zinc-800 text-xs font-medium text-zinc-200 inline-flex items-center gap-2"
      >
        <ArrowLeft className="w-4 h-4" />
        Back
      </button>

      <div className="bg-[#111318] border border-zinc-800 rounded-3xl p-6 space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-red-600/15 border border-red-500/30 text-red-400 flex items-center justify-center">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-2xl font-display font-bold text-white">Rules & Terms</h1>
            <p className="text-xs text-zinc-400">Official Elite E-Sports Scarfall Guidelines</p>
          </div>
        </div>

        <div className="text-sm text-zinc-300 leading-relaxed whitespace-pre-wrap pt-2 border-t border-zinc-800">
          {settings.rulesText}
        </div>
      </div>
    </div>
  );
}
