import React from 'react';

export function SkeletonList({ count = 4 }) {
  return (
    <div className="card-list">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="app-card"
          style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flex: 1 }}>
            <div className="skeleton" style={{ width: 40, height: 40, borderRadius: 999, flexShrink: 0 }} />
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div className="skeleton" style={{ width: '52%', height: 14 }} />
              <div className="skeleton" style={{ width: '36%', height: 11 }} />
            </div>
          </div>
          <div className="skeleton" style={{ width: 76, height: 18 }} />
        </div>
      ))}
    </div>
  );
}

export function SkeletonDashboard() {
  return (
    <div>
      <div className="skeleton" style={{ height: 120, borderRadius: 20, marginBottom: 12 }} />
      <div className="summary-grid-2">
        <div className="skeleton" style={{ height: 108, borderRadius: 16 }} />
        <div className="skeleton" style={{ height: 108, borderRadius: 16 }} />
      </div>
      <div className="summary-grid-2">
        <div className="skeleton" style={{ height: 68, borderRadius: 16 }} />
        <div className="skeleton" style={{ height: 68, borderRadius: 16 }} />
      </div>
      <div className="skeleton" style={{ width: 140, height: 18, margin: '18px 0 10px' }} />
      <SkeletonList count={4} />
    </div>
  );
}
