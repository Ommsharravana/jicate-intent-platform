'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';

type ConnectionStatus = 'not_configured' | 'disconnected' | 'connecting' | 'qr_ready' | 'authenticated' | 'ready' | 'error';

interface StatusResponse {
  status: ConnectionStatus;
  message?: string;
  qrCode?: string;
  clientInfo?: {
    phoneNumber?: string;
    pushname?: string;
  };
}

export default function WhatsAppAdmin() {
  const [status, setStatus] = useState<ConnectionStatus>('disconnected');
  const [qrCode, setQrCode] = useState<string | null>(null);
  const [phoneNumber, setPhoneNumber] = useState<string | null>(null);
  const [pushName, setPushName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);

  const fetchStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/whatsapp');
      const data: StatusResponse = await res.json();

      setStatus(data.status);
      setQrCode(data.qrCode || null);
      if (data.clientInfo?.phoneNumber) {
        setPhoneNumber(data.clientInfo.phoneNumber);
      }
      if (data.clientInfo?.pushname) {
        setPushName(data.clientInfo.pushname);
      }
      if (data.message && data.status === 'error') {
        setError(data.message);
      }
    } catch {
      setStatus('error');
      setError('Cannot reach WhatsApp service');
    } finally {
      setInitialLoading(false);
    }
  }, []);

  // Initial fetch
  useEffect(() => {
    fetchStatus();
  }, [fetchStatus]);

  // Poll when connecting/qr_ready/authenticated
  useEffect(() => {
    if (['connecting', 'qr_ready', 'authenticated'].includes(status)) {
      const interval = setInterval(fetchStatus, 2500);
      return () => clearInterval(interval);
    }
  }, [status, fetchStatus]);

  const handleConnect = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/whatsapp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'connect' }),
      });
      const data = await res.json();

      if (data.error) {
        setError(data.error);
      } else {
        setStatus(data.status || 'connecting');
        if (data.qrCode) {
          setQrCode(data.qrCode);
          setStatus('qr_ready');
        }
      }
    } catch {
      setError('Failed to connect');
    } finally {
      setLoading(false);
    }
  };

  const handleDisconnect = async () => {
    setLoading(true);
    setError(null);
    try {
      await fetch('/api/admin/whatsapp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'disconnect' }),
      });
      setStatus('disconnected');
      setQrCode(null);
      setPhoneNumber(null);
      setPushName(null);
    } catch {
      setError('Failed to disconnect');
    } finally {
      setLoading(false);
    }
  };

  if (initialLoading) {
    return (
      <div className="p-8 max-w-2xl mx-auto">
        <div className="animate-pulse">
          <div className="h-8 bg-gray-200 rounded w-48 mb-4"></div>
          <div className="h-64 bg-gray-200 rounded"></div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-8 max-w-2xl mx-auto">
      <div className="mb-6">
        <Link href="/admin" className="text-blue-600 hover:text-blue-800 text-sm">
          &larr; Back to Dashboard
        </Link>
      </div>

      <h1 className="text-2xl font-bold mb-2">WhatsApp Notifications</h1>
      <p className="text-gray-600 mb-6">
        Connect your WhatsApp account to send notifications to clients when follow-up questions are ready.
      </p>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 p-4 rounded-lg mb-6">
          {error}
        </div>
      )}

      {/* Not Configured */}
      {status === 'not_configured' && (
        <div className="bg-yellow-50 border border-yellow-200 p-6 rounded-lg text-center">
          <div className="text-3xl mb-3">&#9888;</div>
          <h2 className="text-lg font-semibold text-yellow-800 mb-2">WhatsApp Not Configured</h2>
          <p className="text-yellow-700 text-sm">
            The WHATSAPP_SERVICE_URL environment variable is not set.
            Deploy the WhatsApp service to Railway first.
          </p>
        </div>
      )}

      {/* Disconnected */}
      {status === 'disconnected' && (
        <div className="bg-white border border-gray-200 p-8 rounded-lg text-center">
          <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <svg className="w-8 h-8 text-gray-400" fill="currentColor" viewBox="0 0 24 24">
              <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z"/>
            </svg>
          </div>
          <h2 className="text-lg font-semibold mb-2">WhatsApp Disconnected</h2>
          <p className="text-gray-600 text-sm mb-6">
            Connect your WhatsApp account to enable client notifications.
          </p>
          <button
            onClick={handleConnect}
            disabled={loading}
            className="bg-green-500 hover:bg-green-600 disabled:opacity-50 text-white px-6 py-3 rounded-lg font-medium transition-colors"
          >
            {loading ? 'Connecting...' : 'Connect WhatsApp'}
          </button>
        </div>
      )}

      {/* Connecting */}
      {status === 'connecting' && (
        <div className="bg-white border border-gray-200 p-8 rounded-lg text-center">
          <div className="w-10 h-10 border-4 border-gray-200 border-t-green-500 rounded-full animate-spin mx-auto mb-4"></div>
          <h2 className="text-lg font-semibold mb-2">Initializing WhatsApp...</h2>
          <p className="text-gray-600 text-sm">This may take a moment. QR code will appear shortly.</p>
        </div>
      )}

      {/* QR Ready */}
      {status === 'qr_ready' && qrCode && (
        <div className="bg-white border border-gray-200 p-8 rounded-lg text-center">
          <h2 className="text-lg font-semibold mb-4">Scan QR Code</h2>
          <div className="inline-block p-4 bg-white border border-gray-100 rounded-xl shadow-sm mb-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={qrCode}
              alt="WhatsApp QR Code"
              width={256}
              height={256}
              className="block"
            />
          </div>
          <div className="bg-gray-50 p-4 rounded-lg text-sm text-gray-600">
            <p className="font-medium text-gray-800 mb-1">How to scan:</p>
            <p>Open WhatsApp on your phone &rarr; Settings &rarr; Linked Devices &rarr; Link a Device</p>
          </div>
        </div>
      )}

      {/* Authenticated */}
      {status === 'authenticated' && (
        <div className="bg-white border border-gray-200 p-8 rounded-lg text-center">
          <div className="w-10 h-10 border-4 border-gray-200 border-t-green-500 rounded-full animate-spin mx-auto mb-4"></div>
          <h2 className="text-lg font-semibold mb-2">Authenticated!</h2>
          <p className="text-gray-600 text-sm">Finalizing connection...</p>
        </div>
      )}

      {/* Ready / Connected */}
      {status === 'ready' && (
        <div className="bg-white border border-green-200 p-8 rounded-lg text-center">
          <div className="w-16 h-16 bg-green-500 rounded-full flex items-center justify-center mx-auto mb-4">
            <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <h2 className="text-lg font-semibold text-green-800 mb-1">WhatsApp Connected</h2>
          {(pushName || phoneNumber) && (
            <p className="text-gray-600 mb-4">
              {pushName && <span className="font-medium">{pushName}</span>}
              {phoneNumber && <span className="text-gray-500 ml-1">(+{phoneNumber})</span>}
            </p>
          )}
          <p className="text-sm text-gray-500 mb-6">
            Notifications will be sent via WhatsApp to clients who have a phone number on file.
          </p>
          <button
            onClick={handleDisconnect}
            disabled={loading}
            className="bg-red-500 hover:bg-red-600 disabled:opacity-50 text-white px-4 py-2 rounded-lg text-sm transition-colors"
          >
            {loading ? 'Disconnecting...' : 'Disconnect'}
          </button>
        </div>
      )}

      {/* Error */}
      {status === 'error' && (
        <div className="bg-white border border-gray-200 p-8 rounded-lg text-center">
          <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <span className="text-2xl">!</span>
          </div>
          <h2 className="text-lg font-semibold mb-2">Connection Error</h2>
          <p className="text-gray-600 text-sm mb-6">
            Could not reach the WhatsApp service. Please check that it&apos;s running on Railway.
          </p>
          <button
            onClick={handleConnect}
            disabled={loading}
            className="bg-green-500 hover:bg-green-600 disabled:opacity-50 text-white px-6 py-3 rounded-lg font-medium transition-colors"
          >
            {loading ? 'Retrying...' : 'Try Again'}
          </button>
        </div>
      )}

      {/* Info box */}
      <div className="mt-8 bg-blue-50 border border-blue-200 p-4 rounded-lg text-sm text-blue-800">
        <p className="font-medium mb-1">How it works</p>
        <ul className="list-disc list-inside space-y-1 text-blue-700">
          <li>When you create a solution with a phone number, the client gets a WhatsApp welcome message</li>
          <li>When follow-up questions are generated, the client is notified via WhatsApp</li>
          <li>When the client submits answers, you get a WhatsApp notification</li>
          <li>All WhatsApp messages are sent from YOUR connected phone number</li>
        </ul>
      </div>
    </div>
  );
}
