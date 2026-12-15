import { ArrowRight, Bike, Package, Phone, MapPin, LogOut } from 'lucide-react';

export default function RoleSelect({ user, selectedRole = 'customer', onSelectRole, onLogout }) {
  return (
    <div
      style={{
        minHeight: '100vh',
        background: 'linear-gradient(135deg, #f8fafc 0%, #ecfdf5 100%)',
        padding: '28px 20px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
      }}
    >
      <header
        style={{
          maxWidth: '920px',
          width: '100%',
          margin: '0 auto',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          flexWrap: 'wrap',
        }}
      >
        <div>
          <span
            style={{
              display: 'inline-block',
              fontSize: '12px',
              fontWeight: 700,
              color: '#047857',
              backgroundColor: '#d1fae5',
              padding: '5px 12px',
              borderRadius: '999px',
            }}
          >
            QuickBhej · Choose Workspace
          </span>
          <h1 style={{ margin: '8px 0 4px', fontSize: '26px', color: '#0f172a' }}>
            Welcome, {user?.name || 'User'}
          </h1>
          <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', fontSize: '13px', color: '#475569' }}>
            {user?.phone && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <Phone size={14} /> {user.phone}
              </span>
            )}
            {user?.address && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <MapPin size={14} /> {user.address}
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={onLogout}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            padding: '10px 14px',
            borderRadius: '12px',
            border: '1px solid #cbd5e1',
            backgroundColor: '#ffffff',
            color: '#0f172a',
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          <LogOut size={15} />
          <span>Sign Out</span>
        </button>
      </header>

      <main
        style={{
          maxWidth: '920px',
          width: '100%',
          margin: '32px auto',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
          gap: '20px',
        }}
      >
        <button
          type="button"
          onClick={() => onSelectRole('customer')}
          style={{
            textAlign: 'left',
            padding: '24px',
            borderRadius: '20px',
            border: selectedRole === 'customer' ? '2px solid #059669' : '1px solid #e2e8f0',
            backgroundColor: '#ffffff',
            boxShadow: '0 10px 25px rgba(15, 23, 42, 0.06)',
            cursor: 'pointer',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: '20px',
          }}
        >
          <div>
            <div
              style={{
                width: '46px',
                height: '46px',
                borderRadius: '14px',
                backgroundColor: '#ecfdf5',
                color: '#059669',
                display: 'grid',
                placeItems: 'center',
                marginBottom: '14px',
              }}
            >
              <Package size={22} />
            </div>
            <h2 style={{ margin: '0 0 8px', fontSize: '20px', color: '#0f172a' }}>
              Continue as Customer
            </h2>
            <p style={{ margin: 0, fontSize: '14px', lineHeight: 1.5, color: '#475569' }}>
              Book instant local parcel pickups, generate a 4-digit delivery PIN, and track live order status.
            </p>
          </div>

          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              fontWeight: 700,
              color: '#059669',
              fontSize: '14px',
            }}
          >
            <span>Open Customer Workspace</span>
            <ArrowRight size={16} />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onSelectRole('rider')}
          style={{
            textAlign: 'left',
            padding: '24px',
            borderRadius: '20px',
            border: selectedRole === 'rider' ? '2px solid #0f172a' : '1px solid #e2e8f0',
            backgroundColor: '#ffffff',
            boxShadow: '0 10px 25px rgba(15, 23, 42, 0.06)',
            cursor: 'pointer',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: '20px',
          }}
        >
          <div>
            <div
              style={{
                width: '46px',
                height: '46px',
                borderRadius: '14px',
                backgroundColor: '#f1f5f9',
                color: '#0f172a',
                display: 'grid',
                placeItems: 'center',
                marginBottom: '14px',
              }}
            >
              <Bike size={22} />
            </div>
            <h2 style={{ margin: '0 0 8px', fontSize: '20px', color: '#0f172a' }}>
              Continue as Rider
            </h2>
            <p style={{ margin: 0, fontSize: '14px', lineHeight: 1.5, color: '#475569' }}>
              View parcel requests, pick up orders, update delivery stages, and verify customer delivery PINs.
            </p>
          </div>

          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              fontWeight: 700,
              color: '#0f172a',
              fontSize: '14px',
            }}
          >
            <span>Open Rider Workspace</span>
            <ArrowRight size={16} />
          </div>
        </button>
      </main>

      <footer
        style={{
          maxWidth: '920px',
          width: '100%',
          margin: '0 auto',
          fontSize: '12px',
          color: '#64748b',
        }}
      >
        Aap kisi bhi waqt Customer aur Rider view ke beech switch kar sakte hain.
      </footer>
    </div>
  );
}