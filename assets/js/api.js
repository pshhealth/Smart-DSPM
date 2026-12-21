/**
 * api.js — เชื่อมต่อ Google Apps Script Web App หรือ Cloudflare Worker Proxy
 */
const API_CONFIG = {
  ENDPOINT_URL: 'https://script.google.com/macros/s/AKfycbziSGAuGd2lVOJEJ9rXuP4kFrSxDjbRxTxfx-IgJ0FPatGNPdf-YU82GBLn2h11XNUA/exec',
  SESSION_KEY: 'dspm_session_token'
};

// เก็บ Token ใน sessionStorage เฉพาะแท็บปัจจุบัน (ไม่ใช้ localStorage ตามข้อกำหนด PWA Security)
export function getAuthToken() {
  return sessionStorage.getItem(API_CONFIG.SESSION_KEY) || '';
}

export function setAuthToken(token) {
  if (token) sessionStorage.setItem(API_CONFIG.SESSION_KEY, token);
  else sessionStorage.removeItem(API_CONFIG.SESSION_KEY);
}

export async function callApi(action, payload = {}) {
  if (!navigator.onLine) {
    throw new Error('ออฟไลน์อยู่ ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้');
  }
  const token = getAuthToken();
  const res = await fetch(API_CONFIG.ENDPOINT_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action, token, payload })
  });
  const json = await res.json();
  if (!json.ok && json.code === 'UNAUTHORIZED') {
    setAuthToken('');
    window.dispatchEvent(new CustomEvent('dspm:unauthorized'));
  }
  return json;
}
