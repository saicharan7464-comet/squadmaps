import React, { useState } from 'react';
import { DayPlan, ItineraryStop } from '../../types/itinerary';
import {
  ArrowDown,
  ArrowUp,
  BedDouble,
  Clock,
  Coffee,
  Flag,
  Fuel,
  MapPin,
  Navigation,
  Sun,
  Sunset,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Utensils
} from 'lucide-react';

interface TimelineViewProps {
  dayPlans: DayPlan[];
  stops: ItineraryStop[];
  currentUserId: string;
  onMoveStop: (stopId: string, direction: 'up' | 'down') => void;
  onRemoveStop: (stopId: string) => void;
  onUpdateDuration: (stopId: string, mins: number) => void;
  onVoteStop: (stopId: string, vote: boolean) => void;
  onFocusStop: (stop: ItineraryStop) => void;
  onMoveStopDay: (stopId: string, day: number) => void;
  totalDays: number;
}

const ENTRY_ICON = (type: string) => {
  switch (type) {
    case 'depart':
    case 'arrive':
      return Flag;
    case 'drive':
      return Navigation;
    case 'food':
      return Utensils;
    case 'fuel':
      return Fuel;
    case 'break':
      return Coffee;
    case 'stay':
      return BedDouble;
    default:
      return MapPin;
  }
};

