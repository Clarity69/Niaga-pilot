import { useNavigate } from 'react-router';
import { Term } from '../../components/ui/Term';
import { SUGGESTED_INSTRUCTIONS } from '../../lib/agentSuggestions';

/**
 * Saran instruksi yang langsung membuka Agent Workspace dengan instruksi terisi.
 * Tampil di baris bawah brief Dashboard.
 */
export function AskAgentCard() {
  const navigate = useNavigate();
  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:gap-5">
      <div className="shrink-0 lg:w-56">
        <h3 className="text-sm font-semibold text-ink-900">Tanya hal lain</h3>
        <p className="mt-0.5 text-xs text-ink-500">
          <Term>Agent</Term> menganalisis data dan menyiapkan tindakan; Anda yang memutuskan.
        </p>
      </div>
      <ul className="flex flex-wrap gap-2">
        {SUGGESTED_INSTRUCTIONS.map((s) => (
          <li key={s}>
            <button
              type="button"
              onClick={() => navigate(`/agent?instruksi=${encodeURIComponent(s)}`)}
              className="inline-flex min-h-9 items-center rounded-full bg-well px-3 text-left text-sm text-ink-700 transition-colors duration-[120ms] hover:bg-primary-100 hover:text-primary-900"
            >
              {s}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
