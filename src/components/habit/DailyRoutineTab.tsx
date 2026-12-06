import React, { useMemo, useState } from 'react';
import {
  Plus,
  CheckCircle2,
  Circle,
  Bell,
  Edit3,
  Trash2,
  CalendarDays,
  Clock,
  Sparkles,
  X
} from 'lucide-react';
import { DailyRoutineItem, HabitCategory, HabitItem } from '../../types';
import {
  DAY_LABELS_SHORT,
  HABIT_CATEGORIES,
  ZonedNowParts,
  createSampleDailyRoutines,
  formatHHMM
} from '../../utils/habitUtils';

interface DailyRoutineTabProps {
  routines: DailyRoutineItem[];
  habits: HabitItem[];
  nowParts: ZonedNowParts;
  clockFormat: '12H' | '24H';
  onSaveRoutine: (routine: DailyRoutineItem) => void;
  onDeleteRoutine: (routineId: string) => void;
  onToggleRoutineCompleteToday: (routine: DailyRoutineItem) => void;
  onBulkAddRoutines: (items: DailyRoutineItem[]) => void;
}

export const DailyRoutineTab: React.FC<DailyRoutineTabProps> = ({
  routines,
  habits,
  nowParts,
  clockFormat,
  onSaveRoutine,
  onDeleteRoutine,
  onToggleRoutineCompleteToday,
  onBulkAddRoutines
}) => {
  const [view, setView] = useState<'TODAY' | 'WEEKLY'>('TODAY');
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<DailyRoutineItem | null>(null);
  const [title, setTitle] = useState('');
  const [time, setTime] = useState('07:00');
  const [endTime, setEndTime] = useState('');
  const [category, setCategory] = useState<HabitCategory>('Health & Fitness');
  const [repeatDays, setRepeatDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [reminderEnabled, setReminderEnabled] = useState(true);
  const [linkedHabitId, setLinkedHabitId] = useState('');
  const [notes, setNotes] = useState('');

  const todayStr = nowParts.dateStr;

  const todayRoutines = useMemo(
    () =>
      routines
        .filter((r) => r.isActive && r.repeatDays.includes(nowParts.dayOfWeek))
        .sort((a, b) => a.time.localeCompare(b.time)),
    [routines, nowParts.dayOfWeek]
  );

  const completedTodayCount = useMemo(
    () => todayRoutines.filter((r) => r.completedDates.includes(todayStr)).length,
    [todayRoutines, todayStr]
  );

  const openCreate = () => {
    setEditing(null);
    setTitle('');
    setTime('07:00');
    setEndTime('');
    setCategory('Health & Fitness');
    setRepeatDays([0, 1, 2, 3, 4, 5, 6]);
    setReminderEnabled(true);
    setLinkedHabitId('');
    setNotes('');
    setShowModal(true);
  };

  const openEdit = (item: DailyRoutineItem) => {
    setEditing(item);
    setTitle(item.title);
    setTime(item.time);
    setEndTime(item.endTime || '');
    setCategory(item.category);
    setRepeatDays(item.repeatDays.length ? item.repeatDays : [0, 1, 2, 3, 4, 5, 6]);
    setReminderEnabled(item.reminderEnabled);
    setLinkedHabitId(item.linkedHabitId || '');
    setNotes(item.notes || '');
    setShowModal(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const nowIso = new Date().toISOString();
    onSaveRoutine({
      id: editing ? editing.id : `RTN_${Date.now()}`,
      title: title.trim(),
      time,
      endTime: endTime || undefined,
      category,
      repeatDays,
      reminderEnabled,
      linkedHabitId: linkedHabitId || undefined,
      notes: notes.trim() || undefined,
      completedDates: editing?.completedDates || [],
      isActive: editing ? editing.isActive : true,
      createdAt: editing?.createdAt || nowIso,
      updatedAt: nowIso
    });
    setShowModal(false);
  };

  const toggleDay = (d: number) => {
    setRepeatDays((prev) => {
      const next = prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d].sort((a, b) => a - b);
      return next.length > 0 ? next : [d];
    });
  };

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-50 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setView('TODAY')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium ${
                view === 'TODAY'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Today&apos;s Timeline ({completedTodayCount}/{todayRoutines.length})
            </button>
            <button
              type="button"
              onClick={() => setView('WEEKLY')}
              className={`px-3 py-1.5 rounded-md text-xs font-medium ${
                view === 'WEEKLY'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Weekly Routines
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {routines.length === 0 && (
            <button
              type="button"
              onClick={() => onBulkAddRoutines(createSampleDailyRoutines())}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Sparkles className="w-3.5 h-3.5 text-sky-600" />
              Load Sample Day Routine
            </button>
          )}
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-sky-600 hover:bg-slate-800 dark:hover:bg-sky-500 text-white text-xs font-semibold"
          >
            <Plus className="w-4 h-4" />
            Add Routine Slot
          </button>
        </div>
      </div>

      {view === 'TODAY' ? (
        todayRoutines.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
            <Clock className="w-6 h-6 text-slate-400 mx-auto mb-2" />
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
              No routine slots scheduled for today.
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-4">
              Build your chronological day plan or load a customizable starter template (6:00 AM – 10:30 PM).
            </p>
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => onBulkAddRoutines(createSampleDailyRoutines())}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                <Sparkles className="w-3.5 h-3.5 text-sky-600" />
                Load Sample Day Routine
              </button>
              <button
                type="button"
                onClick={openCreate}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-sky-600 text-white text-xs font-semibold"
              >
                <Plus className="w-4 h-4" />
                Add Custom Slot
              </button>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
            {todayRoutines.map((item) => {
              const isCompleted = item.completedDates.includes(todayStr);
              const isPast = item.time < nowParts.hhmm;
              const stateLabel = isCompleted ? 'Completed' : isPast ? 'Pending' : 'Upcoming';

              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-4 px-4 py-3.5 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <button
                      type="button"
                      onClick={() => onToggleRoutineCompleteToday(item)}
                      className={`shrink-0 transition-colors ${
                        isCompleted
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-slate-300 dark:text-slate-600 hover:text-sky-600'
                      }`}
                      aria-label={`Mark ${item.title} completed`}
                    >
                      {isCompleted ? (
                        <CheckCircle2 className="w-5 h-5" />
                      ) : (
                        <Circle className="w-5 h-5" />
                      )}
                    </button>

                    <div className="w-24 shrink-0 font-mono text-xs font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
                      {formatHHMM(item.time, clockFormat)}
                    </div>

                    <div className="min-w-0">
                      <div
                        className={`text-sm font-medium ${
                          isCompleted
                            ? 'line-through text-slate-400 dark:text-slate-500'
                            : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {item.title}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2 mt-0.5">
                        <span>{item.category}</span>
                        {item.reminderEnabled && (
                          <>
                            <span>·</span>
                            <span className="inline-flex items-center gap-1">
                              <Bell className="w-3 h-3" /> Reminder on
                            </span>
                          </>
                        )}
                        {item.notes && (
                          <>
                            <span>·</span>
                            <span className="truncate">{item.notes}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`text-xs font-medium ${
                        stateLabel === 'Completed'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : stateLabel === 'Pending'
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {stateLabel}
                    </span>
                    <button
                      type="button"
                      onClick={() => openEdit(item)}
                      className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded"
                      title="Edit"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteRoutine(item.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded"
                      title="Delete"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : (
        /* Weekly Routines Matrix */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-7 gap-3">
          {DAY_LABELS_SHORT.map((dayLabel, dayIdx) => {
            const dayItems = routines
              .filter((r) => r.isActive && r.repeatDays.includes(dayIdx))
              .sort((a, b) => a.time.localeCompare(b.time));
            const isToday = dayIdx === nowParts.dayOfWeek;
            return (
              <div
                key={dayLabel}
                className={`rounded-xl border p-3 bg-white dark:bg-slate-900 ${
                  isToday
                    ? 'border-sky-400 dark:border-sky-600'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="flex items-center justify-between mb-2.5 pb-2 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1">
                    <CalendarDays className="w-3.5 h-3.5 text-slate-400" />
                    {dayLabel}
                  </span>
                  <span className="text-[11px] text-slate-500 tabular-nums">{dayItems.length}</span>
                </div>
                <div className="space-y-2">
                  {dayItems.length === 0 ? (
                    <p className="text-[11px] text-slate-400">No items</p>
                  ) : (
                    dayItems.map((it) => (
                      <div
                        key={it.id}
                        className="p-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800"
                      >
                        <div className="font-mono text-[10px] text-sky-700 dark:text-sky-400 tabular-nums">
                          {formatHHMM(it.time, clockFormat)}
                        </div>
                        <div className="text-xs font-medium text-slate-800 dark:text-slate-200 mt-0.5">
                          {it.title}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Routine Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                {editing ? 'Edit Routine Activity' : 'Add Routine Activity'}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Activity Title *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Morning Walking"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Time *
                  </label>
                  <input
                    type="time"
                    required
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as HabitCategory)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                  >
                    {HABIT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Repeat Days
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {DAY_LABELS_SHORT.map((lbl, idx) => (
                    <button
                      key={lbl}
                      type="button"
                      onClick={() => toggleDay(idx)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border ${
                        repeatDays.includes(idx)
                          ? 'border-slate-900 dark:border-sky-500 bg-slate-900 dark:bg-sky-600 text-white'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              {habits.length > 0 && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Link to Habit (Optional)
                  </label>
                  <select
                    value={linkedHabitId}
                    onChange={(e) => setLinkedHabitId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                  >
                    <option value="">None</option>
                    {habits.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Notes
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional details"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={reminderEnabled}
                  onChange={(e) => setReminderEnabled(e.target.checked)}
                  className="rounded border-slate-300 text-sky-600"
                />
                Trigger smart popup & desktop reminder at scheduled time
              </label>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-sky-600 text-white text-xs font-semibold"
                >
                  {editing ? 'Save Changes' : 'Add Routine'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
