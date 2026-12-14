/**
 * ACROCARE — WebSocket Context
 * Manages real-time connection to the backend WebSocket server.
 * Reconnects automatically on disconnect.
 */
import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { getToken } from '../services/api';

const WsContext = createContext(null);

export function WsProvider({ children }) {
  const wsRef = useRef(null);
  const listenersRef = useRef(new Map()); // type -> Set of callbacks
  const [connected, setConnected] = useState(false);
  const reconnectTimer = useRef(null);
  const shouldConnect = useRef(false);

  const connect = useCallback(() => {
    const token = getToken();
    if (!token) return;
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) return;

    const wsUrl = `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.host}/ws?token=${token}`;
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      setConnected(true);
      if (reconnectTimer.current) {
        clearTimeout(reconnectTimer.current);
        reconnectTimer.current = null;
      }
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        const handlers = listenersRef.current.get(msg.type) || new Set();
        handlers.forEach((cb) => cb(msg));
        // Also fire wildcard listeners
        const wildcard = listenersRef.current.get('*') || new Set();
        wildcard.forEach((cb) => cb(msg));
      } catch { /* ignore bad JSON */ }
    };

    ws.onclose = () => {
      setConnected(false);
      if (shouldConnect.current) {
        reconnectTimer.current = setTimeout(() => connect(), 3000);
      }
    };

    ws.onerror = () => ws.close();
  }, []);

  const disconnect = useCallback(() => {
    shouldConnect.current = false;
    if (reconnectTimer.current) clearTimeout(reconnectTimer.current);
    if (wsRef.current) wsRef.current.close();
  }, []);

  const startConnection = useCallback(() => {
    shouldConnect.current = true;
    connect();
  }, [connect]);

  // Subscribe to a message type. Returns an unsubscribe function.
  const subscribe = useCallback((type, callback) => {
    if (!listenersRef.current.has(type)) {
      listenersRef.current.set(type, new Set());
    }
    listenersRef.current.get(type).add(callback);
    return () => listenersRef.current.get(type)?.delete(callback);
  }, []);

  const send = useCallback((data) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(data));
    }
  }, []);

  useEffect(() => {
    return () => {
      shouldConnect.current = false;
      if (reconnectTimer.current) clearTimeout(reconnectTimer.current);
    };
  }, []);

  return (
    <WsContext.Provider value={{ connected, startConnection, disconnect, subscribe, send }}>
      {children}
    </WsContext.Provider>
  );
}

export function useWs() {
  return useContext(WsContext);
}
