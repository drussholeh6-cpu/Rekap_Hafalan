export const friendlyErrorMessage = (message, fallback = 'Maaf, permintaan belum bisa diproses. Silakan coba lagi.') => {
  const text = String(message || '').trim();
  if (!text) return fallback;
  if (/supabase|sheets?|google apps script|apps script|sql|database|backend|server|\.env|konfigurasi|http\s*\d|permintaan gagal\s*\(\d+\)|failed to fetch/i.test(text)) {
    return fallback;
  }
  return text;
};
