import type { ExchangeCredit } from '@plannerpromax/domain';
import { Input } from '@/components/ui/field';
import { ChipGroup, ChoiceField } from '@/components/ui/pickers';
import { ExternalLink } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CREDIT_SYSTEMS, systemById, typicalCredit } from './credit-systems';
import { SEP_FAQ, SEP_SYSTEM, sepCredit, type SepUniversity } from './sep';

/**
 * Per semester: how many host credits make how many NUS units.
 * A partner from the NUS SEP calculator brings its own rate; the student can still set a different one.
 */
export function CreditConversion({
  semLabel,
  credit,
  sep,
  onChange,
}: {
  semLabel: string;
  credit: ExchangeCredit;
  sep?: SepUniversity | null;
  onChange: (next: ExchangeCredit, reason: string) => void;
}) {
  if (sep && credit.system === SEP_SYSTEM) {
    return (
      <div className="flex flex-col gap-1.5 rounded-xl bg-canvas p-3 text-[13px]">
        <p className="m-0 font-medium">
          {sep.workload} {sep.unit} = 20 NUS units
        </p>
        <p className="m-0 text-xs text-muted">{sep.name}'s usual semester load, from the NUS SEP Credit Transfer Calculator.</p>
        <p className="m-0 text-xs text-muted">Each course rounds up to a whole unit.</p>
        <p className="m-0 text-xs text-muted">Your faculty approves the final mapping.</p>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={() => onChange({ ...credit, system: 'Other' }, `Set credit conversion for ${semLabel}`)}>
            Use a different rate
          </Button>
          <a href={SEP_FAQ} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-accent">
            Calculator FAQ <ExternalLink className="size-3" aria-hidden />
          </a>
        </div>
      </div>
    );
  }
  const system = systemById(credit.system);
  const typical = typicalCredit(system.id);
  const hasTypical = typical.hostCredits > 0 && typical.nusUnits > 0;
  const isTypical = hasTypical && credit.hostCredits === typical.hostCredits && credit.nusUnits === typical.nusUnits;
  const commit = (key: 'hostCredits' | 'nusUnits', raw: string) => {
    const v = raw === '' ? 0 : Math.max(0, Math.min(1000, Number(raw)));
    if (v !== credit[key]) onChange({ ...credit, [key]: v }, `Set credit conversion for ${semLabel}`);
  };
  const number = 'w-20 text-center';

  return (
    <div className="flex flex-col gap-3 rounded-xl bg-canvas p-3">
      <ChoiceField label="Host credit system">
        <ChipGroup
          label={`Host credit system for ${semLabel}`}
          size="sm"
          options={CREDIT_SYSTEMS.map((s) => ({ value: s.id, label: s.label }))}
          value={system.id}
          onChange={(id) => onChange(typicalCredit(id), `Set credit system for ${semLabel}`)}
        />
      </ChoiceField>
      {/* key: refill the inputs when the system or a saved rate changes */}
      <div key={`${credit.system}-${credit.hostCredits}-${credit.nusUnits}`} className="flex flex-wrap items-center gap-2 text-[13px]">
        <Input
          type="number"
          min={0}
          step={0.5}
          inputMode="decimal"
          aria-label={`Host credits in the rate for ${semLabel}`}
          className={number}
          defaultValue={credit.hostCredits || ''}
          placeholder="?"
          onBlur={(e) => commit('hostCredits', e.target.value)}
        />
        <span>{system.id === 'Other' ? 'host credits' : `${system.label} credits`} =</span>
        <Input
          type="number"
          min={0}
          step={0.5}
          inputMode="decimal"
          aria-label={`NUS units in the rate for ${semLabel}`}
          className={number}
          defaultValue={credit.nusUnits || ''}
          placeholder="?"
          onBlur={(e) => commit('nusUnits', e.target.value)}
        />
        <span>NUS units</span>
      </div>
      <div className="text-xs text-muted">
        {isTypical ? (
          <p className="m-0">Typical rate.</p>
        ) : hasTypical ? (
          <p className="m-0">
            Typical is {typical.hostCredits} = {typical.nusUnits}u.
          </p>
        ) : (
          <p className="m-0">No typical rate for this system.</p>
        )}
        <p className="m-0">Use the rate your faculty or the host gives you.</p>
        {sep && (
          <button type="button" onClick={() => onChange(sepCredit(sep), `Set credit conversion for ${semLabel}`)} className="mt-1 min-h-9 font-medium text-accent">
            Use the NUS calculator rate ({sep.workload} {sep.unit} = 20u)
          </button>
        )}
      </div>
    </div>
  );
}