export const TimelineView: React.FC<TimelineViewProps> = ({
  dayPlans,
  stops,
  currentUserId,
  onMoveStop,
  onRemoveStop,
  onUpdateDuration,
  onVoteStop,
  onFocusStop,
  onMoveStopDay,
  totalDays
}) => {
  const [activeDay, setActiveDay] = useState<number>(1);
  const stopById = new Map(stops.map((s) => [s.id, s]));
  const selectedDayPlan = dayPlans.find((d) => d.dayNumber === activeDay) || dayPlans[0];

  if (!dayPlans || dayPlans.length === 0) {
    return (
      <div style={{ padding: '32px 16px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>
        Generate a route or add stops to build your schedule.
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      {/* Day tabs */}
      {dayPlans.length > 1 && (
        <div style={{ display: 'flex', gap: '6px', overflowX: 'auto', paddingBottom: '2px' }}>
          {dayPlans.map((d) => (
            <button
              key={d.dayNumber}
              type="button"
              onClick={() => setActiveDay(d.dayNumber)}
              className={selectedDayPlan?.dayNumber === d.dayNumber ? 'btn-cyan' : 'btn-secondary'}
              style={{ height: '32px', padding: '0 12px', fontSize: '12px', whiteSpace: 'nowrap' }}
            >
              Day {d.dayNumber} · {d.dateLabel}
            </button>
          ))}
        </div>
      )}

      {selectedDayPlan && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {/* Day summary bar with real solar times */}
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '8px',
              padding: '10px 12px',
              borderRadius: 'var(--radius-sm)',
              backgroundColor: 'var(--bg-primary)',
              border: '1px solid var(--border-subtle)',
              fontSize: '12px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <span style={{ fontWeight: 500, color: 'var(--text-primary)' }}>
                Day {selectedDayPlan.dayNumber} · {selectedDayPlan.dateLabel}
              </span>
              <span className="font-mono" style={{ color: 'var(--text-secondary)' }}>
                {selectedDayPlan.totalDriveKm} km · {Math.round(selectedDayPlan.totalDriveMins)} min drive
              </span>
            </div>

            {selectedDayPlan.sunrise && selectedDayPlan.sunset && (
              <div className="font-mono" style={{ display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--text-muted)' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <Sun size={12} strokeWidth={1.5} color="var(--status-warning)" /> {selectedDayPlan.sunrise}
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <Sunset size={12} strokeWidth={1.5} color="var(--status-warning)" /> {selectedDayPlan.sunset}
                </span>
              </div>
            )}
          </div>

          {/* Chronological Entries */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {selectedDayPlan.entries.map((entry) => {
              const Icon = ENTRY_ICON(entry.type);
              const stop = entry.stopId ? stopById.get(entry.stopId) : undefined;
              const stopIndex = stop ? stops.findIndex((s) => s.id === stop.id) : -1;
              const upVotes = stop ? Object.values(stop.votes || {}).filter(Boolean).length : 0;
              const downVotes = stop ? Object.values(stop.votes || {}).filter((v) => !v).length : 0;
              const myVote = stop ? stop.votes?.[currentUserId] : undefined;

              return (
                <div
                  key={entry.id}
                  style={{
                    display: 'flex',
                    gap: '12px',
                    padding: entry.type === 'drive' ? '6px 10px' : '10px 12px',
                    borderRadius: 'var(--radius-sm)',
                    backgroundColor: entry.type === 'drive' ? 'transparent' : 'var(--bg-primary)',
                    border: entry.type === 'drive' ? 'none' : '1px solid var(--border-subtle)',
                    alignItems: 'flex-start'
                  }}
                >
                  <div className="font-mono" style={{ width: '70px', flexShrink: 0, fontSize: '11px', color: 'var(--text-secondary)', paddingTop: '2px' }}>
                    {entry.timeLabel}
                  </div>

                  <div style={{ paddingTop: '2px', color: entry.type === 'arrive' ? 'var(--status-live)' : entry.type === 'break' || entry.type === 'stay' ? 'var(--status-warning)' : entry.type === 'drive' ? 'var(--text-muted)' : 'var(--accent-cyan)' }}>
                    <Icon size={14} strokeWidth={1.5} />
                  </div>

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: entry.type === 'drive' ? '12px' : '13px',
                        fontWeight: entry.type === 'drive' ? 400 : 500,
                        color: entry.type === 'drive' ? 'var(--text-muted)' : 'var(--text-primary)',
                        cursor: stop ? 'pointer' : 'default'
                      }}
                      onClick={() => stop && onFocusStop(stop)}
                    >
                      {entry.title}
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
                      {entry.type === 'drive' && entry.distanceKm !== undefined
                        ? `${entry.distanceKm} km · ${entry.durationMins} min`
                        : entry.subtitle}
                      {entry.endTimeLabel ? ` · until ${entry.endTimeLabel}` : ''}
                    </div>

                    {/* Editable controls for user stops */}
                    {stop && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px', marginTop: '8px' }}>
                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '11px', color: 'var(--text-secondary)' }}>
                          <Clock size={11} strokeWidth={1.5} />
                          <select
                            value={stop.visitDurationMins}
                            onChange={(e) => onUpdateDuration(stop.id, Number(e.target.value))}
                            style={{
                              backgroundColor: 'var(--bg-elevated)',
                              color: 'var(--text-primary)',
                              border: '1px solid var(--border-subtle)',
                              borderRadius: '4px',
                              fontSize: '11px',
                              padding: '2px 4px'
                            }}
                          >
                            {[15, 30, 45, 60, 90, 120, 180].map((m) => (
                              <option key={m} value={m}>
                                {m} min
                              </option>
                            ))}
                          </select>
                        </label>

                        {totalDays > 1 && (
                          <select
                            value={stop.dayNumber}
                            onChange={(e) => onMoveStopDay(stop.id, Number(e.target.value))}
                            style={{
                              backgroundColor: 'var(--bg-elevated)',
                              color: 'var(--text-primary)',
                              border: '1px solid var(--border-subtle)',
                              borderRadius: '4px',
                              fontSize: '11px',
                              padding: '2px 4px'
                            }}
                          >
                            {Array.from({ length: totalDays }, (_, i) => i + 1).map((d) => (
                              <option key={d} value={d}>
                                Day {d}
                              </option>
                            ))}
                          </select>
                        )}

                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <button
                            type="button"
                            className="btn-ghost"
                            onClick={() => onVoteStop(stop.id, true)}
                            style={{
                              padding: '2px 6px',
                              fontSize: '11px',
                              gap: '3px',
                              color: myVote === true ? 'var(--status-live)' : 'var(--text-muted)'
                            }}
                            title="Upvote stop"
                          >
                            <ThumbsUp size={11} strokeWidth={1.5} /> {upVotes}
                          </button>
                          <button
                            type="button"
                            className="btn-ghost"
                            onClick={() => onVoteStop(stop.id, false)}
                            style={{
                              padding: '2px 6px',
                              fontSize: '11px',
                              gap: '3px',
                              color: myVote === false ? 'var(--status-alert)' : 'var(--text-muted)'
                            }}
                            title="Downvote stop"
                          >
                            <ThumbsDown size={11} strokeWidth={1.5} /> {downVotes}
                          </button>
                        </div>

                        <div style={{ marginLeft: 'auto', display: 'inline-flex', gap: '4px' }}>
                          <button
                            type="button"
                            className="btn-ghost"
                            disabled={stopIndex <= 0}
                            onClick={() => onMoveStop(stop.id, 'up')}
                            style={{ padding: '3px', width: '24px', height: '24px' }}
                            title="Move up"
                            aria-label="Move up"
                          >
                            <ArrowUp size={12} strokeWidth={1.5} />
                          </button>
                          <button
                            type="button"
                            className="btn-ghost"
                            disabled={stopIndex >= stops.length - 1}
                            onClick={() => onMoveStop(stop.id, 'down')}
                            style={{ padding: '3px', width: '24px', height: '24px' }}
                            title="Move down"
                            aria-label="Move down"
                          >
                            <ArrowDown size={12} strokeWidth={1.5} />
                          </button>
                          <button
                            type="button"
                            className="btn-ghost"
                            onClick={() => onRemoveStop(stop.id)}
                            style={{ padding: '3px', width: '24px', height: '24px', color: 'var(--status-alert)' }}
                            title="Remove stop"
                            aria-label="Remove stop"
                          >
                            <Trash2 size={12} strokeWidth={1.5} />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
