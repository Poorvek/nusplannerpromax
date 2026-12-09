import type { ExchangeCredit } from '@plannerpromax/domain';
import { Input } from '@/components/ui/field';
import { ChipGroup, ChoiceField } from '@/components/ui/pickers';
import { CREDIT_SYSTEMS, systemById, typicalCredit } from './credit-systems';

/** Per semester: which credit system the host uses and how many host credits make how many NUS units. */
export function CreditConversion({ semLabel, credit, onChange }: { semLabel: string; credit: ExchangeCredit; onChange: (next: ExchangeCredit, reason: string) => void }) {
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
      </div>
    </div>
  );
}
