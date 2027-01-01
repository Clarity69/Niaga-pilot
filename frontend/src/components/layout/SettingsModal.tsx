import { useId, type ReactNode } from 'react';
import { useAuth } from '../../auth/useAuth';
import { BusinessSettings } from './BusinessSettings';
import { Monitor, Moon, PanelLeftClose, PanelLeftOpen, Sun, type IconType } from '../icons';
import { Modal } from '../ui/Modal';
import { followSystemMode, setMode, type ModeChoice } from '../../theme/mode';
import { useModeChoice } from '../../theme/useMode';
import { setSidebarCollapsed, useSidebarCollapsed } from './sidebar';

interface Option<T extends string> {
  value: T;
  label: string;
  icon: IconType;
}

/** Grup pilihan bersegmen (radio asli, jadi bisa dipakai dengan panah keyboard). */
function Segmented<T extends string>({
  legend,
  hint,
  value,
  options,
  onChange,
}: {
  legend: string;
  hint?: ReactNode;
  value: T;
  options: Option<T>[];
  onChange: (v: T) => void;
}) {
  const name = useId();
  return (
    <fieldset>
      <legend className="text-sm font-semibold text-ink-900">{legend}</legend>
      {hint && <p className="mt-0.5 text-sm text-ink-500">{hint}</p>}
      <div className="mt-2 grid auto-cols-fr grid-flow-col gap-1 rounded-xl bg-canvas p-1">
        {options.map((o) => {
          const Icon = o.icon;
          const checked = o.value === value;
          return (
            <label
              key={o.value}
              className={`flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors duration-[120ms] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-focus ${
                checked
                  ? 'bg-surface text-ink-900 shadow-sm'
                  : 'text-ink-500 hover:bg-well hover:text-ink-900'
              }`}
            >
              <input
                type="radio"
                name={name}
                value={o.value}
                checked={checked}
                onChange={() => onChange(o.value)}
                className="sr-only"
              />
              <Icon size={18} aria-hidden />
              {o.label}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

const MODE_OPTIONS: Option<ModeChoice>[] = [
  { value: 'light', label: 'Terang', icon: Sun },
  { value: 'dark', label: 'Gelap', icon: Moon },
  { value: 'system', label: 'Otomatis', icon: Monitor },
];

const SIDEBAR_OPTIONS: Option<'wide' | 'rail'>[] = [
  { value: 'wide', label: 'Lebar', icon: PanelLeftOpen },
  { value: 'rail', label: 'Ciut', icon: PanelLeftClose },
];

/** Pengaturan tampilan yang disimpan di perangkat ini. */
export function SettingsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const mode = useModeChoice();
  const collapsed = useSidebarCollapsed();
  const { isOwner } = useAuth();
  return (
    <Modal open={open} onClose={onClose} title="Pengaturan">
      <div className="flex flex-col gap-6">
        {open && isOwner && <BusinessSettings />}
        <Segmented
          legend="Tampilan"
          hint="Otomatis mengikuti pengaturan terang/gelap perangkat."
          value={mode}
          options={MODE_OPTIONS}
          onChange={(v) => (v === 'system' ? followSystemMode() : setMode(v))}
        />
        <Segmented
          legend="Sidebar"
          hint="Berlaku di layar lebar. Saat diciutkan, hanya ikon menu yang tampil."
          value={collapsed ? 'rail' : 'wide'}
          options={SIDEBAR_OPTIONS}
          onChange={(v) => setSidebarCollapsed(v === 'rail')}
        />
        <p className="text-sm text-ink-500">
          Pilihan tampilan dan sidebar disimpan di perangkat ini saja.
        </p>
      </div>
    </Modal>
  );
}
