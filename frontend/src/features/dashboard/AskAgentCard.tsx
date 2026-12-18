import { Bot, Sparkles } from 'lucide-react';
import { useNavigate } from 'react-router';
import { Card } from '../../components/ui/Card';
import { Term } from '../../components/ui/Term';
import { SUGGESTED_INSTRUCTIONS } from '../../lib/agentSuggestions';

/** Kartu "Tanya Agent" berisi saran instruksi yang langsung membuka Agent Workspace. */
export function AskAgentCard() {
  const navigate = useNavigate();
  return (
    <Card className="flex flex-col gap-4 bg-gradient-to-br from-primary-50 to-surface p-5">
      <div className="flex items-center gap-2">
        <span className="rounded-xl bg-primary-600 p-2 text-white">
          <Bot size={18} aria-hidden />
        </span>
        <div>
          <h2 className="font-semibold text-ink-900">
            Tanya <Term>Agent</Term>
          </h2>
          <p className="text-xs text-ink-500">
            <Term>Agent</Term> menganalisis data dan menyiapkan tindakan — Anda yang memutuskan.
          </p>
        </div>
      </div>
      <div className="flex flex-col gap-2">
        {SUGGESTED_INSTRUCTIONS.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => navigate(`/agent?instruksi=${encodeURIComponent(s)}`)}
            className="flex min-h-11 items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2 text-left text-sm text-ink-900 hover:border-primary-600 hover:bg-primary-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-600"
          >
            <Sparkles size={16} className="shrink-0 text-accent-500" aria-hidden />
            {s}
          </button>
        ))}
      </div>
    </Card>
  );
}
