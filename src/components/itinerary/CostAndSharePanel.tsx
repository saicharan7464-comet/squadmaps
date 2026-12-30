import React, { useState } from 'react';
import { CostEstimate, SavedItinerary, TripPreferences } from '../../types/itinerary';
import { getItineraryShareUrl } from '../../services/itinerary/itineraryDataService';
import { Check, Copy, Download, Printer, Save, Share2, Trash2, CopyPlus, FolderOpen } from 'lucide-react';

interface CostAndSharePanelProps {
  preferences: TripPreferences;
  costEstimate: CostEstimate | null;
  onUpdatePreference: <K extends keyof TripPreferences>(key: K, value: TripPreferences[K]) => void;
  onSave: () => Promise<void>;
  onExportText: () => void;
  onExportJson: () => void;
  onShareToSquad?: () => void;
  hasActiveSquad: boolean;
  activeShareCode: string | null;
  storageNotice: string | null;
  isSaving: boolean;
  savedList: SavedItinerary[];
  onLoadSaved: (item: SavedItinerary) => void;
  onDuplicateSaved: (item: SavedItinerary) => void;
  onDeleteSaved: (id: string) => void;
}

export const CostAndSharePanel: React.FC<CostAndSharePanelProps> = ({
  preferences,
  costEstimate,
  onUpdatePreference,
  onSave,
  onExportText,
  onExportJson,
  onShareToSquad,
  hasActiveSquad,
  activeShareCode,
  storageNotice,
  isSaving,
  savedList,
  onLoadSaved,
  onDuplicateSaved,
  onDeleteSaved
}) => {
  const [copiedLink, setCopiedLink] = useState(false);

  const handleCopyShareLink = () => {
    if (!activeShareCode) return;
    navigator.clipboard.writeText(getItineraryShareUrl(activeShareCode));
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const numInputStyle: React.CSSProperties = {
    width: '100%',
    height: '34px',
    padding: '0 8px',
    fontSize: '12px'
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* Cost Estimator */}
      <div className="surface-card" style={{ padding: '16px', backgroundColor: 'var(--bg-primary)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
          <h3 style={{ fontSize: '14px', fontWeight: 500, color: 'var(--text-primary)', margin: 0 }}>
            Cost estimator
          </h3>
          {costEstimate && (
            <span className="font-mono" style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
              {costEstimate.distanceKm} km · {costEstimate.days}d / {costEstimate.nights}n
            </span>
          )}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '10px', marginBottom: '14px' }}>
          <div>
            <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Mileage (km/L)</label>
            <input
              type="number"
              min={1}
              className="input-base font-mono"
              style={numInputStyle}
              value={preferences.vehicleMileageKmPerL}
              onChange={(e) => onUpdatePreference('vehicleMileageKmPerL', Number(e.target.value) || 1)}
            />
          </div>
          <div>
            <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Fuel price / L</label>
            <input
              type="number"
              min={0}
              className="input-base font-mono"
              style={numInputStyle}
              value={preferences.fuelPricePerL}
              onChange={(e) => onUpdatePreference('fuelPricePerL', Number(e.target.value) || 0)}
            />
          </div>
          <div>
            <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Tolls</label>
            <input
              type="number"
              min={0}
              className="input-base font-mono"
              style={numInputStyle}
              value={preferences.estimatedTolls}
              onChange={(e) => onUpdatePreference('estimatedTolls', Number(e.target.value) || 0)}
            />
          </div>
          <div>
            <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Food / person / day</label>
            <input
              type="number"
              min={0}
              className="input-base font-mono"
              style={numInputStyle}
              value={preferences.dailyFoodPerPerson}
              onChange={(e) => onUpdatePreference('dailyFoodPerPerson', Number(e.target.value) || 0)}
            />
          </div>
          <div>
            <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Stay / room / night</label>
            <input
              type="number"
              min={0}
              className="input-base font-mono"
              style={numInputStyle}
              value={preferences.nightlyStayPerRoom}
              onChange={(e) => onUpdatePreference('nightlyStayPerRoom', Number(e.target.value) || 0)}
            />
          </div>
          <div>
            <label style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>Other expenses</label>
            <input
              type="number"
              min={0}
              className="input-base font-mono"
              style={numInputStyle}
              value={preferences.otherExpenses}
              onChange={(e) => onUpdatePreference('otherExpenses', Number(e.target.value) || 0)}
            />
          </div>
        </div>

        {costEstimate && (
          <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '12px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {[
              { label: `Fuel (${costEstimate.fuelLitres} L)`, val: costEstimate.fuelCost },
              { label: 'Tolls', val: costEstimate.tollsCost },
              { label: `Food (${preferences.travellers} x ${costEstimate.days}d)`, val: costEstimate.foodCost },
              { label: `Accommodation (${costEstimate.nights}n)`, val: costEstimate.accommodationCost },
              { label: 'Entry fees (OSM listed)', val: costEstimate.entryFeesCost },
              { label: 'Other', val: costEstimate.otherCost }
            ].map((row) => (
              <div key={row.label} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px' }}>
                <span style={{ color: 'var(--text-secondary)' }}>{row.label}</span>
                <span className="font-mono" style={{ color: 'var(--text-primary)' }}>{row.val.toLocaleString()}</span>
              </div>
            ))}

            <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: '8px', marginTop: '4px', borderTop: '1px solid var(--border-subtle)', fontSize: '14px', fontWeight: 500 }}>
              <span>Total</span>
              <span className="font-mono" style={{ color: 'var(--accent-cyan)' }}>{costEstimate.totalCost.toLocaleString()}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: 'var(--text-muted)' }}>
              <span>Per person ({preferences.travellers})</span>
              <span className="font-mono">{costEstimate.perPersonCost.toLocaleString()}</span>
            </div>

            {costEstimate.notes.length > 0 && (
              <div style={{ marginTop: '6px', fontSize: '11px', color: 'var(--text-muted)' }}>
                {costEstimate.notes.join(' · ')}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Save, Share & Export */}
      <div className="surface-card" style={{ padding: '16px', backgroundColor: 'var(--bg-primary)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <h3 style={{ fontSize: '14px', fontWeight: 500, color: 'var(--text-primary)', margin: 0 }}>
          Save & share
        </h3>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '8px' }}>
          <button type="button" className="btn-primary" onClick={onSave} disabled={isSaving} style={{ height: '36px', fontSize: '12px' }}>
            <Save size={14} strokeWidth={1.5} />
            <span>{isSaving ? 'Saving' : 'Save trip'}</span>
          </button>

          <button
            type="button"
            className="btn-secondary"
            onClick={handleCopyShareLink}
            disabled={!activeShareCode}
            style={{ height: '36px', fontSize: '12px' }}
          >
            {copiedLink ? <Check size={14} strokeWidth={1.5} color="var(--status-live)" /> : <Copy size={14} strokeWidth={1.5} />}
            <span>{copiedLink ? 'Copied' : 'Copy link'}</span>
          </button>

          <button type="button" className="btn-secondary" onClick={onExportText} style={{ height: '34px', fontSize: '12px' }}>
            <Download size={13} strokeWidth={1.5} /> Export .txt
          </button>
          <button type="button" className="btn-secondary" onClick={onExportJson} style={{ height: '34px', fontSize: '12px' }}>
            <Download size={13} strokeWidth={1.5} /> Export .json
          </button>
          <button type="button" className="btn-secondary" onClick={() => window.print()} style={{ height: '34px', fontSize: '12px' }}>
            <Printer size={13} strokeWidth={1.5} /> Print
          </button>
          {hasActiveSquad && onShareToSquad && (
            <button type="button" className="btn-cyan" onClick={onShareToSquad} style={{ height: '34px', fontSize: '12px' }}>
              <Share2 size={13} strokeWidth={1.5} /> Share to squad
            </button>
          )}
        </div>

        {activeShareCode && (
          <div className="font-mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
            Share code: <span style={{ color: 'var(--accent-cyan)' }}>{activeShareCode}</span>
          </div>
        )}
        {storageNotice && (
          <div style={{ fontSize: '11px', color: 'var(--status-warning)' }}>
            {storageNotice}
          </div>
        )}
      </div>

      {/* Saved Trips */}
      {savedList.length > 0 && (
        <div className="surface-card" style={{ padding: '16px', backgroundColor: 'var(--bg-primary)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ fontSize: '14px', fontWeight: 500, color: 'var(--text-primary)', margin: 0 }}>
              Saved trips
            </h3>
            <span className="font-mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{savedList.length}</span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {savedList.map((item) => (
              <div
                key={item.id}
                style={{
                  padding: '8px 10px',
                  borderRadius: 'var(--radius-sm)',
                  backgroundColor: 'var(--bg-surface)',
                  border: '1px solid var(--border-subtle)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '8px'
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '13px', fontWeight: 500, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {item.title}
                  </div>
                  <div className="font-mono" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                    {item.shareCode} · {item.stops.length} stops · {item.sourceStorage === 'supabase' ? 'Cloud' : 'Local'}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '4px', flexShrink: 0 }}>
                  <button type="button" className="btn-ghost" onClick={() => onLoadSaved(item)} style={{ padding: '4px', width: '28px', height: '28px' }} title="Open">
                    <FolderOpen size={13} strokeWidth={1.5} />
                  </button>
                  <button type="button" className="btn-ghost" onClick={() => onDuplicateSaved(item)} style={{ padding: '4px', width: '28px', height: '28px' }} title="Duplicate">
                    <CopyPlus size={13} strokeWidth={1.5} />
                  </button>
                  <button type="button" className="btn-ghost" onClick={() => onDeleteSaved(item.id)} style={{ padding: '4px', width: '28px', height: '28px', color: 'var(--status-alert)' }} title="Delete">
                    <Trash2 size={13} strokeWidth={1.5} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
