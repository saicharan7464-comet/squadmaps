import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Image, X, RefreshCw } from 'lucide-react';
import { parseSquadId } from '../../utils/inviteUrl';

interface QRScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onScanSuccess: (squadId: string) => void;
}

export const QRScannerModal: React.FC<QRScannerModalProps> = ({
  isOpen,
  onClose,
  onScanSuccess
}) => {
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [hasCamera, setHasCamera] = useState<boolean>(true);
  const [, setIsScanning] = useState<boolean>(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const elementId = 'squadnav-qr-reader';

  useEffect(() => {
    if (!isOpen) return;

    let isMounted = true;
    setErrorMsg(null);

    const startScanner = async () => {
      try {
        await new Promise((r) => setTimeout(r, 100));
        if (!isMounted) return;

        const html5QrCode = new Html5Qrcode(elementId);
        scannerRef.current = html5QrCode;

        await html5QrCode.start(
          { facingMode },
          { fps: 15, qrbox: { width: 220, height: 220 }, aspectRatio: 1.0 },
          (decodedText) => {
            const detectedId = parseSquadId(decodedText);
            if (detectedId) {
              html5QrCode.stop().then(() => {
                html5QrCode.clear();
                onScanSuccess(detectedId);
              }).catch(() => {
                onScanSuccess(detectedId);
              });
            } else {
              setErrorMsg('Invalid squad QR');
            }
          },
          () => {}
        );

        if (isMounted) setIsScanning(true);
      } catch (err: any) {
        if (isMounted) {
          setHasCamera(false);
          setErrorMsg(
            err?.message?.includes('NotAllowedError') || err?.name === 'NotAllowedError'
              ? 'Camera blocked. Upload image.'
              : 'No camera. Upload image.'
          );
        }
      }
    };

    startScanner();

    return () => {
      isMounted = false;
      if (scannerRef.current) {
        try {
          if (scannerRef.current.isScanning) {
            scannerRef.current.stop().then(() => scannerRef.current?.clear()).catch(() => {});
          } else {
            scannerRef.current.clear();
          }
        } catch {}
        scannerRef.current = null;
      }
    };
  }, [isOpen, facingMode]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      let scanner = scannerRef.current;
      if (!scanner) {
        scanner = new Html5Qrcode(elementId);
        scannerRef.current = scanner;
      }
      if (scanner.isScanning) await scanner.stop();

      const decodedText = await scanner.scanFile(file, true);
      const detectedId = parseSquadId(decodedText);
      if (detectedId) {
        onScanSuccess(detectedId);
      } else {
        setErrorMsg('Invalid squad QR');
      }
    } catch {
      setErrorMsg('No QR found');
    }
  };

  const toggleCamera = () => {
    if (scannerRef.current?.isScanning) {
      scannerRef.current.stop().catch(() => {}).finally(() => {
        setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'));
      });
    } else {
      setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'));
    }
  };

  if (!isOpen) return null;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="surface-card animate-modal-in"
        style={{
          maxWidth: '360px',
          width: '100%',
          padding: '24px',
          backgroundColor: 'var(--bg-surface)',
          border: '1px solid var(--border-medium)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '16px',
          boxShadow: 'var(--shadow-lg)'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <h3 style={{ fontSize: '16px', fontWeight: 500, color: 'var(--text-primary)', margin: 0 }}>Scan QR</h3>
          <button
            type="button"
            onClick={onClose}
            className="btn-ghost"
            style={{ width: '32px', height: '32px', padding: 0 }}
            aria-label="Close"
          >
            <X size={16} strokeWidth={1.5} />
          </button>
        </div>

        <div
          style={{
            position: 'relative',
            width: '260px',
            height: '260px',
            borderRadius: 'var(--radius-md)',
            overflow: 'hidden',
            backgroundColor: 'var(--bg-canvas)',
            border: '1px solid var(--border-medium)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}
        >
          <div id={elementId} style={{ width: '100%', height: '100%' }} />
        </div>

        {errorMsg && (
          <div style={{ fontSize: '12px', color: 'var(--status-alert)', textAlign: 'center' }}>
            {errorMsg}
          </div>
        )}

        <div style={{ display: 'flex', gap: '8px', width: '100%' }}>
          {hasCamera && (
            <button type="button" onClick={toggleCamera} className="btn-secondary" style={{ flex: 1, height: '36px', fontSize: '13px' }}>
              <RefreshCw size={14} strokeWidth={1.5} />
              <span>Flip</span>
            </button>
          )}
          <button type="button" onClick={() => fileInputRef.current?.click()} className="btn-secondary" style={{ flex: 1, height: '36px', fontSize: '13px' }}>
            <Image size={14} strokeWidth={1.5} />
            <span>Upload</span>
          </button>
        </div>

        <input ref={fileInputRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={handleFileUpload} />
      </div>
    </div>
  );
};
