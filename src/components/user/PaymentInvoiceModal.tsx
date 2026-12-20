import React, { useEffect } from 'react';
import type { CashfreeInvoiceData } from '../../utils/cashfree';

interface PaymentInvoiceModalProps {
  invoice: CashfreeInvoiceData;
  onClose: () => void;
}

const PaymentInvoiceModal: React.FC<PaymentInvoiceModalProps> = ({ invoice, onClose }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const statusUpper = String(invoice.status || 'PENDING').toUpperCase();
  const isPaid = statusUpper === 'PAID';
  const isFailed = statusUpper === 'FAILED' || statusUpper === 'DROPPED' || statusUpper === 'EXPIRED';
  const statusColor = isPaid ? '#4ADE80' : isFailed ? '#F87171' : '#FACC15';
  const statusBg = isPaid
    ? 'rgba(34, 197, 94, 0.14)'
    : isFailed
    ? 'rgba(239, 68, 68, 0.14)'
    : 'rgba(250, 204, 21, 0.14)';

  const ts = invoice.paidAt || invoice.createdAt || Date.now();
  const formattedDate = new Date(ts).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const handlePrintInvoice = () => {
    const win = window.open('', '_blank', 'width=640,height=800');
    if (!win) {
      window.print();
      return;
    }
    const safe = (v: string) =>
      String(v || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    win.document.write(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Invoice ${safe(invoice.orderId)}</title>
  <style>
    body { font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; background: #fff; color: #0f172a; padding: 32px; margin: 0; }
    .card { max-width: 560px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 14px; padding: 28px; }
    .top { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 1px solid #e2e8f0; padding-bottom: 18px; margin-bottom: 20px; }
    .brand { font-size: 20px; font-weight: 800; }
    .badge { display: inline-block; padding: 4px 10px; border-radius: 999px; font-size: 12px; font-weight: 800; background: ${isPaid ? '#dcfce7' : isFailed ? '#fee2e2' : '#fef9c3'}; color: ${isPaid ? '#166534' : isFailed ? '#991b1b' : '#854d0e'}; }
    .row { display: flex; justify-content: space-between; padding: 8px 0; font-size: 14px; border-bottom: 1px dashed #e2e8f0; }
    .row strong { color: #0f172a; }
    .muted { color: #64748b; }
    .total { display: flex; justify-content: space-between; padding-top: 14px; font-size: 18px; font-weight: 800; }
    .foot { margin-top: 24px; font-size: 12px; color: #64748b; text-align: center; }
  </style>
</head>
<body>
  <div class="card">
    <div class="top">
      <div>
        <div class="brand">${safe(invoice.orgName || 'ACE ESPORTS')}</div>
        <div class="muted" style="font-size:12px;margin-top:4px;">Payment Receipt / Invoice</div>
      </div>
      <div style="text-align:right;">
        <span class="badge">${safe(statusUpper)}</span>
        <div class="muted" style="font-size:12px;margin-top:6px;">${safe(formattedDate)}</div>
      </div>
    </div>
    <div class="row"><span class="muted">Order ID</span><strong>${safe(invoice.orderId)}</strong></div>
    ${invoice.paymentId ? `<div class="row"><span class="muted">Payment ID</span><strong>${safe(invoice.paymentId)}</strong></div>` : ''}
    <div class="row"><span class="muted">Player Name</span><strong>${safe(invoice.userName || 'Player')}</strong></div>
    ${invoice.userEmail ? `<div class="row"><span class="muted">Email</span><strong>${safe(invoice.userEmail)}</strong></div>` : ''}
    ${invoice.orgPhone ? `<div class="row"><span class="muted">Organisation Contact</span><strong>${safe(invoice.orgPhone)}</strong></div>` : ''}
    <div class="row"><span class="muted">Payment Method</span><strong>${safe(invoice.paymentGroup || invoice.paymentMethod || 'Cashfree Gateway')}</strong></div>
    <div class="row"><span class="muted">Coins Credited</span><strong>${Number(invoice.coins ?? invoice.amount)}</strong></div>
    <div class="row"><span class="muted">Gateway Fee</span><strong>₹0.00 (Absorbed)</strong></div>
    ${typeof invoice.balanceAfter === 'number' ? `<div class="row"><span class="muted">Wallet Balance After</span><strong>₹${invoice.balanceAfter.toFixed(2)}</strong></div>` : ''}
    <div class="total"><span>Total Paid</span><span>₹${Number(invoice.amount).toFixed(2)}</span></div>
    <div class="foot">Processed securely via Cashfree Payment Gateway · Powered by Ace Esports</div>
  </div>
  <script>window.onload = function(){ window.print(); };</script>
</body>
</html>`);
    win.document.close();
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center"
      style={{
        zIndex: 1085,
        padding: '16px',
        background: 'rgba(0, 0, 0, 0.78)',
        backdropFilter: 'blur(8px)',
        WebkitBackdropFilter: 'blur(8px)',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '410px',
          background: '#0D1526',
          borderRadius: '18px',
          overflow: 'hidden',
          boxShadow: '0 24px 56px rgba(0, 0, 0, 0.65)',
          color: '#F1F5F9',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '18px 18px 14px',
            background: isPaid
              ? 'radial-gradient(circle at 20% 0%, rgba(34, 197, 94, 0.16) 0%, transparent 65%)'
              : 'radial-gradient(circle at 20% 0%, rgba(250, 204, 21, 0.14) 0%, transparent 65%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
            {invoice.orgLogoUrl ? (
              <img
                src={invoice.orgLogoUrl}
                alt={invoice.orgName}
                style={{ width: '38px', height: '38px', objectFit: 'cover', borderRadius: '8px' }}
              />
            ) : (
              <div
                style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: '10px',
                  background: statusBg,
                  color: statusColor,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '1.15rem',
                }}
              >
                <i className={`bi ${isPaid ? 'bi-receipt-cutoff' : isFailed ? 'bi-x-circle' : 'bi-clock-history'}`} />
              </div>
            )}
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 800, fontSize: '0.96rem', color: '#F8FAFC' }}>
                Payment Invoice
              </div>
              <div
                style={{
                  fontSize: '0.7rem',
                  color: '#94A3B8',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {invoice.orgName}
              </div>
            </div>
          </div>

          <span
            style={{
              background: statusBg,
              color: statusColor,
              fontSize: '0.68rem',
              fontWeight: 800,
              padding: '4px 10px',
              borderRadius: '999px',
              flexShrink: 0,
            }}
          >
            {statusUpper}
          </span>
        </div>

        {/* Amount Hero */}
        <div style={{ textAlign: 'center', padding: '6px 18px 14px' }}>
          <div style={{ fontSize: '2rem', fontWeight: 900, color: statusColor, lineHeight: 1.1 }}>
            ₹{Number(invoice.amount).toFixed(2)}
          </div>
          <div style={{ fontSize: '0.72rem', color: '#64748B', marginTop: '4px' }}>
            {formattedDate}
          </div>
        </div>

        {/* Details */}
        <div
          style={{
            margin: '0 16px',
            padding: '12px 14px',
            borderRadius: '12px',
            background: 'rgba(255, 255, 255, 0.04)',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
            fontSize: '0.78rem',
          }}
        >
          {[
            ['Order ID', invoice.orderId],
            ...(invoice.paymentId ? [['Payment ID', invoice.paymentId]] : []),
            ['Player', invoice.userName || 'Player'],
            ...(invoice.userEmail ? [['Email', invoice.userEmail]] : []),
            ['Method', invoice.paymentGroup || invoice.paymentMethod || 'Cashfree Gateway'],
            ...(invoice.orgPhone ? [['Org Contact', invoice.orgPhone]] : []),
            ['Coins Credited', `${Number(invoice.coins ?? invoice.amount)}`],
            ['Gateway Fee', '₹0.00 (Absorbed)'],
            ...(typeof invoice.balanceAfter === 'number'
              ? [['Balance After', `₹${invoice.balanceAfter.toFixed(2)}`]]
              : []),
          ].map(([label, value]) => (
            <div
              key={label}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '10px',
              }}
            >
              <span style={{ color: '#64748B' }}>{label}</span>
              <span
                style={{
                  color: '#E2E8F0',
                  fontWeight: 700,
                  textAlign: 'right',
                  wordBreak: 'break-all',
                }}
              >
                {value}
              </span>
            </div>
          ))}
        </div>

        {/* Actions */}
        <div style={{ display: 'flex', gap: '8px', padding: '16px' }}>
          <button
            type="button"
            onClick={handlePrintInvoice}
            style={{
              flex: 1,
              border: 'none',
              borderRadius: '10px',
              padding: '10px 12px',
              background: '#FACC15',
              color: '#0F172A',
              fontSize: '0.82rem',
              fontWeight: 800,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
            }}
          >
            <i className="bi bi-printer-fill" /> Print / Save PDF
          </button>
          <button
            type="button"
            onClick={onClose}
            style={{
              flex: 0.7,
              border: 'none',
              borderRadius: '10px',
              padding: '10px 12px',
              background: 'rgba(255, 255, 255, 0.08)',
              color: '#E2E8F0',
              fontSize: '0.82rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

export default PaymentInvoiceModal;
