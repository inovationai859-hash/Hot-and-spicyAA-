import React from 'react';

export interface LoungeTableSpec {
  id: 1 | 2 | 3 | 4 | 5 | 6;
  seats: 5;
  wing: 'left' | 'right';
}

export const LOUNGE_FLOOR_TABLES: readonly LoungeTableSpec[] = [
  { id: 1, seats: 5, wing: 'left' },
  { id: 4, seats: 5, wing: 'right' },
  { id: 2, seats: 5, wing: 'left' },
  { id: 5, seats: 5, wing: 'right' },
  { id: 3, seats: 5, wing: 'left' },
  { id: 6, seats: 5, wing: 'right' },
] as const;

interface LoungeFloorMapProps {
  selectedTable: number | null;
  onSelectTable: (tableNo: number) => void;
}

const ChairRow: React.FC<{
  count: 2 | 3;
  position: 'top' | 'bottom';
  active: boolean;
}> = ({ count, position, active }) => {
  const chairs = Array.from({ length: count });
  const radiusClass = position === 'top' ? 'rounded-t-sm' : 'rounded-b-sm';

  return (
    <div
      aria-hidden="true"
      className="flex items-center justify-around px-3 w-full pointer-events-none"
    >
      {chairs.map((_, idx) => (
        <span
          key={idx}
          className={`h-1.5 ${count === 3 ? 'w-3.5' : 'w-4'} ${radiusClass} transition-colors duration-150 ${
            active
              ? 'bg-black'
              : 'bg-neutral-300 group-hover:bg-neutral-500'
          }`}
        />
      ))}
    </div>
  );
};

export const LoungeFloorMap: React.FC<LoungeFloorMapProps> = ({
  selectedTable,
  onSelectTable,
}) => {
  const selectedSpec = LOUNGE_FLOOR_TABLES.find((t) => t.id === selectedTable) ?? null;

  return (
    <div className="space-y-2">
      <div
        role="radiogroup"
        aria-label="Lounge dining floor map with 6 tables, 5 seats each"
        className="rounded-xl border border-neutral-300 bg-neutral-50 p-3.5"
      >
        {/* Floor Plan: Left & Right Table Columns separated by Center Walkway */}
        <div className="relative grid grid-cols-2 gap-x-5 gap-y-3">
          {/* Center Walkway Divider */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 flex flex-col items-center justify-center"
          >
            <div className="h-full w-px border-l border-dashed border-neutral-300" />
          </div>

          {LOUNGE_FLOOR_TABLES.map((table) => {
            const active = selectedTable === table.id;

            return (
              <button
                key={table.id}
                type="button"
                role="radio"
                aria-checked={active}
                aria-label={`Table ${table.id}, ${table.seats} Seats`}
                onClick={() => onSelectTable(table.id)}
                className="group flex flex-col items-stretch min-h-[60px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black focus-visible:ring-offset-2 rounded-lg text-left"
              >
                <ChairRow count={3} position="top" active={active} />
                <div
                  className={`flex-1 flex flex-col items-center justify-center rounded-lg border px-2 py-2 transition-colors duration-150 ${
                    active
                      ? 'bg-black border-black text-white shadow-sm'
                      : 'bg-white border-neutral-300 text-black group-hover:border-black'
                  }`}
                >
                  <span className="text-xs font-bold tabular-nums whitespace-nowrap leading-tight">
                    Table {table.id}
                  </span>
                  <span
                    className={`text-[10px] whitespace-nowrap truncate max-w-full mt-0.5 ${
                      active ? 'text-neutral-300' : 'text-neutral-600'
                    }`}
                  >
                    {table.seats} Seats
                  </span>
                </div>
                <ChairRow count={2} position="bottom" active={active} />
              </button>
            );
          })}
        </div>
      </div>

      <p className="text-[11px] text-neutral-600">
        {selectedSpec ? (
          <>
            Selected:{' '}
            <strong className="text-black font-semibold">
              Table {selectedSpec.id}
            </strong>{' '}
            · {selectedSpec.seats} Seats
          </>
        ) : (
          'Tap any table on the floor map above to select your dining table.'
        )}
      </p>
    </div>
  );
};
