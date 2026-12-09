import { ArrowLeft, CheckCircle2, Download, Printer } from 'lucide-react';
import QRCode from 'qrcode';
import { jsPDF } from 'jspdf';
import { useEffect, useState } from 'react';
import { formatRupiah } from '../shared/bookingLogic';
import type { BookingSummaryEnriched } from '../shared/types';

interface ETicketViewProps {
  summary: BookingSummaryEnriched;
  onBack: () => void;
}

export function ETicketView({ summary, onBack }: ETicketViewProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [downloading, setDownloading] = useState(false);

  const { booking, schedule, details, ticket, checkIn } = summary;

  useEffect(() => {
    if (!ticket) return;
    QRCode.toDataURL(ticket.qrToken, {
      width: 320,
      margin: 2,
      color: { dark: '#101B35', light: '#FFFFFF' },
    })
      .then((url) => setQrDataUrl(url))
      .catch(() => {});
  }, [ticket]);

  const handleDownloadPdf = async () => {
    if (!ticket) return;
    setDownloading(true);
    try {
      const doc = new jsPDF({ unit: 'mm', format: 'a4' });
      doc.setFillColor(16, 27, 53);
      doc.rect(0, 0, 210, 32, 'F');

      doc.setTextColor(255, 255, 255);
      doc.setFontSize(20);
      doc.text('DanuarTrans E-Ticket Resmi', 16, 16);
      doc.setFontSize(10);
      doc.text(
        `Booking: ${booking.bookingCode}   |   Tiket: ${ticket.ticketNumber}`,
        16,
        24
      );

      doc.setTextColor(16, 27, 53);
      doc.setFontSize(14);
      doc.text(
        `${schedule.originTerminal.city} (${schedule.originTerminal.code}) -> ${schedule.destinationTerminal.city} (${schedule.destinationTerminal.code})`,
        16,
        46
      );

      doc.setFontSize(10);
      doc.setTextColor(71, 85, 105);
      doc.text(
        `Berangkat: ${new Date(schedule.departureTime).toLocaleString('id-ID')}  |  ${schedule.originTerminal.name}`,
        16,
        54
      );
      doc.text(
        `Estimasi Tiba: ${new Date(schedule.arrivalTime).toLocaleString('id-ID')}  |  ${schedule.destinationTerminal.name}`,
        16,
        61
      );
      doc.text(
        `Armada: ${schedule.bus.name} (${schedule.bus.code} · ${schedule.bus.plateNumber}) · Kelas ${schedule.busClass.name}`,
        16,
        68
      );

      if (qrDataUrl) {
        doc.addImage(qrDataUrl, 'PNG', 148, 40, 46, 46);
      }

      doc.setDrawColor(203, 213, 225);
      doc.line(16, 92, 194, 92);

      doc.setTextColor(16, 27, 53);
      doc.setFontSize(12);
      doc.text('Daftar Penumpang & Nomor Kursi', 16, 102);

      let y = 112;
      doc.setFontSize(10);
      details.forEach((d, idx) => {
        doc.text(
          `${idx + 1}. ${d.passengerName} (${d.passengerIdType}: ${d.passengerIdNumber}) — Kursi ${d.seatNumber}`,
          16,
          y
        );
        y += 8;
      });

      doc.line(16, y + 4, 194, y + 4);
      doc.setFontSize(11);
      doc.text(`Total Dibayar: ${formatRupiah(booking.totalAmount)}`, 16, y + 14);
      doc.setFontSize(9);
      doc.setTextColor(100, 116, 139);
      doc.text(`QR Token Verifikasi: ${ticket.qrToken}`, 16, y + 22);
      doc.text(
        'Harap tiba di terminal minimal 30 menit sebelum keberangkatan. QR hanya berlaku 1 kali check-in.',
        16,
        y + 29
      );

      doc.save(`DanuarTrans-ETicket-${booking.bookingCode}.pdf`);
    } finally {
      setDownloading(false);
    }
  };

  if (!ticket) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12 text-center">
        <p className="text-sm text-slate-600">
          E-Ticket belum diterbitkan untuk pemesanan ini.
        </p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-[#101B35] dark:text-slate-300 dark:hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Kembali ke Tiket Saya</span>
        </button>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-[#101B35] hover:bg-slate-50 dark:border-slate-700 dark:bg-[#101B35] dark:text-white"
          >
            <Printer className="h-4 w-4" />
            <span>Cetak Tiket</span>
          </button>
          <button
            type="button"
            disabled={downloading}
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-2 rounded-lg bg-[#2457D6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D47B5] disabled:opacity-60"
          >
            <Download className="h-4 w-4" />
            <span>{downloading ? 'Menyiapkan PDF...' : 'Unduh PDF'}</span>
          </button>
        </div>
      </div>

      {/* Printable Boarding Pass Card */}
      <article className="print-ticket overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#101B35]">
        {/* Header Band */}
        <div className="flex flex-wrap items-center justify-between gap-4 bg-[#101B35] px-6 py-5 text-white">
          <div>
            <p className="text-xs font-semibold text-[#FF8A3D]">
              E-Ticket Resmi PO DanuarTrans
            </p>
            <h1 className="mt-0.5 font-mono-tabular text-xl font-bold">
              {booking.bookingCode}
            </h1>
          </div>
          <div className="text-right">
            <p className="text-xs text-slate-300">Nomor Tiket</p>
            <p className="font-mono-tabular text-sm font-semibold">
              {ticket.ticketNumber}
            </p>
          </div>
        </div>

        {/* Body */}
        <div className="grid grid-cols-1 gap-8 p-6 md:grid-cols-12">
          <div className="space-y-6 md:col-span-8">
            {/* Route & Time */}
            <div className="grid grid-cols-1 gap-4 border-b border-slate-100 pb-5 sm:grid-cols-2 dark:border-slate-800">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Keberangkatan
                </p>
                <p className="mt-1 text-lg font-bold text-[#101B35] dark:text-white">
                  {schedule.originTerminal.city} ({schedule.originTerminal.code})
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {schedule.originTerminal.name}
                </p>
                <p className="mt-1.5 font-mono-tabular text-sm font-semibold text-[#2457D6] dark:text-[#60A5FA]">
                  {new Date(schedule.departureTime).toLocaleString('id-ID', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Tujuan</p>
                <p className="mt-1 text-lg font-bold text-[#101B35] dark:text-white">
                  {schedule.destinationTerminal.city} (
                  {schedule.destinationTerminal.code})
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {schedule.destinationTerminal.name}
                </p>
                <p className="mt-1.5 font-mono-tabular text-sm font-semibold text-slate-700 dark:text-slate-200">
                  {new Date(schedule.arrivalTime).toLocaleString('id-ID', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </p>
              </div>
            </div>

            {/* Fleet Info */}
            <div className="grid grid-cols-2 gap-4 border-b border-slate-100 pb-5 text-xs sm:grid-cols-3 dark:border-slate-800">
              <div>
                <span className="text-slate-500 dark:text-slate-400">Armada</span>
                <p className="mt-0.5 font-semibold text-[#101B35] dark:text-white">
                  {schedule.bus.name}
                </p>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400">Nomor Lambung</span>
                <p className="mt-0.5 font-mono-tabular font-semibold text-[#101B35] dark:text-white">
                  {schedule.bus.code} · {schedule.bus.plateNumber}
                </p>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400">Kelas Layanan</span>
                <p className="mt-0.5 font-semibold text-[#101B35] dark:text-white">
                  {schedule.busClass.name}
                </p>
              </div>
            </div>

            {/* Passenger Manifest */}
            <div>
              <h2 className="text-sm font-bold text-[#101B35] dark:text-white">
                Daftar Penumpang & Kursi
              </h2>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                      <th className="py-2 font-semibold">Penumpang</th>
                      <th className="py-2 font-semibold">Identitas</th>
                      <th className="py-2 text-right font-semibold">Nomor Kursi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {details.map((d) => (
                      <tr key={d.id}>
                        <td className="py-2.5 font-semibold text-[#101B35] dark:text-white">
                          {d.passengerName}
                        </td>
                        <td className="py-2.5 font-mono-tabular text-slate-600 dark:text-slate-300">
                          {d.passengerIdType} · {d.passengerIdNumber}
                        </td>
                        <td className="py-2.5 text-right font-mono-tabular font-bold text-[#2457D6] dark:text-[#60A5FA]">
                          {d.seatNumber}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Right QR Panel */}
          <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-[#F5F7FB] p-5 text-center md:col-span-4 dark:border-slate-700 dark:bg-slate-900">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`QR Code Tiket ${ticket.ticketNumber}`}
                className="h-44 w-44 rounded-lg bg-white p-2 shadow-sm"
              />
            ) : (
              <div className="h-44 w-44 animate-pulse rounded-lg bg-slate-200" />
            )}

            <p className="mt-3 font-mono-tabular text-xs font-bold break-all text-[#101B35] dark:text-white">
              {ticket.qrToken}
            </p>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              Pindai QR ini di gate keberangkatan terminal.
            </p>

            <div className="mt-4 w-full border-t border-slate-200 pt-3 text-xs dark:border-slate-800">
              {ticket.status === 'checked_in' && checkIn ? (
                <div className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>
                    Sudah Check-In ({new Date(checkIn.checkedInAt).toLocaleTimeString('id-ID')})
                  </span>
                </div>
              ) : (
                <span className="font-semibold text-[#2457D6] dark:text-[#60A5FA]">
                  Status: Siap Boarding (Aktif)
                </span>
              )}
            </div>
          </div>
        </div>
      </article>
    </main>
  );
}
