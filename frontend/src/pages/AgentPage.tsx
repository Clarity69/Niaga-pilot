import { Bot, Construction } from 'lucide-react';
import { EmptyState } from '../components/ui/EmptyState';
import { PageHeader } from '../components/ui/PageHeader';
import { Term } from '../components/ui/Term';

// Placeholder — isi halaman dibangun pada fase F7–F8.
export default function AgentPage() {
  return (
    <>
      <PageHeader
        title={<Term>Agent</Term>}
        description={
          <>
            Beri instruksi ke <Term>AI agent</Term>, pantau rencana dan langkahnya secara langsung.
          </>
        }
      />
      <EmptyState
        icon={Construction}
        title="Halaman sedang disiapkan"
        description={
          <>
            <Bot size={14} className="inline" aria-hidden /> Fitur ini dibangun pada fase F7–F8.
          </>
        }
      />
    </>
  );
}
